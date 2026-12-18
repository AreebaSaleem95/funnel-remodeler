import crypto from "crypto";
import { Resend } from "resend";
import {
  getAppConfig,
  resolveEffectiveSender,
  resolveEmailDeliveryMode,
} from "@/lib/config";
import { sendViaSmtp } from "@/lib/email/smtp";

export interface EmailSendPayload {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey?: string;
}

export interface EmailTransportResult {
  success: boolean;
  simulated: boolean;
  messageId: string | null;
  errorMessage?: string;
}

export type EmailTransport = (payload: EmailSendPayload) => Promise<EmailTransportResult>;

let cachedResend: Resend | null = null;
let cachedApiKey = "";

function getResendClient(apiKey: string): Resend {
  if (!cachedResend || cachedApiKey !== apiKey) {
    cachedResend = new Resend(apiKey);
    cachedApiKey = apiKey;
  }
  return cachedResend;
}

export const defaultEmailTransport: EmailTransport = async (
  payload: EmailSendPayload,
): Promise<EmailTransportResult> => {
  const config = getAppConfig();
  const mode = resolveEmailDeliveryMode(config, payload.from);

  if (mode === "simulation_only") {
    return {
      success: true,
      simulated: true,
      messageId: `sim_${crypto.randomBytes(10).toString("hex")}`,
    };
  }

  if (mode === "live_smtp") {
    return sendViaSmtp(
      {
        ...payload,
        from: resolveEffectiveSender(payload.from, config),
      },
      config,
    );
  }

  try {
    const resend = getResendClient(config.resendApiKey);
    const response = await resend.emails.send(
      {
        from: resolveEffectiveSender(payload.from, config),
        to: payload.to,
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
      },
      payload.idempotencyKey ? { idempotencyKey: payload.idempotencyKey } : undefined,
    );

    if (response.error) {
      return {
        success: false,
        simulated: false,
        messageId: null,
        errorMessage: response.error.message || "Resend API rejected email request.",
      };
    }

    return {
      success: true,
      simulated: false,
      messageId: response.data?.id ?? null,
    };
  } catch (err) {
    return {
      success: false,
      simulated: false,
      messageId: null,
      errorMessage: err instanceof Error ? err.message : "Unknown Resend transport error.",
    };
  }
};
