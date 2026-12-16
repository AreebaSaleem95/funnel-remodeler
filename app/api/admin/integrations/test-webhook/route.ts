import crypto from "crypto";
import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import {
  deliverDemoWebhookRequest,
  isDemoWebhookUrl,
} from "@/lib/demo/demo-integrations";
import {
  buildOutboundLeadWebhookPayload,
  sendTestWebhook,
} from "@/lib/integrations/webhook";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  let body: { webhookUrl?: string; webhookSecret?: string } = {};
  try {
    body = (await request.json()) as { webhookUrl?: string; webhookSecret?: string };
  } catch {
    // allow empty body to test saved tenant config
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: session.tenantId },
    select: { id: true, slug: true, name: true, isDemo: true, webhookUrl: true, webhookSecret: true },
  });
  if (!tenant) {
    return NextResponse.json({ error: "Tenant not found." }, { status: 404 });
  }

  const webhookUrl = (body.webhookUrl ?? tenant.webhookUrl ?? "").trim();
  const webhookSecret =
    body.webhookSecret && body.webhookSecret.trim().length > 0
      ? body.webhookSecret.trim()
      : tenant.webhookSecret;

  if (!webhookUrl) {
    return NextResponse.json(
      { success: false, errorMessage: "Enter an HTTPS webhook URL before testing." },
      { status: 400 },
    );
  }

  let result;
  if (tenant.isDemo && isDemoWebhookUrl(webhookUrl)) {
    const testId = `test_${crypto.randomBytes(6).toString("hex")}`;
    const payload = buildOutboundLeadWebhookPayload({
      tenant,
      idempotencyKey: `webhook:test:${tenant.id}:${testId}`,
      event: "lead.test",
      lead: {
        id: testId,
        fullName: "Test Homeowner (Demo Zapier Check)",
        email: "webhook-test@example.com",
        phone: "(512) 555-0100",
        zipCode: "78704",
        projectType: "kitchen",
        propertyType: "single_family",
        budget: "$30,000–$50,000",
        projectTimeline: "1_3_months",
        projectDescription:
          "[DEMO] Automated webhook connectivity test from Oakline Quote Funnel admin settings.",
        bookingStatus: "not_booked",
        followUpStatus: "pending",
        utmSource: "admin_webhook_test",
        utmMedium: "test",
        utmCampaign: "connection_check",
        landingPageUrl: null,
        referrer: null,
        createdAt: new Date(),
      },
    });
    result = await deliverDemoWebhookRequest({
      tenant,
      webhookUrl,
      webhookSecret,
      payload,
    });
  } else {
    result = await sendTestWebhook({
      tenant,
      webhookUrl,
      webhookSecret,
    });
  }

  await prisma.activityLog.create({
    data: {
      tenantId: session.tenantId,
      actorId: session.userId,
      action: result.success ? "webhook_test_succeeded" : "webhook_test_failed",
      description: result.success
        ? `Test webhook succeeded (HTTP ${result.httpStatus ?? 200}).`
        : `Test webhook failed: ${result.errorMessage || "Unknown error"}`,
    },
  });

  return NextResponse.json(result, { status: result.success ? 200 : 400 });
}
