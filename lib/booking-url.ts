export const DEFAULT_BOOKING_PATH = "/book";
export const DEFAULT_CAL_BOOKING_URL = DEFAULT_BOOKING_PATH;

const BROKEN_OR_LEGACY_BOOKING_URLS = new Set([
  "https://cal.com/oakline-kitchen-bath/design-consultation",
  "https://cal.com/areeba-saleem-wmw8nywe",
]);

function getPublicAppOrigin(): string {
  const raw = (
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "") ||
    "https://funnel-remodeler.vercel.app"
  ).trim();
  return raw.replace(/\/+$/, "");
}

export function isExternalBookingUrl(url: string): boolean {
  return /^https?:\/\//i.test(url.trim());
}

/**
 * Resolves the effective consultation booking URL for a tenant.
 * Uses the built-in interactive calendar at `/book` whenever a tenant still has a legacy
 * or unreachable placeholder URL, while preserving any custom working HTTPS booking URL
 * configured for a real client tenant.
 */
export function resolveConsultationBookingUrl(
  tenantBookingUrl?: string | null,
  options?: { absolute?: boolean },
): string {
  const envUrl = (process.env.BOOKING_URL || "").trim().replace(/\/+$/, "");
  const candidate = (tenantBookingUrl || "").trim().replace(/\/+$/, "");

  const isUsableCustomUrl = (value: string): boolean => {
    if (!value || BROKEN_OR_LEGACY_BOOKING_URLS.has(value)) return false;
    if (value.startsWith("/")) return true;
    try {
      const parsed = new URL(value);
      return parsed.protocol === "https:";
    } catch {
      return false;
    }
  };

  const chosen = isUsableCustomUrl(candidate)
    ? candidate
    : isUsableCustomUrl(envUrl)
      ? envUrl
      : DEFAULT_BOOKING_PATH;

  if (chosen.startsWith("/")) {
    return options?.absolute ? `${getPublicAppOrigin()}${chosen}` : chosen;
  }

  return chosen;
}

/**
 * Builds a safe booking link with optional name, email, and leadId prefill parameters.
 * Supports both the built-in `/book` calendar and external HTTPS booking providers.
 */
export function buildCalBookingUrl(
  baseUrl: string,
  prefill?: { name?: string | null; email?: string | null; leadId?: string | null },
  options?: { absolute?: boolean },
): string {
  const safeBase = resolveConsultationBookingUrl(baseUrl, options);
  const isRelative = safeBase.startsWith("/");

  try {
    const url = isRelative
      ? new URL(safeBase, "https://oakline.local")
      : new URL(safeBase);

    const cleanName = (prefill?.name || "").trim().slice(0, 80);
    const cleanEmail = (prefill?.email || "").trim().toLowerCase().slice(0, 160);
    const cleanLeadId = (prefill?.leadId || "").trim().slice(0, 64);

    if (cleanName) {
      url.searchParams.set("name", cleanName);
    }
    if (cleanEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      url.searchParams.set("email", cleanEmail);
    }
    if (isRelative && cleanLeadId && /^[a-zA-Z0-9_-]+$/.test(cleanLeadId)) {
      url.searchParams.set("leadId", cleanLeadId);
    }

    return isRelative ? `${url.pathname}${url.search}` : url.toString();
  } catch {
    return options?.absolute ? `${getPublicAppOrigin()}${DEFAULT_BOOKING_PATH}` : DEFAULT_BOOKING_PATH;
  }
}
