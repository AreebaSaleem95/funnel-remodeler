/**
 * SMTP Authentication & Live Test Email Verification Script.
 *
 * Reads SMTP credentials strictly from environment variables — never hardcodes
 * or prints SMTP_PASSWORD.
 *
 * Usage (PowerShell):
 *   $env:SMTP_HOST="smtp.hostinger.com"
 *   $env:SMTP_PORT="465"
 *   $env:SMTP_USER="demo@etalogics.com"
 *   $env:SMTP_PASSWORD="<mailbox-password>"
 *   $env:SMTP_FROM_EMAIL="demo@etalogics.com"
 *   $env:SMTP_FROM_NAME="Oakline Kitchen & Bath"
 *   $env:SMTP_TEST_TO="your-inbox@example.com"
 *   npm.cmd run email:verify-smtp
 */

import { formatSenderAddress, getAppConfig, isSmtpConfigured } from "../lib/config";
import { sendViaSmtp, verifySmtpConnection } from "../lib/email/smtp";

async function main() {
  const config = getAppConfig();
  const from = formatSenderAddress(config.smtpFromName, config.smtpFromEmail);

  console.log("=== Oakline SMTP Verification ===");
  console.log(`Host: ${config.smtpHost || "(unset)"}`);
  console.log(`Port: ${config.smtpPort} (TLS=${config.smtpPort === 465 ? "implicit" : "STARTTLS"})`);
  console.log(`User: ${config.smtpUser || "(unset)"}`);
  console.log(`From: ${from}`);

  if (!isSmtpConfigured(config)) {
    console.error(
      "FAIL: SMTP is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, and SMTP_FROM_EMAIL.",
    );
    process.exit(1);
  }

  console.log("1. Testing SMTP TLS handshake and authentication...");
  const check = await verifySmtpConnection(config);
  if (!check.ok) {
    console.error(`FAIL: SMTP authentication failed — ${check.errorMessage}`);
    process.exit(1);
  }
  console.log("PASS: SMTP authentication succeeded.");

  const toArg = process.argv.find((a) => a.startsWith("--to="))?.slice("--to=".length);
  const testTo = (toArg || process.env.SMTP_TEST_TO || "").trim();

  if (!testTo) {
    console.log("Skipping test send (set SMTP_TEST_TO or pass --to=recipient@domain.com to send).");
    return;
  }

  console.log(`2. Sending live verification email to ${testTo}...`);
  const sent = await sendViaSmtp(
    {
      from,
      to: testTo,
      subject: "Oakline Kitchen & Bath — SMTP Delivery Verification",
      html: `<div style="font-family:system-ui,sans-serif;color:#1F2937;max-width:560px;">
        <h2 style="color:#2F4F46;margin-top:0;">SMTP Delivery Verified</h2>
        <p>This test email confirms authenticated SMTP delivery from <strong>${from.replace(/</g, "&lt;")}</strong> for the Oakline Kitchen &amp; Bath Quote Funnel.</p>
        <p style="font-size:12px;color:#6B7280;">Timestamp: ${new Date().toISOString()}</p>
      </div>`,
      text: `SMTP Delivery Verified\n\nThis test email confirms authenticated SMTP delivery from ${from} for the Oakline Kitchen & Bath Quote Funnel.\nTimestamp: ${new Date().toISOString()}`,
    },
    config,
  );

  if (!sent.success) {
    console.error(`FAIL: Test email rejected — ${sent.errorMessage}`);
    process.exit(1);
  }

  console.log(`PASS: Test email accepted by SMTP server (messageId=${sent.messageId ?? "n/a"}).`);
}

main().catch((err) => {
  console.error("SMTP verification error:", err instanceof Error ? err.message : "Unknown error");
  process.exit(1);
});
