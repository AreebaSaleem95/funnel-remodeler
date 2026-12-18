/**
 * Durable Integration Delivery Queue & Failure Alerting Service.
 *
 * Tracks every outbound lead export (`google_sheets`, `webhook`, `owner_email`) in PostgreSQL:
 *  - Atomic concurrency-safe claiming via `SELECT ... FOR UPDATE SKIP LOCKED`.
 *  - Stale `processing` job recovery (>15 min).
 *  - Exponential/linear retry backoff up to `maxAttempts`.
 *  - Automatic internal Eta Logics alert email on integration failures.
 *  - Never loses lead records when any external integration fails.
 */

import type { IntegrationDelivery, Lead, Prisma, PrismaClient, Tenant } from "@prisma/client";
import { renderOwnerNotificationEmail } from "@/emails/templates";
import { resolveConsultationBookingUrl } from "@/lib/booking-url";
import { getAppConfig, resolveEffectiveOwnerEmail } from "@/lib/config";
import { prisma } from "@/lib/db";
import { sendAndLogEmail } from "@/lib/email/service";
import {
  appendLeadToDemoGoogleSheet,
  deliverDemoWebhookRequest,
  isDemoSpreadsheetId,
  isDemoWebhookUrl,
} from "@/lib/demo/demo-integrations";
import {
  appendLeadToGoogleSheet,
  type GoogleSheetsAppendResult,
} from "@/lib/integrations/google-sheets";
import {
  buildOutboundLeadWebhookPayload,
  deliverWebhookRequest,
  type WebhookDeliveryResult,
} from "@/lib/integrations/webhook";
import { dispatchExtraOwnerAlertChannels } from "@/lib/notifications/channels";
import type { EmailTransport } from "@/lib/resend";

export type DeliveryDestinationType = "google_sheets" | "webhook" | "owner_email";

export interface DeliveryBatchResult {
  checked: number;
  claimed: number;
  succeeded: number;
  retried: number;
  failed: number;
  recoveredStale: number;
  errors: string[];
}

export interface DeliveryExecutors {
  emailTransport?: EmailTransport;
  sheetsAppender?: (params: {
    lead: Lead;
    spreadsheetId: string;
    sheetName: string;
  }) => Promise<GoogleSheetsAppendResult>;
  webhookSender?: (params: {
    webhookUrl: string;
    webhookSecret: string | null;
    payload: ReturnType<typeof buildOutboundLeadWebhookPayload>;
  }) => Promise<WebhookDeliveryResult>;
}

const STALE_DELIVERY_THRESHOLD_MS = 15 * 60 * 1000;

export function buildDeliveryIdempotencyKey(
  tenantId: string,
  leadId: string,
  destinationType: DeliveryDestinationType,
): string {
  return `delivery:${tenantId}:${leadId}:${destinationType}`;
}

export async function enqueueLeadDeliveries(
  tx: Prisma.TransactionClient | PrismaClient,
  lead: Pick<Lead, "id" | "tenantId">,
  tenant: Pick<
    Tenant,
    | "googleSheetsEnabled"
    | "googleSpreadsheetId"
    | "webhookEnabled"
    | "webhookUrl"
  >,
): Promise<IntegrationDelivery[]> {
  // Client owner email alert is ALWAYS enqueued regardless of Google Sheets or Webhook settings.
  const destinations: DeliveryDestinationType[] = ["owner_email"];

  if (tenant.googleSheetsEnabled && tenant.googleSpreadsheetId?.trim()) {
    destinations.push("google_sheets");
  }
  if (tenant.webhookEnabled && tenant.webhookUrl?.trim()) {
    destinations.push("webhook");
  }

  const created: IntegrationDelivery[] = [];
  for (const destinationType of destinations) {
    const idempotencyKey = buildDeliveryIdempotencyKey(lead.tenantId, lead.id, destinationType);
    const row = await tx.integrationDelivery.upsert({
      where: { idempotencyKey },
      update: {},
      create: {
        tenantId: lead.tenantId,
        leadId: lead.id,
        destinationType,
        status: "pending",
        attempts: 0,
        maxAttempts: 3,
        idempotencyKey,
      },
    });
    created.push(row);
  }
  return created;
}

async function sendInternalFailureAlert(params: {
  db: PrismaClient;
  emailTransport?: EmailTransport;
  tenant: Tenant;
  lead: Lead;
  delivery: IntegrationDelivery;
  errorMessage: string;
  now: Date;
}): Promise<void> {
  const config = getAppConfig();
  if (!config.internalAlertEmail) return;

  const subject = `[Eta Logics Alert] ${params.delivery.destinationType} delivery failed for ${params.tenant.name}`;
  const html = `<div style="font-family:system-ui,sans-serif;color:#1F2937;max-width:600px;">
    <h2 style="color:#991B1B;margin-top:0;">Integration Delivery Failure Alert</h2>
    <p>An automated lead delivery failed. The homeowner lead remains safely backed up in PostgreSQL.</p>
    <ul>
      <li><strong>Tenant:</strong> ${params.tenant.name} (${params.tenant.slug})</li>
      <li><strong>Lead ID:</strong> ${params.lead.id} (${params.lead.fullName})</li>
      <li><strong>Destination:</strong> ${params.delivery.destinationType}</li>
      <li><strong>Attempt:</strong> ${params.delivery.attempts}/${params.delivery.maxAttempts}</li>
      <li><strong>Error:</strong> ${params.errorMessage.replace(/</g, "&lt;")}</li>
    </ul>
    <p><a href="${config.appUrl}/admin/settings">Open Admin Integrations &amp; Retry</a></p>
  </div>`;

  try {
    await sendAndLogEmail({
      db: params.db,
      transport: params.emailTransport,
      tenantId: params.tenant.id,
      leadId: params.lead.id,
      emailType: "owner_notification",
      category: "transactional",
      from: params.tenant.senderEmail,
      to: config.internalAlertEmail,
      subject,
      html,
      text: `${subject}\nLead: ${params.lead.id}\nDestination: ${params.delivery.destinationType}\nAttempt: ${params.delivery.attempts}/${params.delivery.maxAttempts}\nError: ${params.errorMessage}`,
      now: params.now,
    });
  } catch (err) {
    console.error("[integrations] Failed to send internal failure alert:", err);
  }
}

export async function processPendingDeliveries(options?: {
  db?: PrismaClient;
  executors?: DeliveryExecutors;
  now?: Date;
  batchSize?: number;
  tenantId?: string;
  leadId?: string;
  deliveryId?: string;
}): Promise<DeliveryBatchResult> {
  const db = options?.db ?? prisma;
  const now = options?.now ?? new Date();
  const batchSize = Math.min(Math.max(options?.batchSize ?? 25, 1), 100);
  const config = getAppConfig();

  const result: DeliveryBatchResult = {
    checked: 0,
    claimed: 0,
    succeeded: 0,
    retried: 0,
    failed: 0,
    recoveredStale: 0,
    errors: [],
  };

  // Step 0: Recover stale `processing` deliveries (>15 min) safely
  const staleCutoff = new Date(now.getTime() - STALE_DELIVERY_THRESHOLD_MS);
  const staleDeliveries = await db.integrationDelivery.findMany({
    where: {
      status: "processing",
      lastAttemptAt: { lte: staleCutoff },
      ...(options?.tenantId ? { tenantId: options.tenantId } : {}),
    },
    take: 50,
  });
  for (const stale of staleDeliveries) {
    const canRetry = stale.attempts < stale.maxAttempts;
    await db.integrationDelivery.update({
      where: { id: stale.id },
      data: {
        status: canRetry ? "pending" : "failed",
        nextRetryAt: canRetry ? now : null,
        errorMessage: "Recovered stale processing delivery job after worker timeout.",
      },
    });
    result.recoveredStale += 1;
  }

  // Step 1: Claim due pending deliveries atomically via FOR UPDATE SKIP LOCKED
  const claimedIds = await db.$transaction(async (tx) => {
    let rows: Array<{ id: string }>;

    if (options?.deliveryId && options?.tenantId) {
      rows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM integration_deliveries
        WHERE id = ${options.deliveryId}
          AND tenant_id = ${options.tenantId}
          AND status IN ('pending', 'failed')
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      `;
    } else if (options?.tenantId && options?.leadId) {
      rows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM integration_deliveries
        WHERE tenant_id = ${options.tenantId}
          AND lead_id = ${options.leadId}
          AND status = 'pending'
          AND (next_retry_at IS NULL OR next_retry_at <= ${now})
        ORDER BY created_at ASC
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
      `;
    } else if (options?.tenantId) {
      rows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM integration_deliveries
        WHERE tenant_id = ${options.tenantId}
          AND status = 'pending'
          AND (next_retry_at IS NULL OR next_retry_at <= ${now})
        ORDER BY created_at ASC
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
      `;
    } else {
      rows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM integration_deliveries
        WHERE status = 'pending'
          AND (next_retry_at IS NULL OR next_retry_at <= ${now})
        ORDER BY created_at ASC
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
      `;
    }

    const ids = rows.map((r) => r.id);
    if (ids.length === 0) return [];

    await tx.integrationDelivery.updateMany({
      where: { id: { in: ids } },
      data: {
        status: "processing",
        attempts: { increment: 1 },
        lastAttemptAt: now,
      },
    });
    return ids;
  });

  result.checked = claimedIds.length;
  result.claimed = claimedIds.length;

  for (const deliveryId of claimedIds) {
    const delivery = await db.integrationDelivery.findUnique({
      where: { id: deliveryId },
      include: { lead: true, tenant: true },
    });
    if (!delivery) continue;

    const { lead, tenant } = delivery;
    let success = false;
    let httpStatus: number | null = null;
    let responseSnippet: string | null = null;
    let externalReference: string | null = null;
    let errorMessage: string | null = null;

    if (delivery.destinationType === "google_sheets") {
      if (!tenant.googleSpreadsheetId) {
        errorMessage = "Google Spreadsheet ID is not configured for this tenant.";
      } else {
        const res = options?.executors?.sheetsAppender
          ? await options.executors.sheetsAppender({
              lead,
              spreadsheetId: tenant.googleSpreadsheetId,
              sheetName: tenant.googleSheetName || "Leads",
            })
          : tenant.isDemo && isDemoSpreadsheetId(tenant.googleSpreadsheetId)
            ? await appendLeadToDemoGoogleSheet({
                db,
                tenantId: tenant.id,
                lead,
                spreadsheetId: tenant.googleSpreadsheetId,
                sheetName: tenant.googleSheetName || "Leads",
              })
            : await appendLeadToGoogleSheet({
                lead,
                spreadsheetId: tenant.googleSpreadsheetId,
                sheetName: tenant.googleSheetName || "Leads",
              });
        success = res.success;
        httpStatus = res.httpStatus ?? null;
        responseSnippet = res.responseSnippet ?? null;
        externalReference = res.externalReference ?? null;
        errorMessage = res.errorMessage ?? null;
      }
    } else if (delivery.destinationType === "webhook") {
      if (!tenant.webhookUrl) {
        errorMessage = "Webhook URL is not configured for this tenant.";
      } else {
        const payload = buildOutboundLeadWebhookPayload({
          lead,
          tenant,
          idempotencyKey: delivery.idempotencyKey,
        });
        const res = options?.executors?.webhookSender
          ? await options.executors.webhookSender({
              webhookUrl: tenant.webhookUrl,
              webhookSecret: tenant.webhookSecret,
              payload,
            })
          : tenant.isDemo && isDemoWebhookUrl(tenant.webhookUrl)
            ? await deliverDemoWebhookRequest({
                db,
                tenant,
                webhookUrl: tenant.webhookUrl,
                webhookSecret: tenant.webhookSecret,
                payload,
                leadId: lead.id,
              })
            : await deliverWebhookRequest({
                webhookUrl: tenant.webhookUrl,
                webhookSecret: tenant.webhookSecret,
                payload,
              });
        success = res.success;
        httpStatus = res.httpStatus ?? null;
        responseSnippet = res.responseSnippet ?? null;
        errorMessage = res.errorMessage ?? null;
      }
    } else if (delivery.destinationType === "owner_email") {
      const rendered = renderOwnerNotificationEmail(
        {
          name: tenant.name,
          primaryColor: tenant.primaryColor,
          bookingUrl: resolveConsultationBookingUrl(tenant.bookingUrl),
          phone: tenant.phone || "(512) 555-0194",
          serviceArea: tenant.serviceArea || "Greater Austin & Central Texas",
          isDemo: tenant.isDemo,
        },
        {
          id: lead.id,
          fullName: lead.fullName,
          email: lead.email,
          phone: lead.phone,
          zipCode: lead.zipCode,
          city: lead.city,
          state: lead.state,
          projectType: lead.projectType,
          propertyType: lead.propertyType,
          budget: lead.budget,
          projectTimeline: lead.projectTimeline,
          projectDescription: lead.projectDescription,
          whatsappOptIn: lead.whatsappOptIn,
          emailConsent: lead.emailConsent,
          createdAt: lead.createdAt,
          unsubscribeUrl: `${config.appUrl}/api/unsubscribe?token=${encodeURIComponent(lead.unsubscribeToken)}`,
          adminLeadUrl: `${config.appUrl}/admin/leads/${lead.id}`,
        },
      );

      const res = await sendAndLogEmail({
        db,
        transport: options?.executors?.emailTransport,
        tenantId: tenant.id,
        leadId: lead.id,
        emailType: "owner_notification",
        category: "transactional",
        from: tenant.senderEmail,
        to: resolveEffectiveOwnerEmail(tenant.ownerEmail, config),
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        idempotencyKey: `owner_notify:${tenant.id}:${lead.id}`,
        now,
      });

      success = res.success;
      externalReference = res.providerMessageId ?? res.emailLogId;
      responseSnippet = res.simulated ? "Simulated email delivery" : "Email accepted by provider";
      errorMessage = res.errorMessage ?? null;

      // Dispatch any enabled additional owner alert channels (SMS / WhatsApp once approved)
      if (success) {
        await dispatchExtraOwnerAlertChannels({
          tenant,
          lead,
          kind: "new_lead",
          subject: rendered.subject,
          shortText: `${rendered.subject} — ${lead.fullName} ${lead.phone}`,
        });
      }
    } else {
      errorMessage = `Unsupported destination type: ${delivery.destinationType}`;
    }

    if (success) {
      await db.integrationDelivery.update({
        where: { id: delivery.id },
        data: {
          status: "success",
          httpStatus,
          responseSnippet: responseSnippet?.slice(0, 500) ?? null,
          externalReference,
          errorMessage: null,
          nextRetryAt: null,
          succeededAt: now,
        },
      });
      await db.activityLog.create({
        data: {
          tenantId: tenant.id,
          leadId: lead.id,
          action: "integration_delivery_succeeded",
          description: `Delivered lead to ${delivery.destinationType}${externalReference ? ` (${externalReference})` : ""}.`,
        },
      });
      result.succeeded += 1;
    } else {
      const errText = (errorMessage || "Integration delivery failed.").slice(0, 500);
      result.errors.push(`delivery=${delivery.id}(${delivery.destinationType}): ${errText}`);

      const canRetry = delivery.attempts < delivery.maxAttempts && !options?.deliveryId;
      const nextRetryAt = canRetry
        ? new Date(now.getTime() + delivery.attempts * 5 * 60 * 1000)
        : null;

      await db.integrationDelivery.update({
        where: { id: delivery.id },
        data: {
          status: canRetry ? "pending" : "failed",
          httpStatus,
          responseSnippet: responseSnippet?.slice(0, 500) ?? null,
          errorMessage: errText,
          nextRetryAt,
        },
      });

      await db.activityLog.create({
        data: {
          tenantId: tenant.id,
          leadId: lead.id,
          action: "integration_delivery_failed",
          description: `${delivery.destinationType} delivery attempt ${delivery.attempts}/${delivery.maxAttempts} failed: ${errText}`,
        },
      });

      // Alert Eta Logics internal ops team on integration failures (Google Sheets or Webhook)
      if (delivery.destinationType !== "owner_email") {
        await sendInternalFailureAlert({
          db,
          emailTransport: options?.executors?.emailTransport,
          tenant,
          lead,
          delivery,
          errorMessage: errText,
          now,
        });
      }

      if (canRetry) {
        result.retried += 1;
      } else {
        result.failed += 1;
      }
    }
  }

  return result;
}
