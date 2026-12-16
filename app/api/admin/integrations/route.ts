import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import {
  isDemoSpreadsheetId,
  isDemoWebhookUrl,
} from "@/lib/demo/demo-integrations";
import {
  getGoogleSheetsServiceStatus,
  isValidSpreadsheetId,
} from "@/lib/integrations/google-sheets";
import { validateWebhookUrlSyntax } from "@/lib/integrations/url-safety";
import { suppressTenantPendingFollowUps } from "@/lib/scheduler/follow-up-scheduler";

export const dynamic = "force-dynamic";

const updateIntegrationsSchema = z.object({
  followUpEmailsEnabled: z.boolean().optional(),
  ownerEmail: z.string().trim().email("Valid client notification email required.").optional(),
  googleSheetsEnabled: z.boolean().optional(),
  googleSpreadsheetId: z.string().trim().max(120).nullable().optional(),
  googleSheetName: z.string().trim().min(1).max(64).optional(),
  webhookEnabled: z.boolean().optional(),
  webhookUrl: z.string().trim().max(500).nullable().optional(),
  webhookSecret: z.string().trim().max(256).optional(),
  clearWebhookSecret: z.boolean().optional(),
});

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const [
    tenant,
    succeededCount,
    failedCount,
    pendingCount,
    lastSheetSuccess,
    lastWebhookDelivery,
    recentDeliveries,
  ] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: session.tenantId },
      select: {
        id: true,
        name: true,
        slug: true,
        ownerEmail: true,
        isDemo: true,
        followUpEmailsEnabled: true,
        googleSheetsEnabled: true,
        googleSpreadsheetId: true,
        googleSheetName: true,
        webhookEnabled: true,
        webhookUrl: true,
        webhookSecret: true,
      },
    }),
    prisma.integrationDelivery.count({
      where: { tenantId: session.tenantId, status: "success" },
    }),
    prisma.integrationDelivery.count({
      where: { tenantId: session.tenantId, status: "failed" },
    }),
    prisma.integrationDelivery.count({
      where: { tenantId: session.tenantId, status: { in: ["pending", "processing"] } },
    }),
    prisma.integrationDelivery.findFirst({
      where: {
        tenantId: session.tenantId,
        destinationType: "google_sheets",
        status: "success",
      },
      orderBy: { succeededAt: "desc" },
      select: { succeededAt: true, externalReference: true },
    }),
    prisma.integrationDelivery.findFirst({
      where: {
        tenantId: session.tenantId,
        destinationType: "webhook",
      },
      orderBy: { updatedAt: "desc" },
      select: {
        status: true,
        httpStatus: true,
        errorMessage: true,
        lastAttemptAt: true,
        succeededAt: true,
      },
    }),
    prisma.integrationDelivery.findMany({
      where: { tenantId: session.tenantId },
      orderBy: { updatedAt: "desc" },
      take: 30,
      include: {
        lead: {
          select: { id: true, fullName: true, email: true, projectType: true },
        },
      },
    }),
  ]);

  if (!tenant) {
    return NextResponse.json({ error: "Tenant not found." }, { status: 404 });
  }

  return NextResponse.json({
    settings: {
      tenantId: tenant.id,
      tenantName: tenant.name,
      tenantSlug: tenant.slug,
      isDemo: tenant.isDemo,
      ownerEmail: tenant.ownerEmail,
      followUpEmailsEnabled: tenant.followUpEmailsEnabled,
      googleSheetsEnabled: tenant.googleSheetsEnabled,
      googleSpreadsheetId: tenant.googleSpreadsheetId || "",
      googleSheetName: tenant.googleSheetName || "Leads",
      webhookEnabled: tenant.webhookEnabled,
      webhookUrl: tenant.webhookUrl || "",
      hasWebhookSecret: Boolean(tenant.webhookSecret && tenant.webhookSecret.length > 0),
    },
    googleServiceAccount: getGoogleSheetsServiceStatus(),
    statusSummary: {
      lastSheetSyncAt: lastSheetSuccess?.succeededAt ?? null,
      lastSheetRange: lastSheetSuccess?.externalReference ?? null,
      lastWebhookStatus: lastWebhookDelivery?.status ?? null,
      lastWebhookHttpStatus: lastWebhookDelivery?.httpStatus ?? null,
      lastWebhookError: lastWebhookDelivery?.errorMessage ?? null,
      lastWebhookAttemptAt: lastWebhookDelivery?.lastAttemptAt ?? null,
    },
    monitoring: {
      succeeded: succeededCount,
      failed: failedCount,
      pending: pendingCount,
    },
    recentDeliveries,
  });
}

export async function PATCH(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = updateIntegrationsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid integration settings.", fieldErrors: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  const existing = await prisma.tenant.findUnique({ where: { id: session.tenantId } });
  if (!existing) {
    return NextResponse.json({ error: "Tenant not found." }, { status: 404 });
  }

  const data = parsed.data;
  const nextSheetsEnabled = data.googleSheetsEnabled ?? existing.googleSheetsEnabled;
  const nextSpreadsheetId =
    data.googleSpreadsheetId !== undefined
      ? data.googleSpreadsheetId || null
      : existing.googleSpreadsheetId;

  if (
    nextSpreadsheetId &&
    !isValidSpreadsheetId(nextSpreadsheetId) &&
    !(existing.isDemo && isDemoSpreadsheetId(nextSpreadsheetId))
  ) {
    return NextResponse.json(
      { error: "Invalid Google Spreadsheet ID format." },
      { status: 400 },
    );
  }
  if (nextSheetsEnabled && !nextSpreadsheetId) {
    return NextResponse.json(
      { error: "Provide a Google Spreadsheet ID before enabling Google Sheets export." },
      { status: 400 },
    );
  }

  const nextWebhookEnabled = data.webhookEnabled ?? existing.webhookEnabled;
  const rawWebhookUrl =
    data.webhookUrl !== undefined ? data.webhookUrl || null : existing.webhookUrl;
  let normalizedWebhookUrl: string | null = rawWebhookUrl;

  if (rawWebhookUrl) {
    if (existing.isDemo && isDemoWebhookUrl(rawWebhookUrl)) {
      normalizedWebhookUrl = rawWebhookUrl.trim();
    } else {
      const check = validateWebhookUrlSyntax(rawWebhookUrl);
      if (!check.valid || !check.normalizedUrl) {
        return NextResponse.json(
          { error: check.error || "Invalid webhook URL." },
          { status: 400 },
        );
      }
      normalizedWebhookUrl = check.normalizedUrl;
    }
  }
  if (nextWebhookEnabled && !normalizedWebhookUrl) {
    return NextResponse.json(
      { error: "Provide a valid HTTPS webhook URL before enabling webhooks." },
      { status: 400 },
    );
  }

  const nextFollowUpEnabled = data.followUpEmailsEnabled ?? existing.followUpEmailsEnabled;
  const turningFollowUpsOff = existing.followUpEmailsEnabled && !nextFollowUpEnabled;

  let suppressedFollowUps = 0;

  const updated = await prisma.$transaction(async (tx) => {
    const tenant = await tx.tenant.update({
      where: { id: session.tenantId },
      data: {
        ownerEmail: data.ownerEmail ?? existing.ownerEmail,
        followUpEmailsEnabled: nextFollowUpEnabled,
        googleSheetsEnabled: nextSheetsEnabled,
        googleSpreadsheetId: nextSpreadsheetId,
        googleSheetName: data.googleSheetName ?? existing.googleSheetName,
        webhookEnabled: nextWebhookEnabled,
        webhookUrl: normalizedWebhookUrl,
        ...(data.clearWebhookSecret
          ? { webhookSecret: null }
          : data.webhookSecret && data.webhookSecret.length > 0
            ? { webhookSecret: data.webhookSecret }
            : {}),
      },
    });

    if (turningFollowUpsOff) {
      suppressedFollowUps = await suppressTenantPendingFollowUps({
        db: tx,
        tenantId: session.tenantId,
        actorId: session.userId,
      });
    }

    await tx.activityLog.create({
      data: {
        tenantId: session.tenantId,
        actorId: session.userId,
        action: "integration_settings_updated",
        description: `Updated routing settings (Google Sheets: ${nextSheetsEnabled ? "ON" : "OFF"}, Webhook: ${nextWebhookEnabled ? "ON" : "OFF"}, Follow-Up Emails: ${nextFollowUpEnabled ? "ON" : "OFF"}).`,
      },
    });

    return tenant;
  });

  return NextResponse.json({
    success: true,
    suppressedFollowUps,
    settings: {
      tenantId: updated.id,
      ownerEmail: updated.ownerEmail,
      followUpEmailsEnabled: updated.followUpEmailsEnabled,
      googleSheetsEnabled: updated.googleSheetsEnabled,
      googleSpreadsheetId: updated.googleSpreadsheetId || "",
      googleSheetName: updated.googleSheetName || "Leads",
      webhookEnabled: updated.webhookEnabled,
      webhookUrl: updated.webhookUrl || "",
      hasWebhookSecret: Boolean(updated.webhookSecret && updated.webhookSecret.length > 0),
    },
  });
}
