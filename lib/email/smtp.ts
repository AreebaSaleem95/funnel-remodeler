import nodemailer from "nodemailer";
import {
  formatSenderAddress,
  getAppConfig,
  isSmtpConfigured,
  type AppConfig,
} from "@/lib/config";
import type { EmailSendPayload, EmailTransportResult } from "@/lib/resend";

export interface SmtpVerificationResult {
  ok: boolean;
  host: string;
  port: number;
  secure: boolean;
  from: string;
  errorMessage?: string;
}

function sanitizeSmtpError(err: unknown, password: string): string {
  const raw = err instanceof Error ? err.message : "Unknown SMTP error.";
  if (password && raw.includes(password)) {
    return raw.split(password).join("[REDACTED]");
  }
  return raw;
}

export function createSmtpTransporter(config: AppConfig = getAppConfig()) {
  const secure = config.smtpPort === 465;
  return nodemailer.createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure,
    requireTLS: !secure,
    auth: {
      user: config.smtpUser,
      pass: config.smtpPassword,
    },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
    tls: {
      minVersion: "TLSv1.2",
    },
  });
}

export async function verifySmtpConnection(
  config: AppConfig = getAppConfig(),
): Promise<SmtpVerificationResult> {
  const from = formatSenderAddress(config.smtpFromName, config.smtpFromEmail);
  const secure = config.smtpPort === 465;

  if (!isSmtpConfigured(config)) {
    return {
      ok: false,
      host: config.smtpHost || "(not configured)",
      port: config.smtpPort,
      secure,
      from,
      errorMessage:
        "SMTP credentials are incomplete. Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, and SMTP_FROM_EMAIL.",
    };
  }

  const transporter = createSmtpTransporter(config);
  try {
    await transporter.verify();
    return {
      ok: true,
      host: config.smtpHost,
      port: config.smtpPort,
      secure,
      from,
    };
  } catch (err) {
    return {
      ok: false,
      host: config.smtpHost,
      port: config.smtpPort,
      secure,
      from,
      errorMessage: sanitizeSmtpError(err, config.smtpPassword),
    };
  } finally {
    transporter.close();
  }
}

export async function sendViaSmtp(
  payload: EmailSendPayload,
  config: AppConfig = getAppConfig(),
): Promise<EmailTransportResult> {
  if (!isSmtpConfigured(config)) {
    return {
      success: false,
      simulated: false,
      messageId: null,
      errorMessage: "SMTP transport is not configured.",
    };
  }

  const transporter = createSmtpTransporter(config);
  const effectiveFrom = formatSenderAddress(config.smtpFromName, config.smtpFromEmail);

  try {
    const info = await transporter.sendMail({
      from: effectiveFrom,
      to: payload.to,
      subject: payload.subject,
      html: payload.html,
      text: payload.text,
      headers: payload.idempotencyKey
        ? { "X-Idempotency-Key": payload.idempotencyKey }
        : undefined,
    });

    return {
      success: true,
      simulated: false,
      messageId: info.messageId || null,
    };
  } catch (err) {
    return {
      success: false,
      simulated: false,
      messageId: null,
      errorMessage: sanitizeSmtpError(err, config.smtpPassword),
    };
  } finally {
    transporter.close();
  }
}
