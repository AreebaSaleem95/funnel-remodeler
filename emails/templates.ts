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
  projectType: string;
  propertyType: string;
  budget: string;
  projectTimeline: string;
  projectDescription: string;
  createdAt: Date;
  unsubscribeUrl: string;
  adminLeadUrl: string;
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
  try {
    const url = new URL(baseUrl);
    url.searchParams.set("name", lead.fullName);
    url.searchParams.set("email", lead.email);
    url.searchParams.set("leadId", lead.id);
    return url.toString();
  } catch {
    return baseUrl;
  }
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
  const propertyLabel = formatLabel(PROPERTY_TYPE_LABELS, lead.propertyType);
  const timelineLabel = formatLabel(TIMELINE_LABELS, lead.projectTimeline);
  const bookingHref = buildBookingUrl(brand.bookingUrl, lead);
  const subject = "We Received Your Remodeling Project Request!";

  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;">Hi ${escapeHtml(firstName)},</p>
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;">
      Thank you for reaching out to <strong>${escapeHtml(brand.name)}</strong> regarding your <strong>${escapeHtml(projectLabel)}</strong> project. Our project coordinator has received your inquiry and is reviewing your details.
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0;background-color:#F9FAFB;border:1px solid #E5E7EB;border-radius:6px;">
      <tr>
        <td style="padding:16px 20px;font-size:14px;line-height:1.6;color:#374151;">
          <strong>Project Summary</strong><br />
          Project Type: ${escapeHtml(projectLabel)}<br />
          Property Type: ${escapeHtml(propertyLabel)}<br />
          Estimated Budget: ${escapeHtml(lead.budget)}<br />
          Target Timeline: ${escapeHtml(timelineLabel)}<br />
          ZIP Code: ${escapeHtml(lead.zipCode)}
        </td>
      </tr>
    </table>
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;">
      <strong>What happens next:</strong> Schedule a 20-minute design consultation at a time that works best for you so we can review layout goals, material options, and realistic scheduling.
    </p>
    <p style="margin:24px 0;">
      <a href="${escapeHtml(bookingHref)}" style="display:inline-block;padding:12px 24px;background-color:${escapeHtml(brand.primaryColor)};color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;border-radius:6px;">
        Book Your Free Consultation
      </a>
    </p>
    <p style="margin:0;font-size:14px;line-height:1.6;color:#4B5563;">
      Have a quick question before we meet? Reply directly to this email or call us at ${escapeHtml(brand.phone)}.
    </p>`;

  const html = wrapEmailLayout({
    brand,
    preheader: `Thanks ${firstName} — book your ${projectLabel} consultation with ${brand.name}.`,
    title: subject,
    bodyHtml,
  });

  const text = [
    `Hi ${firstName},`,
    "",
    `Thank you for reaching out to ${brand.name} about your ${projectLabel} project.`,
    "",
    "Project Summary:",
    `- Project Type: ${projectLabel}`,
    `- Property Type: ${propertyLabel}`,
    `- Estimated Budget: ${lead.budget}`,
    `- Target Timeline: ${timelineLabel}`,
    `- ZIP Code: ${lead.zipCode}`,
    "",
    `Book your free design consultation here: ${bookingHref}`,
    "",
    `${brand.name} | ${brand.phone}`,
  ].join("\n");

  return { subject, html, text };
}

export function renderOwnerNotificationEmail(
  brand: TenantEmailBrand,
  lead: LeadEmailContext,
): EmailRenderResult {
  const projectLabel = formatLabel(PROJECT_TYPE_LABELS, lead.projectType);
  const propertyLabel = formatLabel(PROPERTY_TYPE_LABELS, lead.propertyType);
  const timelineLabel = formatLabel(TIMELINE_LABELS, lead.projectTimeline);
  const subject = `New Remodeling Quote Request - ${lead.fullName}`;

  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;">
      A new homeowner quote request has been submitted on <strong>${escapeHtml(brand.name)}</strong>.
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:16px 0;border:1px solid #E5E7EB;border-radius:6px;">
      <tr><td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:14px;"><strong>Homeowner:</strong> ${escapeHtml(lead.fullName)}</td></tr>
      <tr><td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:14px;"><strong>Email:</strong> ${escapeHtml(lead.email)}</td></tr>
      <tr><td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:14px;"><strong>Phone:</strong> ${escapeHtml(lead.phone)}</td></tr>
      <tr><td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:14px;"><strong>ZIP Code:</strong> ${escapeHtml(lead.zipCode)}</td></tr>
      <tr><td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:14px;"><strong>Project Type:</strong> ${escapeHtml(projectLabel)}</td></tr>
      <tr><td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:14px;"><strong>Property Type:</strong> ${escapeHtml(propertyLabel)}</td></tr>
      <tr><td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:14px;"><strong>Estimated Budget:</strong> ${escapeHtml(lead.budget)}</td></tr>
      <tr><td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:14px;"><strong>Target Timeline:</strong> ${escapeHtml(timelineLabel)}</td></tr>
      <tr><td style="padding:10px 16px;border-bottom:1px solid #E5E7EB;font-size:14px;"><strong>Submitted (UTC):</strong> ${escapeHtml(lead.createdAt.toISOString())}</td></tr>
      <tr><td style="padding:12px 16px;font-size:14px;line-height:1.5;"><strong>Project Description:</strong><br />${escapeHtml(lead.projectDescription)}</td></tr>
    </table>
    <p style="margin:24px 0 0 0;">
      <a href="${escapeHtml(lead.adminLeadUrl)}" style="display:inline-block;padding:12px 24px;background-color:#1F2937;color:#FFFFFF;text-decoration:none;font-weight:600;font-size:14px;border-radius:6px;">
        Open Lead in Admin Dashboard
      </a>
    </p>`;

  const html = wrapEmailLayout({
    brand,
    preheader: `${lead.fullName} requested a ${projectLabel} quote (${lead.budget}) in ${lead.zipCode}.`,
    title: subject,
    bodyHtml,
  });

  const text = [
    subject,
    "",
    `Homeowner: ${lead.fullName}`,
    `Email: ${lead.email}`,
    `Phone: ${lead.phone}`,
    `ZIP Code: ${lead.zipCode}`,
    `Project Type: ${projectLabel}`,
    `Property Type: ${propertyLabel}`,
    `Estimated Budget: ${lead.budget}`,
    `Target Timeline: ${timelineLabel}`,
    `Submitted (UTC): ${lead.createdAt.toISOString()}`,
    `Project Description: ${lead.projectDescription}`,
    "",
    `View in Admin Dashboard: ${lead.adminLeadUrl}`,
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
