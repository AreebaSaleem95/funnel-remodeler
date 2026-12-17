"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import type { PROJECT_TIMELINES, PROJECT_TYPES } from "@/lib/validation";

interface QuoteRequestFormProps {
  tenantSlug: string;
  primaryColor?: string;
  isDemo?: boolean;
}

const PROJECT_OPTIONS: Array<{
  value: (typeof PROJECT_TYPES)[number];
  label: string;
  hint: string;
}> = [
  { value: "kitchen", label: "Kitchen", hint: "Cabinetry, islands, counters & layout" },
  { value: "bathroom", label: "Bathroom", hint: "Showers, tubs, vanities & tile" },
  { value: "both", label: "Both (Kitchen & Bath)", hint: "Coordinated multi-room remodel" },
];

const TIMELINE_OPTIONS: Array<{
  value: (typeof PROJECT_TIMELINES)[number];
  label: string;
  hint: string;
}> = [
  { value: "immediately", label: "ASAP", hint: "Ready to start planning right away" },
  { value: "1_3_months", label: "1–3 months", hint: "Planning to begin soon" },
  { value: "3_6_months", label: "3–6 months", hint: "Getting scope & pricing early" },
  { value: "flexible", label: "Just exploring", hint: "Gathering ideas and budget options" },
];

const DEMO_SAMPLE_PROFILES = [
  {
    fullName: "Olivia Reynolds",
    phone: "(512) 555-0192",
    zipCode: "78704",
    projectType: "kitchen" as const,
    projectTimeline: "1_3_months" as const,
    projectDescription:
      "[DEMO] White oak island cabinetry, quartz counters, and recessed lighting.",
  },
  {
    fullName: "Nathaniel Brooks",
    phone: "(512) 555-0147",
    zipCode: "78731",
    projectType: "bathroom" as const,
    projectTimeline: "immediately" as const,
    projectDescription:
      "[DEMO] Primary walk-in frameless shower and double vanity.",
  },
  {
    fullName: "Elena Morales",
    phone: "(512) 555-0168",
    zipCode: "78745",
    projectType: "both" as const,
    projectTimeline: "3_6_months" as const,
    projectDescription:
      "[DEMO] Kitchen remodel plus upstairs guest bathroom update.",
  },
];

export function QuoteRequestForm({
  tenantSlug,
  primaryColor = "#2F4F46",
  isDemo = false,
}: QuoteRequestFormProps) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [sampleIndex, setSampleIndex] = useState(0);

  const [projectType, setProjectType] = useState<(typeof PROJECT_TYPES)[number] | "">("");
  const [projectTimeline, setProjectTimeline] = useState<(typeof PROJECT_TIMELINES)[number] | "">(
    "",
  );
  const [zipCode, setZipCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [emailConsent, setEmailConsent] = useState(true);
  const [companyWebsite, setCompanyWebsite] = useState(""); // Anti-spam honeypot

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleSelectProject(val: (typeof PROJECT_TYPES)[number]) {
    setProjectType(val);
    setError(null);
    setStep(2);
  }

  function handleSelectTimeline(val: (typeof PROJECT_TIMELINES)[number]) {
    setProjectTimeline(val);
    setError(null);
    setStep(3);
  }

  function handleZipNext() {
    if (!/^\d{5}(-\d{4})?$/.test(zipCode.trim())) {
      setError("Please enter a valid 5-digit US ZIP code.");
      return;
    }
    setError(null);
    setStep(4);
  }

  function handleFillDemoSample() {
    const sample = DEMO_SAMPLE_PROFILES[sampleIndex % DEMO_SAMPLE_PROFILES.length];
    const stamp = String(Date.now()).slice(-5);
    setProjectType(sample.projectType);
    setProjectTimeline(sample.projectTimeline);
    setZipCode(sample.zipCode);
    setFullName(sample.fullName);
    setPhone(sample.phone);
    setEmail(`${sample.fullName.toLowerCase().replace(/\s+/g, ".")}.demo.${stamp}@example.com`);
    setProjectDescription(sample.projectDescription);
    setEmailConsent(true);
    setError(null);
    setStep(4);
    setSampleIndex((i) => i + 1);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!projectType) {
      setStep(1);
      setError("Please choose your project type.");
      return;
    }
    if (!projectTimeline) {
      setStep(2);
      setError("Please choose your target timeline.");
      return;
    }
    if (!/^\d{5}(-\d{4})?$/.test(zipCode.trim())) {
      setStep(3);
      setError("Please enter a valid 5-digit US ZIP code.");
      return;
    }
    if (fullName.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }
    const digits = phone.replace(/\D/g, "");
    if (!(digits.length === 10 || (digits.length === 11 && digits.startsWith("1")))) {
      setError("Please enter a valid 10-digit US phone number.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }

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
        leadId?: string;
        bookingUrl?: string;
        fullName?: string;
      };

      if (!response.ok) {
        setError(data.error || "Could not submit your request. Please try again.");
        setSubmitting(false);
        return;
      }

      const params = new URLSearchParams();
      if (data.leadId) params.set("leadId", data.leadId);
      if (data.fullName) params.set("name", data.fullName);
      if (data.bookingUrl) params.set("bookingUrl", data.bookingUrl);
      router.push(`/thank-you?${params.toString()}`);
    } catch {
      setError("Network error while submitting your request. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="rounded-xl border border-[#E5E4DF] bg-white p-6 shadow-sm sm:p-8"
      aria-label="Free in-home design visit request form"
    >
      {/* Anti-spam honeypot */}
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

      {/* Header + Progress Bar */}
      <div className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2F4F46]">
            Step {step} of 4 · Free In-Home Design Visit
          </span>
          {isDemo && (
            <button
              type="button"
              onClick={handleFillDemoSample}
              className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-950 transition hover:bg-amber-100"
            >
              Demo: Fill Sample Homeowner
            </button>
          )}
        </div>
        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#ECECE7]">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${step * 25}%`, backgroundColor: primaryColor }}
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-5 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {/* STEP 1: Project Type */}
      {step === 1 && (
        <div>
          <h3 className="text-xl font-semibold tracking-tight text-[#1C2321]">
            What space are you planning to remodel?
          </h3>
          <p className="mt-1 text-sm text-[#5C6662]">
            Takes 30 seconds. We&apos;ll reach out in minutes to set up your free in-home design visit.
          </p>
          <div className="mt-5 grid gap-3">
            {PROJECT_OPTIONS.map((opt) => {
              const selected = projectType === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  data-project-option={opt.value}
                  onClick={() => handleSelectProject(opt.value)}
                  className={`flex items-center justify-between rounded-lg border px-4 py-3.5 text-left transition ${
                    selected
                      ? "border-[#2F4F46] bg-[#EEF3F1] ring-1 ring-[#2F4F46]"
                      : "border-[#D4D4CE] bg-white hover:border-[#2F4F46] hover:bg-[#FAF9F6]"
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-[#1C2321]">{opt.label}</p>
                    <p className="mt-0.5 text-xs text-[#5C6662]">{opt.hint}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[#2F4F46]" />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* STEP 2: Timeline */}
      {step === 2 && (
        <div>
          <h3 className="text-xl font-semibold tracking-tight text-[#1C2321]">
            When are you hoping to start?
          </h3>
          <p className="mt-1 text-sm text-[#5C6662]">
            Helps our designer prepare realistic schedules and material lead times.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {TIMELINE_OPTIONS.map((opt) => {
              const selected = projectTimeline === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  data-timeline-option={opt.value}
                  onClick={() => handleSelectTimeline(opt.value)}
                  className={`flex flex-col justify-between rounded-lg border p-4 text-left transition ${
                    selected
                      ? "border-[#2F4F46] bg-[#EEF3F1] ring-1 ring-[#2F4F46]"
                      : "border-[#D4D4CE] bg-white hover:border-[#2F4F46] hover:bg-[#FAF9F6]"
                  }`}
                >
                  <span className="text-sm font-semibold text-[#1C2321]">{opt.label}</span>
                  <span className="mt-1 text-xs text-[#5C6662]">{opt.hint}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-5">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C6662] hover:text-[#1C2321]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: ZIP Code */}
      {step === 3 && (
        <div>
          <h3 className="text-xl font-semibold tracking-tight text-[#1C2321]">
            What is your project ZIP code?
          </h3>
          <p className="mt-1 text-sm text-[#5C6662]">
            Confirming your home is inside our local in-home design service area.
          </p>
          <div className="mt-5">
            <label htmlFor="zipCode" className="block text-sm font-medium text-[#1C2321]">
              5-Digit ZIP Code <span className="text-red-600">*</span>
            </label>
            <input
              id="zipCode"
              name="zipCode"
              type="text"
              inputMode="numeric"
              autoComplete="postal-code"
              placeholder="e.g. 78704"
              maxLength={10}
              value={zipCode}
              onChange={(e) => setZipCode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleZipNext();
                }
              }}
              className="mt-1.5 w-full rounded-md border border-[#D4D4CE] bg-white px-4 py-3 text-base text-[#1C2321] placeholder:text-[#9CA3AF] focus:border-[#2F4F46] focus:outline-none focus:ring-2 focus:ring-[#2F4F46]/20"
            />
          </div>
          <div className="mt-6 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C6662] hover:text-[#1C2321]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>
            <button
              type="button"
              onClick={handleZipNext}
              className="inline-flex items-center gap-2 rounded-md px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-95"
              style={{ backgroundColor: primaryColor }}
            >
              Continue
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: Contact Details */}
      {step === 4 && (
        <div>
          <h3 className="text-xl font-semibold tracking-tight text-[#1C2321]">
            Where should we call or text to book your visit?
          </h3>
          <p className="mt-1 text-sm text-[#5C6662]">
            Selected:{" "}
            <strong className="text-[#1C2321]">
              {PROJECT_OPTIONS.find((o) => o.value === projectType)?.label || "Remodel"}
            </strong>{" "}
            ·{" "}
            <strong className="text-[#1C2321]">
              {TIMELINE_OPTIONS.find((o) => o.value === projectTimeline)?.label || "Flexible"}
            </strong>{" "}
            · ZIP <strong className="text-[#1C2321]">{zipCode}</strong>
          </p>

          <div className="mt-5 space-y-4">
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
                placeholder="Jordan Miller"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-[#D4D4CE] bg-white px-3.5 py-2.5 text-sm text-[#1C2321] placeholder:text-[#9CA3AF] focus:border-[#2F4F46] focus:outline-none focus:ring-2 focus:ring-[#2F4F46]/20"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="phone" className="block text-sm font-medium text-[#1C2321]">
                  Mobile Phone <span className="text-red-600">*</span>
                </label>
                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  placeholder="(512) 555-0148"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-[#D4D4CE] bg-white px-3.5 py-2.5 text-sm text-[#1C2321] placeholder:text-[#9CA3AF] focus:border-[#2F4F46] focus:outline-none focus:ring-2 focus:ring-[#2F4F46]/20"
                />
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
                  className="mt-1.5 w-full rounded-md border border-[#D4D4CE] bg-white px-3.5 py-2.5 text-sm text-[#1C2321] placeholder:text-[#9CA3AF] focus:border-[#2F4F46] focus:outline-none focus:ring-2 focus:ring-[#2F4F46]/20"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="projectDescription"
                className="block text-sm font-medium text-[#1C2321]"
              >
                Anything helpful for your designer?{" "}
                <span className="font-normal text-[#6B7280]">(Optional)</span>
              </label>
              <textarea
                id="projectDescription"
                name="projectDescription"
                rows={2}
                placeholder="e.g. Updating cabinets, adding a kitchen island, or converting a tub to a walk-in shower..."
                value={projectDescription}
                onChange={(e) => setProjectDescription(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-[#D4D4CE] bg-white px-3.5 py-2.5 text-sm text-[#1C2321] placeholder:text-[#9CA3AF] focus:border-[#2F4F46] focus:outline-none focus:ring-2 focus:ring-[#2F4F46]/20"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs leading-relaxed text-[#4B5563]">
              <input
                type="checkbox"
                checked={emailConsent}
                onChange={(e) => setEmailConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#D4D4CE] text-[#2F4F46]"
              />
              <span>
                I agree to be contacted by phone, text, or email about my free in-home design visit
                and project estimate. You can opt out at any time.
              </span>
            </label>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setStep(3)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C6662] hover:text-[#1C2321]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-md px-6 py-3 text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-60"
              style={{ backgroundColor: primaryColor }}
            >
              <Check className="h-4 w-4" />
              {submitting ? "Sending Request..." : "Book My Free In-Home Design Visit"}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}
