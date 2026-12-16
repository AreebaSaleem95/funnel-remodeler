"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  BUDGET_RANGES,
  PROJECT_TIMELINES,
  PROJECT_TYPE_LABELS,
  PROJECT_TYPES,
  PROPERTY_TYPE_LABELS,
  PROPERTY_TYPES,
  TIMELINE_LABELS,
} from "@/lib/validation";

interface QuoteRequestFormProps {
  tenantSlug: string;
  primaryColor?: string;
  isDemo?: boolean;
}

const DEMO_SAMPLE_PROFILES = [
  {
    fullName: "Olivia Reynolds",
    phone: "(512) 555-0192",
    zipCode: "78704",
    projectType: "kitchen" as const,
    propertyType: "single_family" as const,
    budget: "$30,000–$50,000" as const,
    projectTimeline: "1_3_months" as const,
    projectDescription:
      "[DEMO] Full kitchen renovation with white oak island cabinetry, quartz counters, and under-cabinet lighting.",
  },
  {
    fullName: "Nathaniel Brooks",
    phone: "(512) 555-0147",
    zipCode: "78731",
    projectType: "bathroom" as const,
    propertyType: "single_family" as const,
    budget: "$15,000–$30,000" as const,
    projectTimeline: "immediately" as const,
    projectDescription:
      "[DEMO] Primary bathroom walk-in glass shower, heated porcelain tile floor, and custom double vanity.",
  },
  {
    fullName: "Elena Morales",
    phone: "(512) 555-0168",
    zipCode: "78745",
    projectType: "both" as const,
    propertyType: "townhouse" as const,
    budget: "$50,000+" as const,
    projectTimeline: "3_6_months" as const,
    projectDescription:
      "[DEMO] Open-concept kitchen remodel plus upstairs guest bath modernization with new tile and fixtures.",
  },
];

interface FieldErrors {
  [key: string]: string[] | undefined;
}

export function QuoteRequestForm({
  tenantSlug,
  primaryColor = "#2F4F46",
  isDemo = false,
}: QuoteRequestFormProps) {
  const router = useRouter();
  const [sampleIndex, setSampleIndex] = useState(0);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [zipCode, setZipCode] = useState("");
  const [projectType, setProjectType] = useState<(typeof PROJECT_TYPES)[number]>("kitchen");
  const [propertyType, setPropertyType] = useState<(typeof PROPERTY_TYPES)[number]>("single_family");
  const [budget, setBudget] = useState<(typeof BUDGET_RANGES)[number]>("$30,000–$50,000");
  const [projectTimeline, setProjectTimeline] =
    useState<(typeof PROJECT_TIMELINES)[number]>("1_3_months");
  const [projectDescription, setProjectDescription] = useState("");
  const [emailConsent, setEmailConsent] = useState(true);
  const [companyWebsite, setCompanyWebsite] = useState(""); // Honeypot

  const [submitting, setSubmitting] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  function validateClient(): FieldErrors {
    const errors: FieldErrors = {};
    if (fullName.trim().length < 2) errors.fullName = ["Please enter your full name."];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = ["Please enter a valid email address."];
    }
    const digits = phone.replace(/\D/g, "");
    if (!(digits.length === 10 || (digits.length === 11 && digits.startsWith("1")))) {
      errors.phone = ["Please enter a valid 10-digit US phone number."];
    }
    if (!/^\d{5}(-\d{4})?$/.test(zipCode.trim())) {
      errors.zipCode = ["Please enter a valid 5-digit US ZIP code."];
    }
    if (projectDescription.trim().length < 10) {
      errors.projectDescription = [
        "Please share a few details about your project (at least 10 characters).",
      ];
    }
    return errors;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setGeneralError(null);
    const clientErrors = validateClient();
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setGeneralError("Please review the highlighted fields before submitting.");
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const searchParams = new URLSearchParams(window.location.search);
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantSlug,
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          zipCode: zipCode.trim(),
          projectType,
          propertyType,
          budget,
          projectTimeline,
          projectDescription: projectDescription.trim(),
          emailConsent,
          companyWebsite,
          landingPageUrl: window.location.href,
          utmSource: searchParams.get("utm_source") || undefined,
          utmMedium: searchParams.get("utm_medium") || undefined,
          utmCampaign: searchParams.get("utm_campaign") || undefined,
          referrer: document.referrer || undefined,
        }),
      });

      const data = (await response.json()) as {
        error?: string;
        fieldErrors?: FieldErrors;
        leadId?: string;
        bookingUrl?: string;
        fullName?: string;
      };

      if (!response.ok) {
        if (data.fieldErrors) setFieldErrors(data.fieldErrors);
        setGeneralError(data.error || "Could not submit your quote request. Please try again.");
        setSubmitting(false);
        return;
      }

      const params = new URLSearchParams();
      if (data.leadId) params.set("leadId", data.leadId);
      if (data.fullName) params.set("name", data.fullName);
      if (data.bookingUrl) params.set("bookingUrl", data.bookingUrl);
      router.push(`/thank-you?${params.toString()}`);
    } catch {
      setGeneralError("Network error while submitting your request. Please try again.");
      setSubmitting(false);
    }
  }

  function handleFillDemoSample() {
    const sample = DEMO_SAMPLE_PROFILES[sampleIndex % DEMO_SAMPLE_PROFILES.length];
    const stamp = String(Date.now()).slice(-5);
    setFullName(sample.fullName);
    setEmail(`${sample.fullName.toLowerCase().replace(/\s+/g, ".")}.demo.${stamp}@example.com`);
    setPhone(sample.phone);
    setZipCode(sample.zipCode);
    setProjectType(sample.projectType);
    setPropertyType(sample.propertyType);
    setBudget(sample.budget);
    setProjectTimeline(sample.projectTimeline);
    setProjectDescription(sample.projectDescription);
    setEmailConsent(true);
    setFieldErrors({});
    setGeneralError(null);
    setSampleIndex((i) => i + 1);
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="rounded-xl border border-[#E5E4DF] bg-white p-6 shadow-sm sm:p-8"
      aria-label="Remodeling quote request form"
    >
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-xl font-semibold tracking-tight text-[#1C2321]">
            Request Your Free Remodeling Quote
          </h3>
          <p className="mt-1.5 text-sm text-[#5C6662]">
            Tell us about your kitchen or bathroom project. You will receive an immediate confirmation email with a link to book a consultation.
          </p>
        </div>
        {isDemo && (
          <button
            type="button"
            onClick={handleFillDemoSample}
            className="shrink-0 rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-950 transition hover:bg-amber-100"
          >
            Demo: Fill Sample Homeowner
          </button>
        )}
      </div>

      {generalError && (
        <div
          role="alert"
          className="mb-5 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {generalError}
        </div>
      )}

      {/* Anti-spam honeypot field hidden from human visitors */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="companyWebsite">Company Website</label>
        <input
          id="companyWebsite"
          name="companyWebsite"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={companyWebsite}
          onChange={(e) => setCompanyWebsite(e.target.value)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="fullName" className="block text-sm font-medium text-[#1C2321]">
            Full Name <span className="text-red-600">*</span>
          </label>
          <input
            id="fullName"
            name="fullName"
            type="text"
            required
            autoComplete="name"
            placeholder="e.g. Jordan Miller"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            aria-invalid={Boolean(fieldErrors.fullName)}
            className="mt-1.5 w-full rounded-md border border-[#D4D4CE] bg-white px-3.5 py-2.5 text-sm text-[#1C2321] placeholder:text-[#9CA3AF] focus:border-[#2F4F46] focus:outline-none focus:ring-2 focus:ring-[#2F4F46]/20"
          />
          {fieldErrors.fullName?.[0] && (
            <p className="mt-1 text-xs text-red-700">{fieldErrors.fullName[0]}</p>
          )}
        </div>

        <div>
          <label htmlFor="email" className="block text-sm font-medium text-[#1C2321]">
            Email Address <span className="text-red-600">*</span>
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            placeholder="jordan@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={Boolean(fieldErrors.email)}
            className="mt-1.5 w-full rounded-md border border-[#D4D4CE] bg-white px-3.5 py-2.5 text-sm text-[#1C2321] placeholder:text-[#9CA3AF] focus:border-[#2F4F46] focus:outline-none focus:ring-2 focus:ring-[#2F4F46]/20"
          />
          {fieldErrors.email?.[0] && (
            <p className="mt-1 text-xs text-red-700">{fieldErrors.email[0]}</p>
          )}
        </div>

        <div>
          <label htmlFor="phone" className="block text-sm font-medium text-[#1C2321]">
            Phone Number (US) <span className="text-red-600">*</span>
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            required
            autoComplete="tel"
            placeholder="(512) 555-0199"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            aria-invalid={Boolean(fieldErrors.phone)}
            className="mt-1.5 w-full rounded-md border border-[#D4D4CE] bg-white px-3.5 py-2.5 text-sm text-[#1C2321] placeholder:text-[#9CA3AF] focus:border-[#2F4F46] focus:outline-none focus:ring-2 focus:ring-[#2F4F46]/20"
          />
          {fieldErrors.phone?.[0] && (
            <p className="mt-1 text-xs text-red-700">{fieldErrors.phone[0]}</p>
          )}
        </div>

        <div>
          <label htmlFor="zipCode" className="block text-sm font-medium text-[#1C2321]">
            ZIP Code <span className="text-red-600">*</span>
          </label>
          <input
            id="zipCode"
            name="zipCode"
            type="text"
            required
            inputMode="numeric"
            autoComplete="postal-code"
            placeholder="78704"
            value={zipCode}
            onChange={(e) => setZipCode(e.target.value)}
            aria-invalid={Boolean(fieldErrors.zipCode)}
            className="mt-1.5 w-full rounded-md border border-[#D4D4CE] bg-white px-3.5 py-2.5 text-sm text-[#1C2321] placeholder:text-[#9CA3AF] focus:border-[#2F4F46] focus:outline-none focus:ring-2 focus:ring-[#2F4F46]/20"
          />
          {fieldErrors.zipCode?.[0] && (
            <p className="mt-1 text-xs text-red-700">{fieldErrors.zipCode[0]}</p>
          )}
        </div>

        <div>
          <label htmlFor="projectType" className="block text-sm font-medium text-[#1C2321]">
            Project Type <span className="text-red-600">*</span>
          </label>
          <select
            id="projectType"
            name="projectType"
            value={projectType}
            onChange={(e) => setProjectType(e.target.value as (typeof PROJECT_TYPES)[number])}
            className="mt-1.5 w-full rounded-md border border-[#D4D4CE] bg-white px-3.5 py-2.5 text-sm text-[#1C2321] focus:border-[#2F4F46] focus:outline-none focus:ring-2 focus:ring-[#2F4F46]/20"
          >
            {PROJECT_TYPES.map((value) => (
              <option key={value} value={value}>
                {PROJECT_TYPE_LABELS[value]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="propertyType" className="block text-sm font-medium text-[#1C2321]">
            Property Type <span className="text-red-600">*</span>
          </label>
          <select
            id="propertyType"
            name="propertyType"
            value={propertyType}
            onChange={(e) => setPropertyType(e.target.value as (typeof PROPERTY_TYPES)[number])}
            className="mt-1.5 w-full rounded-md border border-[#D4D4CE] bg-white px-3.5 py-2.5 text-sm text-[#1C2321] focus:border-[#2F4F46] focus:outline-none focus:ring-2 focus:ring-[#2F4F46]/20"
          >
            {PROPERTY_TYPES.map((value) => (
              <option key={value} value={value}>
                {PROPERTY_TYPE_LABELS[value]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="budget" className="block text-sm font-medium text-[#1C2321]">
            Estimated Budget <span className="text-red-600">*</span>
          </label>
          <select
            id="budget"
            name="budget"
            value={budget}
            onChange={(e) => setBudget(e.target.value as (typeof BUDGET_RANGES)[number])}
            className="mt-1.5 w-full rounded-md border border-[#D4D4CE] bg-white px-3.5 py-2.5 text-sm text-[#1C2321] focus:border-[#2F4F46] focus:outline-none focus:ring-2 focus:ring-[#2F4F46]/20"
          >
            {BUDGET_RANGES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="projectTimeline" className="block text-sm font-medium text-[#1C2321]">
            Project Timeline <span className="text-red-600">*</span>
          </label>
          <select
            id="projectTimeline"
            name="projectTimeline"
            value={projectTimeline}
            onChange={(e) =>
              setProjectTimeline(e.target.value as (typeof PROJECT_TIMELINES)[number])
            }
            className="mt-1.5 w-full rounded-md border border-[#D4D4CE] bg-white px-3.5 py-2.5 text-sm text-[#1C2321] focus:border-[#2F4F46] focus:outline-none focus:ring-2 focus:ring-[#2F4F46]/20"
          >
            {PROJECT_TIMELINES.map((value) => (
              <option key={value} value={value}>
                {TIMELINE_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-4">
        <label htmlFor="projectDescription" className="block text-sm font-medium text-[#1C2321]">
          Project Details <span className="text-red-600">*</span>
        </label>
        <textarea
          id="projectDescription"
          name="projectDescription"
          rows={4}
          required
          placeholder="Tell us about the rooms you want to update, layout goals, cabinetry, tile, or fixtures..."
          value={projectDescription}
          onChange={(e) => setProjectDescription(e.target.value)}
          aria-invalid={Boolean(fieldErrors.projectDescription)}
          className="mt-1.5 w-full rounded-md border border-[#D4D4CE] bg-white px-3.5 py-2.5 text-sm text-[#1C2321] placeholder:text-[#9CA3AF] focus:border-[#2F4F46] focus:outline-none focus:ring-2 focus:ring-[#2F4F46]/20"
        />
        {fieldErrors.projectDescription?.[0] && (
          <p className="mt-1 text-xs text-red-700">{fieldErrors.projectDescription[0]}</p>
        )}
      </div>

      <div className="mt-4 flex items-start gap-2.5">
        <input
          id="emailConsent"
          name="emailConsent"
          type="checkbox"
          checked={emailConsent}
          onChange={(e) => setEmailConsent(e.target.checked)}
          className="mt-1 h-4 w-4 rounded border-[#D4D4CE] text-[#2F4F46] focus:ring-[#2F4F46]"
        />
        <label htmlFor="emailConsent" className="text-xs leading-relaxed text-[#4B5563]">
          Send me my quote confirmation and helpful consultation reminder emails. You can unsubscribe with one click at any time.
        </label>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="mt-6 w-full rounded-md px-5 py-3 text-sm font-semibold text-white transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
        style={{ backgroundColor: primaryColor }}
      >
        {submitting ? "Submitting Your Request..." : "Get Your Free Quote"}
      </button>
    </form>
  );
}
