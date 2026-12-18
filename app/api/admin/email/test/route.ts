import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/auth/session";
import {
  formatSenderAddress,
  getAppConfig,
  isSmtpConfigured,
  resolveEmailDeliveryMode,
} from "@/lib/config";
import { sendAndLogEmail } from "@/lib/email/service";
import { verifySmtpConnection } from "@/lib/email/smtp";

const testEmailSchema = z.object({
  to: z.string().trim().email("Provide a valid recipient email address.").optional(),
});

/**
 * Authenticated admin endpoint to verify SMTP auth and optionally send a live test email
 * directly from the deployed Vercel runtime. Never returns SMTP passwords or secrets.
 */
export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  let body: unknown = {};
  try {
    const raw = await request.text();
    if (raw.trim()) body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = testEmailSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid recipient email." },
      { status: 400 },
    );
  }

  const config = getAppConfig();
  const mode = resolveEmailDeliveryMode(config);
  const smtpConfigured = isSmtpConfigured(config);
  const from = formatSenderAddress(config.smtpFromName, config.smtpFromEmail);

  const verification = smtpConfigured
    ? await verifySmtpConnection(config)
    : {
        ok: false,
        host: config.smtpHost || "(not configured)",
        port: config.smtpPort,
        secure: config.smtpPort === 465,
        from,
        errorMessage: "SMTP environment variables are not configured.",
      };

  if (!parsed.data.to) {
    return NextResponse.json(
      {
        mode,
        smtpConfigured,
        verified: verification.ok,
        host: verification.host,
        port: verification.port,
        from: verification.from,
        error: verification.errorMessage ?? null,
      },
      { status: verification.ok ? 200 : 503 },
    );
  }

  if (mode === "live_smtp" && !verification.ok) {
    return NextResponse.json(
      {
        mode,
        smtpConfigured,
        verified: false,
        from,
        error: verification.errorMessage || "SMTP authentication check failed.",
      },
      { status: 503 },
    );
  }

  const outcome = await sendAndLogEmail({
    tenantId: session.tenantId,
    leadId: null,
    emailType: "owner_notification",
    category: "transactional",
    from,
    to: parsed.data.to,
    subject: "Oakline Kitchen & Bath — Production Email Delivery Verification",
    html: `<div style="font-family:system-ui,sans-serif;color:#1F2937;max-width:560px;">
      <h2 style="color:#2F4F46;margin-top:0;">Email Delivery Verification</h2>
      <p>This test email was triggered from the Oakline Kitchen &amp; Bath production environment using sender <strong>${from.replace(/</g, "&lt;")}</strong>.</p>
      <p style="font-size:12px;color:#6B7280;">Mode: ${mode} &bull; Timestamp: ${new Date().toISOString()}</p>
    </div>`,
    text: `Email Delivery Verification\n\nTriggered from Oakline Kitchen & Bath production using sender ${from}.\nMode: ${mode}\nTimestamp: ${new Date().toISOString()}`,
  });

  return NextResponse.json(
    {
      mode,
      smtpConfigured,
      verified: verification.ok,
      sent: outcome.success,
      simulated: outcome.simulated,
      from,
      to: parsed.data.to,
      messageId: outcome.providerMessageId,
      emailLogId: outcome.emailLogId,
      error: outcome.errorMessage ?? null,
    },
    { status: outcome.success ? 200 : 502 },
  );
}
