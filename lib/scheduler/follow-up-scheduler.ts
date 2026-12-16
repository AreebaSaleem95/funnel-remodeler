/**
 * Durable PostgreSQL Follow-Up Scheduler
 *
 * Adapted directly from the verified Eta Logics FollowUpDispatcherService & FollowUpEngineService
 * in `C:\Remodeler-FollowUp-System\app\services\dispatcher_service.py` and `followup_engine.py`:
 *  1. Persistent UTC schedules in PostgreSQL with unique `(tenant_id, lead_id, sequence_day)` & `idempotency_key`.
 *  2. Concurrency-safe batch claiming via `SELECT ... FOR UPDATE SKIP LOCKED` inside a DB transaction,
 *     transitioning due rows `pending -> processing` BEFORE invoking Resend.
 *  3. Pre-send live re-verification of tenant active state, booking status, unsubscribe status, and EmailLog idempotency.
 *  4. Bounded retry policy with backoff for temporary Resend failures (preventing endless loops).
 */

import type { Lead, Prisma, PrismaClient, ScheduledFollowUp, Tenant } from "@prisma/client";
import { renderFollowUpEmailByDay } from "@/emails/templates";
import { getAppConfig } from "@/lib/config";
import { prisma } from "@/lib/db";
import { sendAndLogEmail } from "@/lib/email/service";
import type { EmailTransport } from "@/lib/resend";
import {
  buildFollowUpIdempotencyKey,
  calculateFollowUpTimestampUtc,
  emailTypeForSequenceDay,
  isWithinSendingWindow,
  nextPermittedSendTimeUtc,
  parseFollowUpDays,
} from "@/lib/scheduler/policy";

export interface SchedulerBatchResult {
  checked: number;
  claimed: number;
  sent: number;
  suppressedBooked: number;
  suppressedUnsubscribed: number;
  suppressedInactiveTenant: number;
  suppressedFollowUpDisabled: number;
  deferredQuietHours: number;
  duplicateSkipped: number;
  recoveredStale: number;
  retried: number;
  failed: number;
  errors: string[];
}

export const STALE_PROCESSING_THRESHOLD_MS = 15 * 60 * 1000; // 15 minutes

/**
 * Recover jobs left in `processing` after a serverless timeout or worker crash.
 * - If a successful EmailLog already exists for the job's idempotencyKey, reconcile status to `sent`.
 * - Otherwise, mark terminal `failed` (never blindly auto-resend an uncertain interrupted send).
 */
export async function recoverStaleProcessingJobs(params: {
  db?: PrismaClient;
  now?: Date;
  staleThresholdMs?: number;
  tenantId?: string;
}): Promise<number> {
  const db = params.db ?? prisma;
  const now = params.now ?? new Date();
  const thresholdMs = params.staleThresholdMs ?? STALE_PROCESSING_THRESHOLD_MS;
  const cutoff = new Date(now.getTime() - thresholdMs);

  const staleJobs = await db.scheduledFollowUp.findMany({
    where: {
      status: "processing",
      lastAttemptAt: { lte: cutoff },
      ...(params.tenantId ? { tenantId: params.tenantId } : {}),
    },
    take: 50,
  });

  for (const job of staleJobs) {
    const existingSentLog = await db.emailLog.findUnique({
      where: { idempotencyKey: job.idempotencyKey },
    });

    if (
      existingSentLog &&
      (existingSentLog.status === "sent" || existingSentLog.status === "simulated_sent")
    ) {
      await db.scheduledFollowUp.update({
        where: { id: job.id },
        data: {
          status: "sent",
          sentAt: existingSentLog.sentAt ?? now,
          errorMessage: null,
        },
      });
      await db.activityLog.create({
        data: {
          tenantId: job.tenantId,
          leadId: job.leadId,
          action: "follow_up_stale_reconciled",
          description: `Recovered interrupted Day ${job.sequenceDay} processing job as sent using existing email log (no duplicate sent).`,
        },
      });
    } else {
      await db.scheduledFollowUp.update({
        where: { id: job.id },
        data: {
          status: "failed",
          errorMessage:
            "Recovered stale processing job (>15m); uncertain delivery outcome — not automatically resent.",
        },
      });
      await db.activityLog.create({
        data: {
          tenantId: job.tenantId,
          leadId: job.leadId,
          action: "follow_up_stale_recovered",
          description: `Day ${job.sequenceDay} follow-up was stuck in processing past timeout and marked failed without automatic resend to prevent duplicate emails.`,
        },
      });
    }
  }

  return staleJobs.length;
}

export async function scheduleFollowUpsForLead(
  tx: Prisma.TransactionClient | PrismaClient,
  lead: Pick<Lead, "id" | "tenantId" | "createdAt">,
  tenant: Pick<Tenant, "followUpDaysJson">,
): Promise<ScheduledFollowUp[]> {
  const days = parseFollowUpDays(tenant.followUpDaysJson);
  const created: ScheduledFollowUp[] = [];

  for (const day of days) {
    const scheduledAt = calculateFollowUpTimestampUtc(lead.createdAt, day);
    const idempotencyKey = buildFollowUpIdempotencyKey(lead.tenantId, lead.id, day);

    const record = await tx.scheduledFollowUp.upsert({
      where: { idempotencyKey },
      update: {},
      create: {
        tenantId: lead.tenantId,
        leadId: lead.id,
        sequenceDay: day,
        scheduledAt,
        status: "pending",
        attempts: 0,
        maxAttempts: 3,
        idempotencyKey,
      },
    });
    created.push(record);
  }

  return created;
}

export async function suppressPendingFollowUps(params: {
  db?: PrismaClient | Prisma.TransactionClient;
  tenantId: string;
  leadId: string;
  reason: string;
  followUpStatus: "cancelled" | "suppressed";
  leadFollowUpStatus: "suppressed" | "unsubscribed";
  actorId?: string | null;
}): Promise<number> {
  const db = params.db ?? prisma;
  const updated = await db.scheduledFollowUp.updateMany({
    where: {
      tenantId: params.tenantId,
      leadId: params.leadId,
      status: { in: ["pending", "processing"] },
    },
    data: {
      status: params.followUpStatus,
      errorMessage: params.reason,
    },
  });

  await db.lead.updateMany({
    where: { id: params.leadId, tenantId: params.tenantId },
    data: { followUpStatus: params.leadFollowUpStatus },
  });

  await db.activityLog.create({
    data: {
      tenantId: params.tenantId,
      leadId: params.leadId,
      actorId: params.actorId ?? null,
      action:
        params.leadFollowUpStatus === "unsubscribed"
          ? "follow_ups_unsubscribed"
          : "follow_ups_suppressed",
      description: `${updated.count} pending follow-up(s) marked ${params.followUpStatus}. Reason: ${params.reason}`,
    },
  });

  return updated.count;
}

export async function suppressTenantPendingFollowUps(params: {
  db?: PrismaClient | Prisma.TransactionClient;
  tenantId: string;
  actorId?: string | null;
}): Promise<number> {
  const db = params.db ?? prisma;
  const pendingRows = await db.scheduledFollowUp.findMany({
    where: {
      tenantId: params.tenantId,
      status: { in: ["pending", "processing"] },
    },
    select: { id: true, leadId: true },
  });

  if (pendingRows.length === 0) return 0;

  const leadIds = [...new Set(pendingRows.map((r) => r.leadId))];
  const updated = await db.scheduledFollowUp.updateMany({
    where: {
      tenantId: params.tenantId,
      status: { in: ["pending", "processing"] },
    },
    data: {
      status: "suppressed",
      errorMessage: "Tenant follow-up emails disabled",
    },
  });

  await db.lead.updateMany({
    where: {
      tenantId: params.tenantId,
      id: { in: leadIds },
      followUpStatus: { in: ["pending", "in_progress"] },
    },
    data: { followUpStatus: "suppressed" },
  });

  await db.activityLog.create({
    data: {
      tenantId: params.tenantId,
      actorId: params.actorId ?? null,
      action: "tenant_follow_ups_disabled",
      description: `Follow-up emails switched OFF; ${updated.count} pending marketing follow-up job(s) suppressed.`,
    },
  });

  return updated.count;
}

export async function processDueFollowUps(options?: {
  db?: PrismaClient;
  transport?: EmailTransport;
  now?: Date;
  batchSize?: number;
  tenantId?: string;
  leadId?: string;
  forceSequenceDay?: number;
}): Promise<SchedulerBatchResult> {
  const db = options?.db ?? prisma;
  const now = options?.now ?? new Date();
  const batchSize = Math.min(Math.max(options?.batchSize ?? 25, 1), 100);
  const config = getAppConfig();

  const result: SchedulerBatchResult = {
    checked: 0,
    claimed: 0,
    sent: 0,
    suppressedBooked: 0,
    suppressedUnsubscribed: 0,
    suppressedInactiveTenant: 0,
    suppressedFollowUpDisabled: 0,
    deferredQuietHours: 0,
    duplicateSkipped: 0,
    recoveredStale: 0,
    retried: 0,
    failed: 0,
    errors: [],
  };

  // Step 0: Recover any jobs stuck in `processing` after a prior timeout or crash
  result.recoveredStale = await recoverStaleProcessingJobs({
    db,
    now,
    tenantId: options?.tenantId,
  });

  // Step 1: Atomically claim due pending jobs using PostgreSQL FOR UPDATE SKIP LOCKED
  // (Prevents duplicate execution when concurrent cron invocations or workers overlap.)
  const claimedIds = await db.$transaction(async (tx) => {
    let rows: Array<{ id: string }>;

    if (options?.leadId && options?.tenantId && options?.forceSequenceDay) {
      rows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM scheduled_follow_ups
        WHERE status = 'pending'
          AND tenant_id = ${options.tenantId}
          AND lead_id = ${options.leadId}
          AND sequence_day = ${options.forceSequenceDay}
        ORDER BY scheduled_at ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      `;
    } else if (options?.tenantId && options?.leadId) {
      rows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM scheduled_follow_ups
        WHERE status = 'pending'
          AND tenant_id = ${options.tenantId}
          AND lead_id = ${options.leadId}
          AND scheduled_at <= ${now}
        ORDER BY scheduled_at ASC
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
      `;
    } else if (options?.tenantId) {
      rows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM scheduled_follow_ups
        WHERE status = 'pending'
          AND tenant_id = ${options.tenantId}
          AND scheduled_at <= ${now}
        ORDER BY scheduled_at ASC
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
      `;
    } else {
      rows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM scheduled_follow_ups
        WHERE status = 'pending'
          AND scheduled_at <= ${now}
        ORDER BY scheduled_at ASC
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
      `;
    }

    const ids = rows.map((r) => r.id);
    if (ids.length === 0) return [];

    await tx.scheduledFollowUp.updateMany({
      where: { id: { in: ids }, status: "pending" },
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

  for (const jobId of claimedIds) {
    const job = await db.scheduledFollowUp.findUnique({
      where: { id: jobId },
      include: { lead: true, tenant: true },
    });
    if (!job) continue;

    const { lead, tenant } = job;

    // 1. Re-check active tenant & per-tenant follow-up email toggle
    if (!tenant.isActive) {
      await db.scheduledFollowUp.update({
        where: { id: job.id },
        data: { status: "suppressed", errorMessage: "Tenant inactive" },
      });
      result.suppressedInactiveTenant += 1;
      continue;
    }

    if (!tenant.followUpEmailsEnabled) {
      await db.scheduledFollowUp.update({
        where: { id: job.id },
        data: { status: "suppressed", errorMessage: "Tenant follow-up emails disabled" },
      });
      result.suppressedFollowUpDisabled += 1;
      continue;
    }

    // 2. Re-check booking status
    if (lead.bookingStatus === "booked") {
      await db.scheduledFollowUp.update({
        where: { id: job.id },
        data: { status: "cancelled", errorMessage: "Lead already booked" },
      });
      result.suppressedBooked += 1;
      continue;
    }

    // 3. Re-check unsubscribe / marketing consent
    if (lead.unsubscribedAt !== null || !lead.emailConsent) {
      await db.scheduledFollowUp.update({
        where: { id: job.id },
        data: { status: "suppressed", errorMessage: "Lead unsubscribed or opted out" },
      });
      result.suppressedUnsubscribed += 1;
      continue;
    }

    // 4. Optional quiet-hours deferral (adapted from SchedulingPolicy)
    if (
      tenant.enforceQuietHours &&
      !options?.forceSequenceDay &&
      !isWithinSendingWindow({
        date: now,
        timezone: tenant.timezone,
        quietHoursStart: tenant.quietHoursStart,
        quietHoursEnd: tenant.quietHoursEnd,
        allowSunday: tenant.allowSundaySending,
      })
    ) {
      const nextTime = nextPermittedSendTimeUtc({
        date: now,
        timezone: tenant.timezone,
        quietHoursStart: tenant.quietHoursStart,
        quietHoursEnd: tenant.quietHoursEnd,
        allowSunday: tenant.allowSundaySending,
      });
      await db.scheduledFollowUp.update({
        where: { id: job.id },
        data: {
          status: "pending",
          scheduledAt: nextTime,
          attempts: Math.max(0, job.attempts - 1),
          errorMessage: "Deferred to next permitted sending window",
        },
      });
      result.deferredQuietHours += 1;
      continue;
    }

    // 5. Render & send email via centralized Resend service (idempotent via idempotencyKey)
    const rendered = renderFollowUpEmailByDay(
      job.sequenceDay,
      {
        name: tenant.name,
        primaryColor: tenant.primaryColor,
        bookingUrl: tenant.bookingUrl,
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
        projectType: lead.projectType,
        propertyType: lead.propertyType,
        budget: lead.budget,
        projectTimeline: lead.projectTimeline,
        projectDescription: lead.projectDescription,
        createdAt: lead.createdAt,
        unsubscribeUrl: `${config.appUrl}/api/unsubscribe?token=${encodeURIComponent(lead.unsubscribeToken)}`,
        adminLeadUrl: `${config.appUrl}/admin/leads/${lead.id}`,
      },
    );

    const outcome = await sendAndLogEmail({
      db,
      transport: options?.transport,
      tenantId: tenant.id,
      leadId: lead.id,
      scheduledFollowUpId: job.id,
      emailType: emailTypeForSequenceDay(job.sequenceDay),
      category: "marketing",
      from: tenant.senderEmail,
      to: lead.email,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      idempotencyKey: job.idempotencyKey,
      now,
    });

    if (outcome.duplicateSkipped) {
      await db.scheduledFollowUp.update({
        where: { id: job.id },
        data: { status: "sent", sentAt: job.sentAt ?? now, errorMessage: null },
      });
      result.duplicateSkipped += 1;
      continue;
    }

    if (outcome.success) {
      await db.scheduledFollowUp.update({
        where: { id: job.id },
        data: {
          status: "sent",
          sentAt: now,
          errorMessage: null,
        },
      });

      const remainingPending = await db.scheduledFollowUp.count({
        where: {
          tenantId: tenant.id,
          leadId: lead.id,
          status: "pending",
        },
      });

      await db.lead.update({
        where: { id: lead.id },
        data: {
          followUpStatus: remainingPending === 0 ? "completed" : "in_progress",
        },
      });

      await db.activityLog.create({
        data: {
          tenantId: tenant.id,
          leadId: lead.id,
          action: "follow_up_sent",
          description: `Day ${job.sequenceDay} follow-up email ${outcome.simulated ? "(simulated) " : ""}sent to ${lead.email}.`,
          metadataJson: JSON.stringify({
            sequenceDay: job.sequenceDay,
            emailLogId: outcome.emailLogId,
            providerMessageId: outcome.providerMessageId,
          }),
        },
      });

      result.sent += 1;
    } else {
      const errorMsg = outcome.errorMessage || "Email delivery failed.";
      result.errors.push(`job=${job.id}: ${errorMsg}`);

      if (job.attempts < job.maxAttempts) {
        const backoffMinutes = job.attempts * 15;
        const retryAt = new Date(now.getTime() + backoffMinutes * 60 * 1000);
        await db.scheduledFollowUp.update({
          where: { id: job.id },
          data: {
            status: "pending",
            scheduledAt: retryAt,
            errorMessage: errorMsg.slice(0, 500),
          },
        });
        result.retried += 1;
      } else {
        await db.scheduledFollowUp.update({
          where: { id: job.id },
          data: {
            status: "failed",
            errorMessage: errorMsg.slice(0, 500),
          },
        });
        result.failed += 1;
      }

      await db.activityLog.create({
        data: {
          tenantId: tenant.id,
          leadId: lead.id,
          action: "follow_up_failed",
          description: `Day ${job.sequenceDay} follow-up attempt ${job.attempts}/${job.maxAttempts} failed: ${errorMsg}`,
        },
      });
    }
  }

  return result;
}
