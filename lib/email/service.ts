import type { PrismaClient } from "@prisma/client";
import { resolveEffectiveSender } from "@/lib/config";
import { prisma } from "@/lib/db";
import {
  defaultEmailTransport,
  type EmailTransport,
  type EmailTransportResult,
} from "@/lib/resend";

export type EmailType =
  | "customer_confirmation"
  | "owner_notification"
  | "owner_uncontacted_reminder"
  | "visit_confirmation"
  | "visit_reminder_24h"
  | "visit_reminder_2h"
  | "follow_up_day_1"
  | "follow_up_day_3"
  | "follow_up_day_7";

export type EmailCategory = "transactional" | "marketing";

export interface SendAndLogEmailParams {
  db?: PrismaClient;
  transport?: EmailTransport;
  tenantId: string;
  leadId?: string | null;
  scheduledFollowUpId?: string | null;
  emailType: EmailType;
  category: EmailCategory;
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey?: string;
  now?: Date;
}

export interface SendAndLogEmailOutcome {
  success: boolean;
  duplicateSkipped: boolean;
  simulated: boolean;
  emailLogId: string;
  providerMessageId: string | null;
  errorMessage?: string;
}

export async function sendAndLogEmail(
  params: SendAndLogEmailParams,
): Promise<SendAndLogEmailOutcome> {
  const db = params.db ?? prisma;
  const transport = params.transport ?? defaultEmailTransport;
  const now = params.now ?? new Date();

  if (params.idempotencyKey) {
    const existing = await db.emailLog.findUnique({
      where: { idempotencyKey: params.idempotencyKey },
    });
    if (existing && (existing.status === "sent" || existing.status === "simulated_sent")) {
      return {
        success: true,
        duplicateSkipped: true,
        simulated: existing.status === "simulated_sent",
        emailLogId: existing.id,
        providerMessageId: existing.providerMessageId,
      };
    }
  }

  const effectiveFrom = resolveEffectiveSender(params.from);
  let transportResult: EmailTransportResult;
  try {
    transportResult = await transport({
      from: effectiveFrom,
      to: params.to,
      subject: params.subject,
      html: params.html,
      text: params.text,
      idempotencyKey: params.idempotencyKey,
    });
  } catch (err) {
    transportResult = {
      success: false,
      simulated: false,
      messageId: null,
      errorMessage: err instanceof Error ? err.message : "Unexpected email transport error.",
    };
  }

  const status = transportResult.success
    ? transportResult.simulated
      ? "simulated_sent"
      : "sent"
    : "failed";

  // Keep idempotencyKey only on successful sends so a retried failed send can succeed cleanly
  const log = await db.emailLog.create({
    data: {
      tenantId: params.tenantId,
      leadId: params.leadId ?? null,
      scheduledFollowUpId: params.scheduledFollowUpId ?? null,
      emailType: params.emailType,
      category: params.category,
      recipient: params.to,
      subject: params.subject,
      htmlBody: params.html,
      providerMessageId: transportResult.messageId,
      idempotencyKey: transportResult.success ? params.idempotencyKey ?? null : null,
      status,
      errorMessage: transportResult.errorMessage ?? null,
      sentAt: transportResult.success ? now : null,
    },
  });

  return {
    success: transportResult.success,
    duplicateSkipped: false,
    simulated: transportResult.simulated,
    emailLogId: log.id,
    providerMessageId: transportResult.messageId,
    errorMessage: transportResult.errorMessage,
  };
}
