/**
 * Extensible Multi-Channel Notification Dispatcher (Email now; WhatsApp & SMS ready).
 *
 * Channel rules:
 *  - Homeowner WhatsApp welcome: ONLY sent when `lead.whatsappOptIn === true` AND
 *    `lead.emailConsent === true`, using a Meta-approved template payload.
 *    Leads who did NOT tick WhatsApp receive email now (and SMS later after A2P carrier approval).
 *  - Owner alerts (immediate + 10-minute uncontacted reminder): sent via Email now,
 *    with pluggable SMS & WhatsApp adapters ready to activate after carrier/template approval.
 */

import crypto from "crypto";
import type { Lead, PrismaClient, Tenant } from "@prisma/client";
import { buildCalBookingUrl } from "@/lib/booking-url";
import { prisma } from "@/lib/db";
import { extractFirstName } from "@/lib/validation";

export type NotificationChannelType = "email" | "whatsapp" | "sms";

export interface ChannelDispatchResult {
  channel: NotificationChannelType;
  attempted: boolean;
  success: boolean;
  simulated: boolean;
  providerMessageId: string | null;
  templateName?: string;
  skippedReason?: string;
  errorMessage?: string;
}

export interface OwnerChannelAlertPayload {
  tenant: Tenant;
  lead: Lead;
  kind: "new_lead" | "uncontacted_10m_reminder";
  subject: string;
  shortText: string;
}

export interface OwnerAlertChannelAdapter {
  channel: NotificationChannelType;
  isEnabled(tenant: Tenant): boolean;
  send(payload: OwnerChannelAlertPayload): Promise<ChannelDispatchResult>;
}

export const WHATSAPP_WELCOME_TEMPLATE_NAME = "oakline_design_visit_welcome";

/**
 * Dispatches the WhatsApp welcome message using a Meta-approved template structure.
 * Strictly enforces opt-in (`lead.whatsappOptIn === true` and `lead.emailConsent === true`).
 * Runs safely in simulation mode until `WHATSAPP_LIVE_SENDING=true` and Meta Cloud API
 * credentials (`WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`) are configured.
 */
export async function sendHomeownerWhatsAppWelcome(params: {
  db?: PrismaClient;
  tenant: Tenant;
  lead: Lead;
  bookingUrl: string;
}): Promise<ChannelDispatchResult> {
  const db = params.db ?? prisma;
  const { tenant, lead } = params;

  if (!lead.whatsappOptIn || !lead.emailConsent) {
    return {
      channel: "whatsapp",
      attempted: false,
      success: false,
      simulated: false,
      providerMessageId: null,
      skippedReason: !lead.whatsappOptIn
        ? "Lead did not opt into WhatsApp (email-only channel)."
        : "Lead did not grant contact consent.",
    };
  }

  const calLink = buildCalBookingUrl(
    params.bookingUrl,
    {
      name: lead.fullName,
      email: lead.email,
      leadId: lead.id,
    },
    { absolute: true },
  );
  const firstName = extractFirstName(lead.fullName);

  const liveEnabled = process.env.WHATSAPP_LIVE_SENDING === "true";
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || "").trim();
  const accessToken = (process.env.WHATSAPP_ACCESS_TOKEN || "").trim();
  const templateName =
    (process.env.WHATSAPP_WELCOME_TEMPLATE || WHATSAPP_WELCOME_TEMPLATE_NAME).trim();

  if (!liveEnabled || !phoneNumberId || !accessToken) {
    const simulatedId = `wa_sim_${crypto.randomBytes(8).toString("hex")}`;
    await db.activityLog.create({
      data: {
        tenantId: tenant.id,
        leadId: lead.id,
        action: "whatsapp_welcome_simulated",
        description: `Simulated Meta template '${templateName}' WhatsApp welcome message to ${lead.phone} with Cal.com booking link.`,
        metadataJson: JSON.stringify({
          channel: "whatsapp",
          templateName,
          providerMessageId: simulatedId,
          bookingUrl: calLink,
          metaTemplateRequired: true,
        }),
      },
    });
    return {
      channel: "whatsapp",
      attempted: true,
      success: true,
      simulated: true,
      providerMessageId: simulatedId,
      templateName,
    };
  }

  // Live Meta WhatsApp Cloud API delivery using an approved template (first message MUST be a Meta template)
  try {
    const digits = lead.phone.replace(/\D/g, "");
    const toNumber = digits.length === 10 ? `1${digits}` : digits;

    const resp = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: toNumber,
        type: "template",
        template: {
          name: templateName,
          language: { code: "en_US" },
          components: [
            {
              type: "body",
              parameters: [
                { type: "text", text: firstName },
                { type: "text", text: tenant.name },
                { type: "text", text: calLink },
              ],
            },
          ],
        },
      }),
      signal: AbortSignal.timeout(10_000),
    });

    const json = (await resp.json().catch(() => ({}))) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    };

    if (!resp.ok) {
      const errMsg = json.error?.message || `WhatsApp API HTTP ${resp.status}`;
      await db.activityLog.create({
        data: {
          tenantId: tenant.id,
          leadId: lead.id,
          action: "whatsapp_welcome_failed",
          description: `WhatsApp welcome template '${templateName}' failed: ${errMsg}`,
        },
      });
      return {
        channel: "whatsapp",
        attempted: true,
        success: false,
        simulated: false,
        providerMessageId: null,
        templateName,
        errorMessage: errMsg,
      };
    }

    const msgId = json.messages?.[0]?.id ?? null;
    await db.activityLog.create({
      data: {
        tenantId: tenant.id,
        leadId: lead.id,
        action: "whatsapp_welcome_sent",
        description: `Sent Meta template '${templateName}' WhatsApp welcome message to ${lead.phone}.`,
        metadataJson: JSON.stringify({
          channel: "whatsapp",
          templateName,
          providerMessageId: msgId,
        }),
      },
    });
    return {
      channel: "whatsapp",
      attempted: true,
      success: true,
      simulated: false,
      providerMessageId: msgId,
      templateName,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Unexpected WhatsApp transport error.";
    return {
      channel: "whatsapp",
      attempted: true,
      success: false,
      simulated: false,
      providerMessageId: null,
      templateName,
      errorMessage: errMsg,
    };
  }
}

/**
 * Pluggable SMS channel adapter for owner alerts (ready for A2P 10DLC carrier approval).
 * Stays inactive until `OWNER_SMS_ALERTS_ENABLED=true` and carrier credentials are approved.
 */
export const smsOwnerAlertAdapter: OwnerAlertChannelAdapter = {
  channel: "sms",
  isEnabled() {
    return process.env.OWNER_SMS_ALERTS_ENABLED === "true";
  },
  async send(payload) {
    return {
      channel: "sms",
      attempted: true,
      success: true,
      simulated: true,
      providerMessageId: `sms_sim_${crypto.randomBytes(6).toString("hex")}`,
      skippedReason: `SMS owner alert queued/simulated pending A2P carrier approval (${payload.kind}).`,
    };
  },
};

/**
 * Pluggable WhatsApp channel adapter for owner alerts (ready for Meta template approval).
 */
export const whatsappOwnerAlertAdapter: OwnerAlertChannelAdapter = {
  channel: "whatsapp",
  isEnabled() {
    return process.env.OWNER_WHATSAPP_ALERTS_ENABLED === "true";
  },
  async send(payload) {
    return {
      channel: "whatsapp",
      attempted: true,
      success: true,
      simulated: true,
      providerMessageId: `wa_owner_sim_${crypto.randomBytes(6).toString("hex")}`,
      skippedReason: `WhatsApp owner alert simulated pending Meta template approval (${payload.kind}).`,
    };
  },
};

export const EXTRA_OWNER_ALERT_ADAPTERS: OwnerAlertChannelAdapter[] = [
  smsOwnerAlertAdapter,
  whatsappOwnerAlertAdapter,
];

export async function dispatchExtraOwnerAlertChannels(
  payload: OwnerChannelAlertPayload,
  adapters: OwnerAlertChannelAdapter[] = EXTRA_OWNER_ALERT_ADAPTERS,
): Promise<ChannelDispatchResult[]> {
  const results: ChannelDispatchResult[] = [];
  for (const adapter of adapters) {
    if (!adapter.isEnabled(payload.tenant)) continue;
    try {
      results.push(await adapter.send(payload));
    } catch (err) {
      results.push({
        channel: adapter.channel,
        attempted: true,
        success: false,
        simulated: false,
        providerMessageId: null,
        errorMessage: err instanceof Error ? err.message : "Channel adapter error.",
      });
    }
  }
  return results;
}
