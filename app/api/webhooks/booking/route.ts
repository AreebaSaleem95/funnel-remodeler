import { NextResponse } from "next/server";
import { updateLeadBookingStatus, verifyWebhookSignature } from "@/lib/booking";
import { getAppConfig, isValidProductionSecret } from "@/lib/config";
import { prisma } from "@/lib/db";
import { resolveTenantBySlug } from "@/lib/tenant/resolver";
import { bookingWebhookSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const config = getAppConfig();
  if (!isValidProductionSecret(config.bookingWebhookSecret, 16)) {
    return NextResponse.json(
      { error: "Booking webhook secret is not configured." },
      { status: 503 },
    );
  }

  const rawBody = await request.text();
  const signature =
    request.headers.get("x-cal-signature-256") ||
    request.headers.get("x-webhook-signature");

  if (!verifyWebhookSignature(rawBody, signature, config.bookingWebhookSecret)) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  let jsonBody: unknown;
  try {
    jsonBody = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = bookingWebhookSchema.safeParse(jsonBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid booking webhook payload.", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { triggerEvent, payload } = parsed.data;
  const metadataTenantSlug =
    typeof payload.metadata?.tenantSlug === "string" ? payload.metadata.tenantSlug : undefined;
  const tenant = await resolveTenantBySlug(payload.tenantSlug || metadataTenantSlug);
  if (!tenant) {
    return NextResponse.json({ error: "Target tenant not found." }, { status: 404 });
  }

  const metadataLeadId =
    typeof payload.metadata?.leadId === "string" ? payload.metadata.leadId : undefined;
  const targetLeadId = payload.leadId || metadataLeadId;
  const attendeeEmail = payload.attendees?.[0]?.email?.toLowerCase();

  let lead = null;
  if (targetLeadId) {
    lead = await prisma.lead.findFirst({
      where: { id: targetLeadId, tenantId: tenant.id },
    });
  } else if (attendeeEmail) {
    lead = await prisma.lead.findFirst({
      where: { email: attendeeEmail, tenantId: tenant.id },
      orderBy: { createdAt: "desc" },
    });
  }

  if (!lead) {
    return NextResponse.json({ error: "Matching lead not found for booking event." }, { status: 404 });
  }

  const bookingStatus = triggerEvent === "BOOKING_CANCELLED" ? "cancelled" : "booked";
  const parsedVisitTime =
    payload.startTime && !Number.isNaN(Date.parse(payload.startTime))
      ? new Date(payload.startTime)
      : undefined;

  const result = await updateLeadBookingStatus({
    tenantId: tenant.id,
    leadId: lead.id,
    bookingStatus,
    provider: "cal_com",
    externalBookingId: payload.uid,
    visitScheduledAt: parsedVisitTime,
    notes: `Cal.com webhook event: ${triggerEvent}`,
  });

  if (!result) {
    return NextResponse.json(
      { error: "Booking reference conflict across tenant boundary." },
      { status: 409 },
    );
  }

  return NextResponse.json({
    success: true,
    leadId: lead.id,
    bookingStatus,
    duplicateWebhook: result.duplicateWebhook,
    suppressedCount: result.suppressedCount,
  });
}
