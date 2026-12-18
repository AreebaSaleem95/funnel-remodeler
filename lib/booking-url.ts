export const DEFAULT_CAL_BOOKING_URL = "https://cal.com/areeba-saleem-wmw8nywe";

const LEGACY_PLACEHOLDER_BOOKING_URLS = new Set([
  "https://cal.com/oakline-kitchen-bath/design-consultation",
]);

/**
 * Resolves the effective Cal.com consultation URL for a tenant.
 * Replaces legacy placeholder demo URLs with the configured Cal.com booking URL
 * while preserving any custom HTTPS URL configured for a real client tenant.
 */
export function resolveConsultationBookingUrl(tenantBookingUrl?: string | null): string {
  const envUrl = (process.env.BOOKING_URL || "").trim();
  const candidate = (tenantBookingUrl || "").trim();

  const chosen =
    candidate && !LEGACY_PLACEHOLDER_BOOKING_URLS.has(candidate)
      ? candidate
      : envUrl && !LEGACY_PLACEHOLDER_BOOKING_URLS.has(envUrl)
        ? envUrl
        : DEFAULT_CAL_BOOKING_URL;

  try {
    const parsed = new URL(chosen);
    if (parsed.protocol === "https:") {
      return parsed.toString().replace(/\/$/, "");
    }
  } catch {
    // Fall back to safe default URL
  }
  return DEFAULT_CAL_BOOKING_URL;
}

/**
 * Builds a safe Cal.com booking link with optional name/email prefill parameters.
 * Never appends phone numbers, internal IDs, addresses, or other sensitive lead data.
 */
export function buildCalBookingUrl(
  baseUrl: string,
  prefill?: { name?: string | null; email?: string | null },
): string {
  const safeBase = resolveConsultationBookingUrl(baseUrl);
  try {
    const url = new URL(safeBase);
    const cleanName = (prefill?.name || "").trim().slice(0, 80);
    const cleanEmail = (prefill?.email || "").trim().toLowerCase().slice(0, 160);

    if (cleanName) {
      url.searchParams.set("name", cleanName);
    }
    if (cleanEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      url.searchParams.set("email", cleanEmail);
    }
    return url.toString();
  } catch {
    return DEFAULT_CAL_BOOKING_URL;
  }
}
