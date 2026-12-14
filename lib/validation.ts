import { z } from "zod";

export const PROJECT_TYPES = ["kitchen", "bathroom", "both"] as const;
export const PROPERTY_TYPES = ["single_family", "condo", "townhouse", "other"] as const;
export const BUDGET_RANGES = [
  "$5,000–$15,000",
  "$15,000–$30,000",
  "$30,000–$50,000",
  "$50,000+",
] as const;
export const PROJECT_TIMELINES = [
  "immediately",
  "1_3_months",
  "3_6_months",
  "flexible",
] as const;
export const BOOKING_STATUSES = ["not_booked", "booked", "cancelled"] as const;

export const PROJECT_TYPE_LABELS: Record<(typeof PROJECT_TYPES)[number], string> = {
  kitchen: "Kitchen Remodeling",
  bathroom: "Bathroom Remodeling",
  both: "Kitchen & Bathroom Remodeling",
};

export const PROPERTY_TYPE_LABELS: Record<(typeof PROPERTY_TYPES)[number], string> = {
  single_family: "Single-Family Home",
  condo: "Condo",
  townhouse: "Townhouse",
  other: "Other",
};

export const TIMELINE_LABELS: Record<(typeof PROJECT_TIMELINES)[number], string> = {
  immediately: "Immediately",
  "1_3_months": "Within 1–3 Months",
  "3_6_months": "Within 3–6 Months",
  flexible: "Flexible",
};

export function normalizeUsPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 11 && digits.startsWith("1")) {
    const local = digits.slice(1);
    return `(${local.slice(0, 3)}) ${local.slice(3, 6)}-${local.slice(6)}`;
  }
  return null;
}

export function isValidUsPhone(raw: string): boolean {
  return normalizeUsPhone(raw) !== null;
}

export function extractFirstName(fullName: string): string {
  const trimmed = fullName.trim();
  if (!trimmed) return "there";
  return trimmed.split(/\s+/)[0] || "there";
}

export const quoteRequestSchema = z.object({
  tenantSlug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/)
    .optional(),
  fullName: z
    .string()
    .trim()
    .min(2, "Please enter your full name.")
    .max(120, "Name is too long."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address.")
    .max(200),
  phone: z
    .string()
    .trim()
    .refine(isValidUsPhone, "Please enter a valid 10-digit US phone number."),
  zipCode: z
    .string()
    .trim()
    .regex(/^\d{5}(-\d{4})?$/, "Please enter a valid 5-digit US ZIP code."),
  projectType: z.enum(PROJECT_TYPES, {
    errorMap: () => ({ message: "Please select a project type." }),
  }),
  propertyType: z.enum(PROPERTY_TYPES, {
    errorMap: () => ({ message: "Please select a property type." }),
  }),
  budget: z.enum(BUDGET_RANGES, {
    errorMap: () => ({ message: "Please select an estimated budget range." }),
  }),
  projectTimeline: z.enum(PROJECT_TIMELINES, {
    errorMap: () => ({ message: "Please select a target project timeline." }),
  }),
  projectDescription: z
    .string()
    .trim()
    .min(10, "Please share a few details about your remodeling project (at least 10 characters).")
    .max(3000, "Description must be 3,000 characters or fewer."),
  emailConsent: z.boolean().optional().default(true),
  // Honeypot anti-spam field — must remain empty
  companyWebsite: z.string().max(0, "Spam submission rejected.").optional().default(""),
  // Optional attribution
  landingPageUrl: z.string().trim().max(500).optional(),
  utmSource: z.string().trim().max(120).optional(),
  utmMedium: z.string().trim().max(120).optional(),
  utmCampaign: z.string().trim().max(120).optional(),
  referrer: z.string().trim().max(500).optional(),
});

export type QuoteRequestInput = z.infer<typeof quoteRequestSchema>;

export const bookingUpdateSchema = z.object({
  leadId: z.string().trim().min(5),
  bookingStatus: z.enum(BOOKING_STATUSES),
  externalBookingId: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const bookingWebhookSchema = z.object({
  triggerEvent: z.enum(["BOOKING_CREATED", "BOOKING_RESCHEDULED", "BOOKING_CANCELLED"]),
  payload: z.object({
    uid: z.string().trim().min(2).max(160),
    tenantSlug: z.string().trim().optional(),
    leadId: z.string().trim().optional(),
    attendees: z
      .array(
        z.object({
          email: z.string().email(),
          name: z.string().optional(),
        }),
      )
      .optional(),
    startTime: z.string().optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
  }),
});

export const adminLoginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Valid email required."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});
