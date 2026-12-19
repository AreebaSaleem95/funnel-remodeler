import { buildCalBookingUrl } from "@/lib/booking-url";
import {
  extractFirstName,
  PROJECT_TYPE_LABELS,
  PROPERTY_TYPE_LABELS,
  TIMELINE_LABELS,
} from "@/lib/validation";

export interface EmailRenderResult {
  subject: string;
  html: string;
  text: string;
}

export interface TenantEmailBrand {
  name: string;
  primaryColor: string;
  bookingUrl: string;
  phone: string;
  serviceArea: string;
  isDemo: boolean;
}

export interface LeadEmailContext {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  zipCode: string;
  city?: string | null;
  state?: string | null;
  projectType: string;
  propertyType: string;
  budget: string;
  projectTimeline: string;
  projectDescription: string;
  whatsappOptIn?: boolean;
  emailConsent?: boolean;
  createdAt: Date;
  unsubscribeUrl: string;
  adminLeadUrl: string;
}

const SHORT_PROJECT_LABELS: Record<string, string> = {
  kitchen: "Kitchen",
  bathroom: "Bathroom",
  full_home: "Full Home",
  both: "Kitchen & Bath",
  other: "Other",
};

export function formatLeadLocationShort(lead: {
  city?: string | null;
  state?: string | null;
  zipCode: string;
}): string {
  const parts: string[] = [];
  if (lead.city?.trim()) parts.push(lead.city.trim());
  if (lead.state?.trim()) parts.push(lead.state.trim());
  if (lead.zipCode?.trim()) parts.push(lead.zipCode.trim());
  return parts.join(" ");
}

export function formatLeadCityDisplay(lead: {
  city?: string | null;
  state?: string | null;
  zipCode: string;
}): string {
  if (lead.city?.trim() && lead.state?.trim()) {
    return `${lead.city.trim()}, ${lead.state.trim()} ${lead.zipCode}`.trim();
  }
  if (lead.city?.trim()) {
    return `${lead.city.trim()} (${lead.zipCode})`;
  }
  return `ZIP ${lead.zipCode}`;
}

export function toTelHref(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `tel:+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `tel:+${digits}`;
  return `tel:${digits || phone}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatLabel(map: Record<string, string>, key: string): string {
  return map[key] || key;
}

function buildBookingUrl(baseUrl: string, lead: LeadEmailContext): string {
  return buildCalBookingUrl(
    baseUrl,
    {
      name: lead.fullName,
      email: lead.email,
      leadId: lead.id,
    },
    { absolute: true },
  );
}

function wrapEmailLayout(params: {
  brand: TenantEmailBrand;
  preheader: string;
  title: string;
  bodyHtml: string;
  unsubscribeUrl?: string;
}): string {
  const { brand, preheader, title, bodyHtml, unsubscribeUrl } = params;
  const primary = brand.primaryColor || "#2F4F46";
  const demoNotice = brand.isDemo
    ? `<p style="margin:0 0 8px 0;font-size:11px;color:#6B7280;letter-spacing:0.04em;text-transform:uppercase;">Demo Environment — Fictional Contractor (${escapeHtml(brand.name)})</p>`
    : "";
  const unsubscribeBlock = unsubscribeUrl
    ? `<p style="margin:12px 0 0 0;font-size:12px;color:#6B7280;">Prefer not to receive follow-up reminders? <a href="${escapeHtml(unsubscribeUrl)}" style="color:${escapeHtml(primary)};text-decoration:underline;">Unsubscribe here</a>.</p>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F5F5F3;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1F2937;">
  <span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</span>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F5F5F3;padding:28px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#FFFFFF;border:1px solid #E5E7EB;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="background-color:${escapeHtml(primary)};padding:24px 32px;">
              <p style="margin:0;font-size:20px;font-weight:700;color:#FFFFFF;letter-spacing:-0.01em;">${escapeHtml(brand.name)}</p>
              <p style="margin:4px 0 0 0;font-size:12px;color:#D1DBD7;">Kitchen &amp; Bathroom Remodeling</p>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 16px 0;font-size:22px;line-height:1.3;color:#111827;">${escapeHtml(title)}</h1>
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px;background-color:#F9FAFB;border-top:1px solid #E5E7EB;">
              ${demoNotice}
              <p style="margin:0;font-size:12px;color:#4B5563;">${escapeHtml(brand.name)} &bull; ${escapeHtml(brand.phone)} &bull; ${escapeHtml(brand.serviceArea)}</p>
              ${unsubscribeBlock}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderCustomerConfirmationEmail(
  brand: TenantEmailBrand,
  lead: LeadEmailContext,
): EmailRenderResult {
  const firstName = extractFirstName(lead.fullName);
  const projectLabel = formatLabel(PROJECT_TYPE_LABELS, lead.projectType);
  const timelineLabel = formatLabel(TIMELINE_LABELS, lead.projectTimeline);
  const cityDisplay = formatLeadCityDisplay(lead);
  const bookingHref = buildBookingUrl(brand.bookingUrl, lead);
  const subject = `Your free design visit request – ${brand.name}`;

  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;">
      Thanks for contacting <strong>${escapeHtml(brand.name)}</strong>. We have received your free design visit request and our team will reach out shortly.
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0;background-color:#F9FAFB;border:1px solid #E5E7EB;border-radius:6px;">
      <tr>
        <td style="padding:16px 20px;font-size:14px;line-height:1.7;color:#374151;">
          <strong>Your Request Summary</strong><br />
          <strong>Project:</strong> ${escapeHtml(projectLabel)}<br />
          <strong>Budget:</strong> ${escapeHtml(lead.budget)}<br />
          <strong>Timeline:</strong> ${escapeHtml(timelineLabel)}<br />
          <strong>City:</strong> ${escapeHtml(cityDisplay)}
        </td>
      </tr>
    </table>
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;">
      Want to lock in a time right away? Pick a convenient slot on our calendar below:
    </p>
    <p style="margin:24px 0;">
      <a href="${escapeHtml(bookingHref)}" style="display:inline-block;padding:13px 26px;background-color:${escapeHtml(brand.primaryColor)};color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;border-radius:6px;">
        Pick a time for your visit
      </a>
    </p>
    <p style="margin:0;font-size:14px;line-height:1.6;color:#4B5563;">
      Questions before we meet? Reply to this email or call us at <a href="${escapeHtml(toTelHref(brand.phone))}" style="color:${escapeHtml(brand.primaryColor)};">${escapeHtml(brand.phone)}</a>.
    </p>`;

  const html = wrapEmailLayout({
    brand,
    preheader: `Hi ${firstName} — pick a time for your free design visit with ${brand.name}.`,
    title: subject,
    bodyHtml,
  });

  const text = [
    `Hi ${firstName},`,
    "",
    `Thanks for contacting ${brand.name}. We received your free design visit request.`,
    "",
    "Your Request Summary:",
    `- Project: ${projectLabel}`,
    `- Budget: ${lead.budget}`,
    `- Timeline: ${timelineLabel}`,
    `- City: ${cityDisplay}`,
    "",
    `Pick a time for your visit: ${bookingHref}`,
    "",
    `${brand.name} | ${brand.phone}`,
  ].join("\n");

  return { subject, html, text };
}

export function renderOwnerNotificationEmail(
  brand: TenantEmailBrand,
  lead: LeadEmailContext,
): EmailRenderResult {
  const shortProject = SHORT_PROJECT_LABELS[lead.projectType] || formatLabel(PROJECT_TYPE_LABELS, lead.projectType);
  const projectLabel = formatLabel(PROJECT_TYPE_LABELS, lead.projectType);
  const propertyLabel = formatLabel(PROPERTY_TYPE_LABELS, lead.propertyType);
  const timelineLabel = formatLabel(TIMELINE_LABELS, lead.projectTimeline);
  const locationShort = formatLeadLocationShort(lead);
  const cityDisplay = formatLeadCityDisplay(lead);
  const telHref = toTelHref(lead.phone);
  const mailtoHref = `mailto:${encodeURIComponent(lead.email)}`;
  const whatsappPreference = lead.whatsappOptIn
    ? "Yes (WhatsApp preferred)"
    : "No (Email now; SMS after carrier approval)";

  const subject = `New lead: ${shortProject}, ${lead.budget}, ${locationShort}, Start: ${timelineLabel}`;

  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;">
      A new remodeling lead just came in for <strong>${escapeHtml(brand.name)}</strong>. Contact them within 5 minutes for the highest booking rate.
    </p>
    <p style="margin:0 0 20px 0;">
      <a href="${escapeHtml(telHref)}" style="display:inline-block;padding:11px 20px;background-color:${escapeHtml(brand.primaryColor)};color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;border-radius:6px;margin-right:10px;">
        Call ${escapeHtml(lead.phone)}
      </a>
      <a href="${escapeHtml(mailtoHref)}" style="display:inline-block;padding:11px 20px;background-color:#FFFFFF;color:#1F2937;border:1px solid #D1D5DB;text-decoration:none;font-weight:600;font-size:14px;border-radius:6px;">
        Email Homeowner
      </a>
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:16px 0;border:1px solid #E5E7EB;border-radius:6px;">
      <tr><td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:14px;"><strong>Homeowner:</strong> ${escapeHtml(lead.fullName)}</td></tr>
      <tr><td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:14px;"><strong>Phone:</strong> <a href="${escapeHtml(telHref)}" style="color:${escapeHtml(brand.primaryColor)};font-weight:600;">${escapeHtml(lead.phone)}</a></td></tr>
      <tr><td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:14px;"><strong>Email:</strong> <a href="${escapeHtml(mailtoHref)}" style="color:${escapeHtml(brand.primaryColor)};font-weight:600;">${escapeHtml(lead.email)}</a></td></tr>
      <tr><td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:14px;"><strong>Location:</strong> ${escapeHtml(cityDisplay)}</td></tr>
      <tr><td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:14px;"><strong>Project Type:</strong> ${escapeHtml(projectLabel)}</td></tr>
      <tr><td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:14px;"><strong>Property Type:</strong> ${escapeHtml(propertyLabel)}</td></tr>
      <tr><td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:14px;"><strong>Estimated Budget:</strong> ${escapeHtml(lead.budget)}</td></tr>
      <tr><td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:14px;"><strong>Start Timeline:</strong> ${escapeHtml(timelineLabel)}</td></tr>
      <tr><td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:14px;"><strong>WhatsApp Choice:</strong> ${escapeHtml(whatsappPreference)}</td></tr>
      <tr><td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:14px;"><strong>Contact Consent:</strong> ${lead.emailConsent === false ? "No" : "Yes"}</td></tr>
      <tr><td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:14px;"><strong>Submitted (UTC):</strong> ${escapeHtml(lead.createdAt.toISOString())}</td></tr>
      <tr><td style="padding:12px 16px;font-size:14px;line-height:1.5;"><strong>Additional Details:</strong><br />${escapeHtml(lead.projectDescription)}</td></tr>
    </table>
    <p style="margin:24px 0 0 0;">
      <a href="${escapeHtml(lead.adminLeadUrl)}" style="display:inline-block;padding:12px 24px;background-color:#1F2937;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;border-radius:6px;">
        Open Lead &amp; Mark as Contacted
      </a>
    </p>`;

  const html = wrapEmailLayout({
    brand,
    preheader: `${lead.fullName} — ${shortProject}, ${lead.budget}, ${locationShort}, Start: ${timelineLabel}`,
    title: subject,
    bodyHtml,
  });

  const text = [
    subject,
    "",
    `Homeowner: ${lead.fullName}`,
    `Phone: ${lead.phone} (${telHref})`,
    `Email: ${lead.email} (${mailtoHref})`,
    `Location: ${cityDisplay}`,
    `Project Type: ${projectLabel}`,
    `Property Type: ${propertyLabel}`,
    `Estimated Budget: ${lead.budget}`,
    `Start Timeline: ${timelineLabel}`,
    `WhatsApp Choice: ${whatsappPreference}`,
    `Contact Consent: ${lead.emailConsent === false ? "No" : "Yes"}`,
    `Submitted (UTC): ${lead.createdAt.toISOString()}`,
    `Additional Details: ${lead.projectDescription}`,
    "",
    `Open Lead & Mark as Contacted: ${lead.adminLeadUrl}`,
  ].join("\n");

  return { subject, html, text };
}

export function renderOwnerUncontactedReminderEmail(
  brand: TenantEmailBrand,
  lead: LeadEmailContext,
): EmailRenderResult {
  const projectLabel = formatLabel(PROJECT_TYPE_LABELS, lead.projectType);
  const timelineLabel = formatLabel(TIMELINE_LABELS, lead.projectTimeline);
  const locationShort = formatLeadLocationShort(lead);
  const telHref = toTelHref(lead.phone);
  const mailtoHref = `mailto:${encodeURIComponent(lead.email)}`;
  const subject = `Reminder: ${lead.fullName} has not been contacted yet.`;

  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;">
      <strong>${escapeHtml(lead.fullName)}</strong> submitted a remodeling request over 10 minutes ago and has not been marked as contacted yet.
    </p>
    <p style="margin:0 0 20px 0;">
      <a href="${escapeHtml(telHref)}" style="display:inline-block;padding:11px 20px;background-color:#B45309;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;border-radius:6px;margin-right:10px;">
        Call ${escapeHtml(lead.phone)} Now
      </a>
      <a href="${escapeHtml(mailtoHref)}" style="display:inline-block;padding:11px 20px;background-color:#FFFFFF;color:#1F2937;border:1px solid #D1D5DB;text-decoration:none;font-weight:600;font-size:14px;border-radius:6px;">
        Email ${escapeHtml(lead.email)}
      </a>
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:16px 0;border:1px solid #FDE68A;background-color:#FFFBEB;border-radius:6px;">
      <tr><td style="padding:10px 16px;border-bottom:1px solid #FDE68A;font-size:14px;"><strong>Homeowner:</strong> ${escapeHtml(lead.fullName)}</td></tr>
      <tr><td style="padding:10px 16px;border-bottom:1px solid #FDE68A;font-size:14px;"><strong>Project:</strong> ${escapeHtml(projectLabel)} (${escapeHtml(lead.budget)})</td></tr>
      <tr><td style="padding:10px 16px;border-bottom:1px solid #FDE68A;font-size:14px;"><strong>Location:</strong> ${escapeHtml(locationShort)}</td></tr>
      <tr><td style="padding:10px 16px;border-bottom:1px solid #FDE68A;font-size:14px;"><strong>Start Timeline:</strong> ${escapeHtml(timelineLabel)}</td></tr>
      <tr><td style="padding:10px 16px;font-size:14px;"><strong>WhatsApp Preferred:</strong> ${lead.whatsappOptIn ? "Yes" : "No"}</td></tr>
    </table>
    <p style="margin:24px 0 0 0;">
      <a href="${escapeHtml(lead.adminLeadUrl)}" style="display:inline-block;padding:12px 24px;background-color:#1F2937;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;border-radius:6px;">
        Open Lead &amp; Mark as Contacted
      </a>
    </p>`;

  const html = wrapEmailLayout({
    brand,
    preheader: `${lead.fullName} is still waiting — tap to call ${lead.phone} and mark as contacted.`,
    title: subject,
    bodyHtml,
  });

  const text = [
    subject,
    "",
    `${lead.fullName} submitted a ${projectLabel} request (${lead.budget}, ${locationShort}, Start: ${timelineLabel}) over 10 minutes ago and has not been marked as contacted yet.`,
    "",
    `Call now: ${lead.phone} (${telHref})`,
    `Email: ${lead.email} (${mailtoHref})`,
    `WhatsApp Preferred: ${lead.whatsappOptIn ? "Yes" : "No"}`,
    "",
    `Open Lead & Mark as Contacted: ${lead.adminLeadUrl}`,
  ].join("\n");

  return { subject, html, text };
}

export function renderFollowUpDay1Email(
  brand: TenantEmailBrand,
  lead: LeadEmailContext,
): EmailRenderResult {
  const firstName = extractFirstName(lead.fullName);
  const projectLabel = formatLabel(PROJECT_TYPE_LABELS, lead.projectType);
  const bookingHref = buildBookingUrl(brand.bookingUrl, lead);
  const subject = "Following Up on Your Remodeling Project";

  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;">
      Just checking in after your ${escapeHtml(projectLabel.toLowerCase())} quote request yesterday. We would be glad to walk through your scope, answer early planning questions, and share how our design-build process works.
    </p>
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;">
      You can pick a convenient time for a brief consultation directly on our calendar below:
    </p>
    <p style="margin:24px 0;">
      <a href="${escapeHtml(bookingHref)}" style="display:inline-block;padding:12px 24px;background-color:${escapeHtml(brand.primaryColor)};color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;border-radius:6px;">
        Schedule Your Consultation
      </a>
    </p>
    <p style="margin:0;font-size:14px;line-height:1.6;color:#4B5563;">
      Best regards,<br />The ${escapeHtml(brand.name)} Team
    </p>`;

  return {
    subject,
    html: wrapEmailLayout({
      brand,
      preheader: `Quick follow-up on your ${projectLabel.toLowerCase()} inquiry.`,
      title: subject,
      bodyHtml,
      unsubscribeUrl: lead.unsubscribeUrl,
    }),
    text: `Hi ${firstName},\n\nChecking in on your ${projectLabel} quote request with ${brand.name}. Book a consultation here: ${bookingHref}\n\nUnsubscribe: ${lead.unsubscribeUrl}`,
  };
}

export function renderFollowUpDay3Email(
  brand: TenantEmailBrand,
  lead: LeadEmailContext,
): EmailRenderResult {
  const firstName = extractFirstName(lead.fullName);
  const projectLabel = formatLabel(PROJECT_TYPE_LABELS, lead.projectType);
  const bookingHref = buildBookingUrl(brand.bookingUrl, lead);
  const subject = "Let's Plan Your Kitchen or Bathroom Renovation";

  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;">
      A successful ${escapeHtml(projectLabel.toLowerCase())} starts with clear scope planning before demolition ever begins. During our initial consultation, we help homeowners:
    </p>
    <ul style="margin:0 0 18px 0;padding-left:20px;font-size:14px;line-height:1.7;color:#374151;">
      <li>Align layout ideas with realistic material allowances and construction budgets.</li>
      <li>Review cabinetry, tile, and plumbing lead times early to avoid schedule surprises.</li>
      <li>Outline clear project milestones from permitting through final walkthrough.</li>
    </ul>
    <p style="margin:24px 0;">
      <a href="${escapeHtml(bookingHref)}" style="display:inline-block;padding:12px 24px;background-color:${escapeHtml(brand.primaryColor)};color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;border-radius:6px;">
        Book Your Planning Call
      </a>
    </p>
    <p style="margin:0;font-size:14px;line-height:1.6;color:#4B5563;">
      Warm regards,<br />The ${escapeHtml(brand.name)} Team
    </p>`;

  return {
    subject,
    html: wrapEmailLayout({
      brand,
      preheader: "Clear scope, realistic allowances, and organized renovation timelines.",
      title: subject,
      bodyHtml,
      unsubscribeUrl: lead.unsubscribeUrl,
    }),
    text: `Hi ${firstName},\n\nThoughtful planning makes every ${projectLabel.toLowerCase()} smoother. Schedule your planning consultation here: ${bookingHref}\n\nUnsubscribe: ${lead.unsubscribeUrl}`,
  };
}

export function renderFollowUpDay7Email(
  brand: TenantEmailBrand,
  lead: LeadEmailContext,
): EmailRenderResult {
  const firstName = extractFirstName(lead.fullName);
  const projectLabel = formatLabel(PROJECT_TYPE_LABELS, lead.projectType);
  const bookingHref = buildBookingUrl(brand.bookingUrl, lead);
  const subject = "Still Considering Your Remodeling Project?";

  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;">
      We know renovation planning moves at its own pace. This will be our final automated reminder regarding your ${escapeHtml(projectLabel.toLowerCase())} inquiry so we don't crowd your inbox.
    </p>
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;">
      Whenever you are ready to compare options or walk through a detailed estimate, you can book a time below or reply to this email anytime.
    </p>
    <p style="margin:24px 0;">
      <a href="${escapeHtml(bookingHref)}" style="display:inline-block;padding:12px 24px;background-color:${escapeHtml(brand.primaryColor)};color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;border-radius:6px;">
        Book When You're Ready
      </a>
    </p>
    <p style="margin:0;font-size:14px;line-height:1.6;color:#4B5563;">
      All the best with your home,<br />The ${escapeHtml(brand.name)} Team
    </p>`;

  return {
    subject,
    html: wrapEmailLayout({
      brand,
      preheader: "Final polite check-in from our remodeling team.",
      title: subject,
      bodyHtml,
      unsubscribeUrl: lead.unsubscribeUrl,
    }),
    text: `Hi ${firstName},\n\nJust a polite final reminder regarding your ${projectLabel} inquiry. Whenever you are ready, book here: ${bookingHref}\n\nUnsubscribe: ${lead.unsubscribeUrl}`,
  };
}

export function renderFollowUpEmailByDay(
  sequenceDay: number,
  brand: TenantEmailBrand,
  lead: LeadEmailContext,
): EmailRenderResult {
  if (sequenceDay === 1) return renderFollowUpDay1Email(brand, lead);
  if (sequenceDay === 3) return renderFollowUpDay3Email(brand, lead);
  return renderFollowUpDay7Email(brand, lead);
}

function formatVisitDateTime(date: Date, timezone = "America/Chicago"): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      weekday: "long",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    }).format(date);
  } catch {
    return date.toUTCString();
  }
}

export function renderVisitConfirmationEmail(
  brand: TenantEmailBrand,
  lead: LeadEmailContext,
  visitScheduledAt: Date,
  timezone = "America/Chicago",
): EmailRenderResult {
  const firstName = extractFirstName(lead.fullName);
  const projectLabel = formatLabel(PROJECT_TYPE_LABELS, lead.projectType);
  const whenText = formatVisitDateTime(visitScheduledAt, timezone);
  const subject = `Your Free In-Home Design Visit is Confirmed — ${brand.name}`;

  const bodyHtml = `
    <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;">
      Your <strong>free in-home design visit</strong> with ${escapeHtml(brand.name)} is confirmed. We&apos;re looking forward to walking through your ${escapeHtml(projectLabel.toLowerCase())} project with you.
    </p>
    <div style="background:#F8FAF9;border:1px solid #DCE5E1;border-radius:6px;padding:16px;margin:0 0 18px 0;">
      <p style="margin:0 0 6px 0;font-size:14px;"><strong>Scheduled Time:</strong> ${escapeHtml(whenText)}</p>
      <p style="margin:0 0 6px 0;font-size:14px;"><strong>Project:</strong> ${escapeHtml(projectLabel)}</p>
      <p style="margin:0;font-size:14px;"><strong>ZIP Code:</strong> ${escapeHtml(lead.zipCode)}</p>
    </div>
    <p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;color:#374151;">
      We&apos;ll send you a quick reminder <strong>24 hours</strong> and <strong>2 hours</strong> before we arrive. Need to adjust your time? Just reply to this email or call us at <strong>${escapeHtml(brand.phone)}</strong>.
    </p>
    <p style="margin:0;font-size:14px;line-height:1.6;color:#4B5563;">
      See you soon,<br />The ${escapeHtml(brand.name)} Team
    </p>`;

  return {
    subject,
    html: wrapEmailLayout({
      brand,
      preheader: `Confirmed: your free in-home design visit on ${whenText}.`,
      title: "Your Free In-Home Design Visit is Confirmed",
      bodyHtml,
    }),
    text: `Hi ${firstName},\n\nYour free in-home design visit with ${brand.name} is confirmed for ${whenText}.\nProject: ${projectLabel} (ZIP ${lead.zipCode})\n\nWe'll send reminders 24 hours and 2 hours before the visit. Need to reschedule? Call ${brand.phone}.\n\n— ${brand.name}`,
  };
}

export function renderVisitReminder24hEmail(
  brand: TenantEmailBrand,
  lead: LeadEmailContext,
  visitScheduledAt: Date,
  timezone = "America/Chicago",
): EmailRenderResult {
  const firstName = extractFirstName(lead.fullName);
  const projectLabel = formatLabel(PROJECT_TYPE_LABELS, lead.projectType);
  const whenText = formatVisitDateTime(visitScheduledAt, timezone);
  const subject = `Reminder: Your Free In-Home Design Visit Tomorrow — ${brand.name}`;

  const bodyHtml = `
    <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;">
      Just a friendly reminder that your <strong>free in-home design visit</strong> for your ${escapeHtml(projectLabel.toLowerCase())} project is coming up in about 24 hours:
    </p>
    <div style="background:#F8FAF9;border:1px solid #DCE5E1;border-radius:6px;padding:16px;margin:0 0 18px 0;">
      <p style="margin:0;font-size:14px;"><strong>Appointment:</strong> ${escapeHtml(whenText)}</p>
    </div>
    <p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;color:#374151;">
      Feel free to jot down any inspiration photos or must-have items beforehand. If anything comes up, call us at <strong>${escapeHtml(brand.phone)}</strong>.
    </p>
    <p style="margin:0;font-size:14px;line-height:1.6;color:#4B5563;">
      See you tomorrow,<br />The ${escapeHtml(brand.name)} Team
    </p>`;

  return {
    subject,
    html: wrapEmailLayout({
      brand,
      preheader: `Reminder: Your free in-home design visit is scheduled for ${whenText}.`,
      title: "24-Hour Design Visit Reminder",
      bodyHtml,
    }),
    text: `Hi ${firstName},\n\nFriendly reminder: your free in-home design visit with ${brand.name} is tomorrow (${whenText}). Need to adjust? Call ${brand.phone}.\n\n— ${brand.name}`,
  };
}

export function renderVisitReminder2hEmail(
  brand: TenantEmailBrand,
  lead: LeadEmailContext,
  visitScheduledAt: Date,
  timezone = "America/Chicago",
): EmailRenderResult {
  const firstName = extractFirstName(lead.fullName);
  const whenText = formatVisitDateTime(visitScheduledAt, timezone);
  const subject = `See You in 2 Hours: Free In-Home Design Visit — ${brand.name}`;

  const bodyHtml = `
    <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;">
      We&apos;re looking forward to seeing you in about <strong>2 hours</strong> for your free in-home design visit (${escapeHtml(whenText)}).
    </p>
    <p style="margin:0 0 14px 0;font-size:14px;line-height:1.6;color:#374151;">
      If you need to reach our project designer before arrival, call or text <strong>${escapeHtml(brand.phone)}</strong>.
    </p>
    <p style="margin:0;font-size:14px;line-height:1.6;color:#4B5563;">
      See you shortly,<br />The ${escapeHtml(brand.name)} Team
    </p>`;

  return {
    subject,
    html: wrapEmailLayout({
      brand,
      preheader: `See you in ~2 hours for your free in-home design visit.`,
      title: "2-Hour Design Visit Reminder",
      bodyHtml,
    }),
    text: `Hi ${firstName},\n\nWe're looking forward to seeing you in about 2 hours for your free in-home design visit (${whenText}). Questions? Call ${brand.phone}.\n\n— ${brand.name}`,
  };
}
