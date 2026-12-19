"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, MapPin, ShieldCheck } from "lucide-react";
import type {
  BUDGET_RANGES,
  PROJECT_TIMELINES,
  PROJECT_TYPES,
  PROPERTY_TYPES,
} from "@/lib/validation";

interface QuoteRequestFormProps {
  tenantSlug: string;
  tenantName?: string;
  primaryColor?: string;
  isDemo?: boolean;
  planSummary?: string;
  embedded?: boolean;
}

const STEP_LABELS: Array<{ num: 1 | 2 | 3 | 4; short: string; title: string }> = [
  { num: 1, short: "Project", title: "Project Information" },
  { num: 2, short: "Details", title: "Project Details" },
  { num: 3, short: "Location", title: "Location" },
  { num: 4, short: "Contact", title: "Contact Information" },
];

const PROJECT_OPTIONS: Array<{
  value: (typeof PROJECT_TYPES)[number];
  label: string;
  hint: string;
}> = [
  { value: "kitchen", label: "Kitchen Remodeling", hint: "Cabinetry, islands, counters & layout" },
  { value: "bathroom", label: "Bathroom Remodeling", hint: "Showers, tubs, vanities & tile" },
  { value: "full_home", label: "Full Home Remodeling", hint: "Multi-room or whole-home renovation" },
  { value: "other", label: "Other", hint: "Custom built-ins, laundry, or specialty space" },
];

const PROPERTY_OPTIONS: Array<{
  value: (typeof PROPERTY_TYPES)[number];
  label: string;
}> = [
  { value: "house", label: "House" },
  { value: "apartment", label: "Apartment" },
  { value: "other", label: "Other" },
];

const BUDGET_OPTIONS: Array<{
  value: (typeof BUDGET_RANGES)[number];
  label: string;
}> = [
  { value: "$5,000–$15,000", label: "$5,000 – $15,000" },
  { value: "$15,000–$30,000", label: "$15,000 – $30,000" },
  { value: "$30,000–$50,000", label: "$30,000 – $50,000" },
  { value: "$50,000+", label: "$50,000+" },
  { value: "Not sure yet", label: "Not sure yet" },
];

const TIMELINE_OPTIONS: Array<{
  value: (typeof PROJECT_TIMELINES)[number];
  label: string;
  hint: string;
}> = [
  { value: "immediately", label: "Immediately", hint: "Ready to get started right away" },
  { value: "within_1_month", label: "Within 1 month", hint: "Finalizing contractor & scope soon" },
  { value: "1_3_months", label: "Within 3 months", hint: "Planning layout and materials now" },
  { value: "3_6_months", label: "Within 6 months", hint: "Budgeting ahead for upcoming work" },
  { value: "flexible", label: "Just exploring", hint: "Comparing ideas and cost ranges" },
];

const DEMO_SAMPLE_PROFILES = [
  {
    fullName: "Olivia Reynolds",
    phone: "(512) 555-0192",
    zipCode: "80102",
    city: "Bennett, Colorado",
    state: "CO",
    projectType: "kitchen" as const,
    propertyType: "house" as const,
    budget: "$5,000–$15,000" as const,
    projectTimeline: "immediately" as const,
    projectDescription:
      "[DEMO] White oak island cabinetry, quartz counters, and recessed lighting.",
  },
  {
    fullName: "Nathaniel Brooks",
    phone: "(512) 555-0147",
    zipCode: "78731",
    city: "Austin, Texas",
    state: "TX",
    projectType: "bathroom" as const,
    propertyType: "house" as const,
    budget: "$15,000–$30,000" as const,
    projectTimeline: "within_1_month" as const,
    projectDescription:
      "[DEMO] Primary walk-in frameless shower and double vanity.",
  },
  {
    fullName: "Elena Morales",
    phone: "(512) 555-0168",
    zipCode: "78745",
    city: "Austin, Texas",
    state: "TX",
    projectType: "full_home" as const,
    propertyType: "house" as const,
    budget: "$50,000+" as const,
    projectTimeline: "3_6_months" as const,
    projectDescription:
      "[DEMO] Kitchen remodel plus primary and guest bathroom renovations.",
  },
];

interface FieldErrors {
  projectType?: string;
  propertyType?: string;
  budget?: string;
  projectTimeline?: string;
  zipCode?: string;
  fullName?: string;
  email?: string;
  phone?: string;
  emailConsent?: string;
}

function parseCityAndState(
  cityInput: string,
  lookedUpState: string,
): { city?: string; state?: string } {
  const trimmed = cityInput.trim();
  if (!trimmed) {
    return { city: undefined, state: lookedUpState || undefined };
  }
  const parts = trimmed.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return {
      city: parts[0],
      state: lookedUpState || parts[1],
    };
  }
  return {
    city: trimmed,
    state: lookedUpState || undefined,
  };
}

export function QuoteRequestForm({
  tenantSlug,
  tenantName = "Oakline Kitchen & Bath",
  primaryColor = "#231d18",
  isDemo = false,
  planSummary,
  embedded = false,
}: QuoteRequestFormProps) {
  const router = useRouter();
  const submittingRef = useRef(false);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [sampleIndex, setSampleIndex] = useState(0);

  // Step 1: Project Information
  const [projectType, setProjectType] = useState<(typeof PROJECT_TYPES)[number] | "">("");
  const [propertyType, setPropertyType] = useState<(typeof PROPERTY_TYPES)[number] | "">("house");

  // Step 2: Project Details
  const [budget, setBudget] = useState<(typeof BUDGET_RANGES)[number] | "">("");
  const [projectTimeline, setProjectTimeline] = useState<(typeof PROJECT_TIMELINES)[number] | "">(
    "",
  );

  // Step 3: Location (ZIP required, City auto-filled from Zippopotam & editable; NO street address)
  const [zipCode, setZipCode] = useState("");
  const [city, setCity] = useState("");
  const [stateCode, setStateCode] = useState("");
  const [zipLookupStatus, setZipLookupStatus] = useState<"idle" | "loading" | "found" | "not_found">(
    "idle",
  );
  const lastLookedUpZipRef = useRef("");

  // Step 4: Contact Information
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [projectDescription, setProjectDescription] = useState("");
  const [emailConsent, setEmailConsent] = useState(false); // STEP 1: MUST be unticked by default
  const [companyWebsite, setCompanyWebsite] = useState(""); // Anti-spam honeypot

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  // STEP 2: Automatically populate City + State when user completes a 5-digit US ZIP code
  useEffect(() => {
    const cleanZip = zipCode.trim().slice(0, 5);
    if (!/^\d{5}$/.test(cleanZip)) {
      if (cleanZip.length < 5) {
        lastLookedUpZipRef.current = "";
        setZipLookupStatus("idle");
      }
      return;
    }
    if (lastLookedUpZipRef.current === cleanZip) return;

    const controller = new AbortController();
    setZipLookupStatus("loading");

    fetch(`/api/zip-lookup?zip=${encodeURIComponent(cleanZip)}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : { found: false }))
      .then(
        (data: {
          found?: boolean;
          display?: string;
          city?: string;
          state?: string;
          stateAbbreviation?: string;
        }) => {
          lastLookedUpZipRef.current = cleanZip;
          if (data.found && data.display) {
            setCity(data.display);
            setStateCode(data.stateAbbreviation || data.state || "");
            setZipLookupStatus("found");
          } else {
            setStateCode("");
            setZipLookupStatus("not_found");
          }
        },
      )
      .catch(() => {
        if (!controller.signal.aborted) {
          setZipLookupStatus("not_found");
        }
      });

    return () => controller.abort();
  }, [zipCode]);

  function clearFieldError(field: keyof FieldErrors) {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function validateStep1(): boolean {
    const errs: FieldErrors = {};
    if (!projectType) errs.projectType = "Please select your project type.";
    if (!propertyType) errs.propertyType = "Please select your property type.";
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setError("Please complete the required project selections below.");
      return false;
    }
    setError(null);
    return true;
  }

  function validateStep2(): boolean {
    const errs: FieldErrors = {};
    if (!budget) errs.budget = "Please choose an estimated budget range.";
    if (!projectTimeline) errs.projectTimeline = "Please choose when you'd like to start.";
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setError("Please select your estimated budget and preferred start timeline.");
      return false;
    }
    setError(null);
    return true;
  }

  function validateStep3(): boolean {
    const errs: FieldErrors = {};
    if (!/^\d{5}(-\d{4})?$/.test(zipCode.trim())) {
      errs.zipCode = "Please enter a valid 5-digit US ZIP code (e.g. 78704).";
    }
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setError(errs.zipCode || "Please enter a valid ZIP code.");
      return false;
    }
    setError(null);
    return true;
  }

  function validateStep4(): boolean {
    const errs: FieldErrors = {};
    if (fullName.trim().length < 2) {
      errs.fullName = "Please enter your full name.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = "Please enter a valid email address.";
    }
    const digits = phone.replace(/\D/g, "");
    if (!(digits.length === 10 || (digits.length === 11 && digits.startsWith("1")))) {
      errs.phone = "Please enter a valid 10-digit US phone number.";
    }
    if (!emailConsent) {
      errs.emailConsent = "Please tick the consent box so we can contact you about your request.";
    }
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setError(
        errs.emailConsent && Object.keys(errs).length === 1
          ? errs.emailConsent
          : "Please check the highlighted contact fields below.",
      );
      return false;
    }
    setError(null);
    return true;
  }

  function handleStep1Next() {
    if (validateStep1()) setStep(2);
  }

  function handleStep2Next() {
    if (validateStep2()) setStep(3);
  }

  function handleStep3Next() {
    if (validateStep3()) setStep(4);
  }

  function goToStep(target: 1 | 2 | 3 | 4) {
    if (target < step) {
      setError(null);
      setFieldErrors({});
      setStep(target);
    }
  }

  function handleFillDemoSample() {
    const sample = DEMO_SAMPLE_PROFILES[sampleIndex % DEMO_SAMPLE_PROFILES.length];
    const stamp = String(Date.now()).slice(-5);
    setProjectType(sample.projectType);
    setPropertyType(sample.propertyType);
    setBudget(sample.budget);
    setProjectTimeline(sample.projectTimeline);
    setZipCode(sample.zipCode);
    lastLookedUpZipRef.current = sample.zipCode;
    setCity(sample.city);
    setStateCode(sample.state);
    setFullName(sample.fullName);
    setPhone(sample.phone);
    setEmail(`${sample.fullName.toLowerCase().replace(/\s+/g, ".")}.demo.${stamp}@example.com`);
    setProjectDescription(sample.projectDescription);
    setEmailConsent(false); // Keep consent unticked so homeowner/demo presenter ticks it explicitly
    setWhatsappOptIn(false);
    setError(null);
    setFieldErrors({});
    setStep(4);
    setSampleIndex((i) => i + 1);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;

    if (!validateStep1()) {
      setStep(1);
      return;
    }
    if (!validateStep2()) {
      setStep(2);
      return;
    }
    if (!validateStep3()) {
      setStep(3);
      return;
    }
    if (!validateStep4()) {
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setError(null);

    try {
      const searchParams = new URLSearchParams(window.location.search);
      const parsedLocation = parseCityAndState(city, stateCode);
      const trimmedNotes = projectDescription.trim();
      const combinedDescription = planSummary
        ? trimmedNotes
          ? `${trimmedNotes}\n\n3D Kitchen Plan: ${planSummary}`
          : `3D Kitchen Plan: ${planSummary}`
        : trimmedNotes;
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantSlug,
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          zipCode: zipCode.trim(),
          city: parsedLocation.city,
          state: parsedLocation.state,
          projectType,
          propertyType,
          budget,
          projectTimeline,
          projectDescription: combinedDescription,
          emailConsent,
          whatsappOptIn,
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
        fieldErrors?: Record<string, string[]>;
        leadId?: string;
        bookingUrl?: string;
        fullName?: string;
      };

      if (!response.ok) {
        if (data.fieldErrors) {
          const mapped: FieldErrors = {};
          for (const [k, msgs] of Object.entries(data.fieldErrors)) {
            if (msgs && msgs[0]) mapped[k as keyof FieldErrors] = msgs[0];
          }
          setFieldErrors(mapped);
        }
        setError(data.error || "Could not submit your request. Please try again.");
        submittingRef.current = false;
        setSubmitting(false);
        return;
      }

      // Store non-sensitive prefill details in sessionStorage so email is never exposed in /thank-you URL
      try {
        window.sessionStorage.setItem(
          "oakline_recent_lead",
          JSON.stringify({
            leadId: data.leadId || "",
            fullName: (data.fullName || fullName).trim(),
            email: email.trim().toLowerCase(),
          }),
        );
      } catch {
        // Ignore storage errors in restricted private browsing
      }

      const params = new URLSearchParams();
      if (data.leadId) params.set("leadId", data.leadId);
      if (data.fullName) params.set("name", data.fullName);
      router.push(`/thank-you?${params.toString()}`);
    } catch {
      setError("Network error while submitting your request. Please try again.");
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  const projectLabel = PROJECT_OPTIONS.find((o) => o.value === projectType)?.label || "Remodeling";
  const propertyLabel = PROPERTY_OPTIONS.find((o) => o.value === propertyType)?.label || "Home";
  const timelineLabel = TIMELINE_OPTIONS.find((o) => o.value === projectTimeline)?.label || "";

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className={
        embedded
          ? "bg-transparent p-0"
          : "rounded-xl border border-[#E5E4DF] bg-white p-5 shadow-sm sm:p-8"
      }
      aria-label="Remodeling quote request form"
    >
      {planSummary && (
        <div className="mb-5 rounded-xl border border-[#D8C8B2] bg-[#FAF9F6] px-4 py-3 text-xs leading-relaxed text-[#5D5248]">
          <strong className="text-[#231D18]">Your 3D Plan:</strong> {planSummary}
        </div>
      )}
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

      {/* Stepper Header + Progress Indicator */}
      <div className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2F4F46]">
              Step {step} of 4 · {STEP_LABELS[step - 1].title}
            </span>
            <p className="mt-0.5 text-xs text-[#6B7280]">Fields marked * are required</p>
          </div>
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

        {/* Numbered step indicators */}
        <ol className="mt-4 grid grid-cols-4 gap-2" aria-label="Form progress">
          {STEP_LABELS.map((item) => {
            const isComplete = step > item.num;
            const isCurrent = step === item.num;
            return (
              <li key={item.num}>
                <button
                  type="button"
                  disabled={!isComplete}
                  onClick={() => goToStep(item.num)}
                  className={`flex w-full items-center gap-1.5 rounded-md border px-2 py-1.5 text-left text-xs transition ${
                    isCurrent
                      ? "border-[#2F4F46] bg-[#EEF3F1] font-semibold text-[#1C2321]"
                      : isComplete
                        ? "border-[#DCE5E1] bg-white font-medium text-[#2F4F46] hover:bg-[#FAF9F6]"
                        : "border-[#ECECE7] bg-[#FAF9F6] text-[#9CA3AF]"
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                      isCurrent
                        ? "bg-[#2F4F46] text-white"
                        : isComplete
                          ? "bg-[#DCE5E1] text-[#2F4F46]"
                          : "bg-[#E5E4DF] text-[#6B7280]"
                    }`}
                  >
                    {isComplete ? <Check className="h-3 w-3" /> : item.num}
                  </span>
                  <span className="truncate">{item.short}</span>
                </button>
              </li>
            );
          })}
        </ol>

        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#ECECE7]">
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

      {/* STEP 1: Project Information */}
      {step === 1 && (
        <div className="space-y-6 transition-opacity duration-200">
          <div>
            <h3 className="text-lg font-semibold tracking-tight text-[#1C2321] sm:text-xl">
              What type of project are you planning? <span className="text-red-600">*</span>
            </h3>
            <p className="mt-1 text-sm text-[#5C6662]">
              Select the space you want to remodel so we match you with the right specialist.
            </p>
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {PROJECT_OPTIONS.map((opt) => {
                const selected = projectType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    data-project-option={opt.value}
                    aria-pressed={selected}
                    onClick={() => {
                      setProjectType(opt.value);
                      clearFieldError("projectType");
                      setError(null);
                    }}
                    className={`flex min-h-[64px] items-start justify-between gap-2 rounded-lg border px-4 py-3 text-left transition ${
                      selected
                        ? "border-[#2F4F46] bg-[#EEF3F1] ring-1 ring-[#2F4F46]"
                        : "border-[#D4D4CE] bg-white hover:border-[#2F4F46] hover:bg-[#FAF9F6]"
                    }`}
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#1C2321]">{opt.label}</p>
                      <p className="mt-0.5 text-xs text-[#5C6662]">{opt.hint}</p>
                    </div>
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                        selected
                          ? "border-[#2F4F46] bg-[#2F4F46] text-white"
                          : "border-[#D4D4CE] bg-white"
                      }`}
                    >
                      {selected && <Check className="h-3 w-3" />}
                    </span>
                  </button>
                );
              })}
            </div>
            {fieldErrors.projectType && (
              <p className="mt-1.5 text-xs font-medium text-red-700">{fieldErrors.projectType}</p>
            )}
          </div>

          <div>
            <p className="text-sm font-semibold text-[#1C2321]">
              What type of property do you own? <span className="text-red-600">*</span>
            </p>
            <div className="mt-2.5 grid grid-cols-3 gap-2.5">
              {PROPERTY_OPTIONS.map((opt) => {
                const selected = propertyType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    data-property-option={opt.value}
                    aria-pressed={selected}
                    onClick={() => {
                      setPropertyType(opt.value);
                      clearFieldError("propertyType");
                      setError(null);
                    }}
                    className={`min-h-[44px] rounded-lg border px-3 py-2.5 text-center text-sm font-medium transition ${
                      selected
                        ? "border-[#2F4F46] bg-[#EEF3F1] font-semibold text-[#1C2321] ring-1 ring-[#2F4F46]"
                        : "border-[#D4D4CE] bg-white text-[#374151] hover:border-[#2F4F46] hover:bg-[#FAF9F6]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {fieldErrors.propertyType && (
              <p className="mt-1.5 text-xs font-medium text-red-700">{fieldErrors.propertyType}</p>
            )}
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={handleStep1Next}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md px-6 py-2.5 text-sm font-semibold text-white transition hover:opacity-95 sm:w-auto"
              style={{ backgroundColor: primaryColor }}
            >
              Continue to Project Details
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: Project Details (Budget + Timeline) */}
      {step === 2 && (
        <div className="space-y-6 transition-opacity duration-200">
          <div>
            <h3 className="text-lg font-semibold tracking-tight text-[#1C2321] sm:text-xl">
              What is your estimated project budget? <span className="text-red-600">*</span>
            </h3>
            <p className="mt-1 text-sm text-[#5C6662]">
              An approximate range helps us recommend realistic materials and scope options.
            </p>
            <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
              {BUDGET_OPTIONS.map((opt) => {
                const selected = budget === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    data-budget-option={opt.value}
                    aria-pressed={selected}
                    onClick={() => {
                      setBudget(opt.value);
                      clearFieldError("budget");
                      setError(null);
                    }}
                    className={`flex min-h-[44px] items-center justify-between rounded-lg border px-4 py-2.5 text-left text-sm transition ${
                      selected
                        ? "border-[#2F4F46] bg-[#EEF3F1] font-semibold text-[#1C2321] ring-1 ring-[#2F4F46]"
                        : "border-[#D4D4CE] bg-white font-medium text-[#374151] hover:border-[#2F4F46] hover:bg-[#FAF9F6]"
                    }`}
                  >
                    <span>{opt.label}</span>
                    {selected && <Check className="h-4 w-4 text-[#2F4F46]" />}
                  </button>
                );
              })}
            </div>
            {fieldErrors.budget && (
              <p className="mt-1.5 text-xs font-medium text-red-700">{fieldErrors.budget}</p>
            )}
          </div>

          <div>
            <p className="text-sm font-semibold text-[#1C2321]">
              When would you like to start? <span className="text-red-600">*</span>
            </p>
            <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
              {TIMELINE_OPTIONS.map((opt) => {
                const selected = projectTimeline === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    data-timeline-option={opt.value}
                    aria-pressed={selected}
                    onClick={() => {
                      setProjectTimeline(opt.value);
                      clearFieldError("projectTimeline");
                      setError(null);
                    }}
                    className={`flex min-h-[56px] flex-col justify-center rounded-lg border px-4 py-2.5 text-left transition ${
                      selected
                        ? "border-[#2F4F46] bg-[#EEF3F1] ring-1 ring-[#2F4F46]"
                        : "border-[#D4D4CE] bg-white hover:border-[#2F4F46] hover:bg-[#FAF9F6]"
                    }`}
                  >
                    <span className="text-sm font-semibold text-[#1C2321]">{opt.label}</span>
                    <span className="mt-0.5 text-xs text-[#5C6662]">{opt.hint}</span>
                  </button>
                );
              })}
            </div>
            {fieldErrors.projectTimeline && (
              <p className="mt-1.5 text-xs font-medium text-red-700">
                {fieldErrors.projectTimeline}
              </p>
            )}
          </div>

          <div className="flex flex-col-reverse items-center justify-between gap-3 pt-1 sm:flex-row">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep(1);
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-[#5C6662] hover:text-[#1C2321]"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
            <button
              type="button"
              onClick={handleStep2Next}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md px-6 py-2.5 text-sm font-semibold text-white transition hover:opacity-95 sm:w-auto"
              style={{ backgroundColor: primaryColor }}
            >
              Continue to Location
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: Location (ZIP Code + Optional City) */}
      {step === 3 && (
        <div className="space-y-5 transition-opacity duration-200">
          <div>
            <h3 className="text-lg font-semibold tracking-tight text-[#1C2321] sm:text-xl">
              Where is your project located?
            </h3>
            <p className="mt-1 text-sm text-[#5C6662]">
              We confirm local availability and schedule an estimator in your neighborhood.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="zipCode" className="block text-sm font-medium text-[#1C2321]">
                ZIP Code <span className="text-red-600">*</span>
              </label>
              <div className="relative mt-1.5">
                <MapPin className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[#6B7280]" />
                <input
                  id="zipCode"
                  name="zipCode"
                  type="text"
                  inputMode="numeric"
                  autoComplete="postal-code"
                  placeholder="e.g. 78704"
                  maxLength={10}
                  aria-invalid={Boolean(fieldErrors.zipCode)}
                  value={zipCode}
                  onChange={(e) => {
                    setZipCode(e.target.value);
                    clearFieldError("zipCode");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleStep3Next();
                    }
                  }}
                  className={`min-h-[46px] w-full rounded-md border bg-white py-2.5 pl-9 pr-3.5 text-base text-[#1C2321] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 sm:text-sm ${
                    fieldErrors.zipCode
                      ? "border-red-400 focus:border-red-500 focus:ring-red-200"
                      : "border-[#D4D4CE] focus:border-[#2F4F46] focus:ring-[#2F4F46]/20"
                  }`}
                />
              </div>
              {fieldErrors.zipCode && (
                <p className="mt-1.5 text-xs font-medium text-red-700">{fieldErrors.zipCode}</p>
              )}
            </div>

            <div>
              <label htmlFor="city" className="block text-sm font-medium text-[#1C2321]">
                City <span className="font-normal text-[#6B7280]">(Auto-filled from ZIP, editable)</span>
              </label>
              <input
                id="city"
                name="city"
                type="text"
                autoComplete="address-level2"
                placeholder={
                  zipLookupStatus === "loading" ? "Looking up city..." : "e.g. Bennett, Colorado"
                }
                maxLength={80}
                value={city}
                onChange={(e) => {
                  setCity(e.target.value);
                  if (!e.target.value.includes(",")) {
                    setStateCode("");
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleStep3Next();
                  }
                }}
                className="mt-1.5 min-h-[46px] w-full rounded-md border border-[#D4D4CE] bg-white px-3.5 py-2.5 text-base text-[#1C2321] placeholder:text-[#9CA3AF] focus:border-[#2F4F46] focus:outline-none focus:ring-2 focus:ring-[#2F4F46]/20 sm:text-sm"
              />
              {zipLookupStatus === "loading" && (
                <p className="mt-1 text-xs text-[#5C6662]">Looking up city for ZIP {zipCode.trim()}...</p>
              )}
              {zipLookupStatus === "not_found" && (
                <p className="mt-1 text-xs text-[#6B7280]">
                  Could not auto-fill this ZIP — please enter your city.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col-reverse items-center justify-between gap-3 pt-2 sm:flex-row">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep(2);
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-[#5C6662] hover:text-[#1C2321]"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
            <button
              type="button"
              onClick={handleStep3Next}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md px-6 py-2.5 text-sm font-semibold text-white transition hover:opacity-95 sm:w-auto"
              style={{ backgroundColor: primaryColor }}
            >
              Continue to Contact Info
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: Contact Information */}
      {step === 4 && (
        <div className="space-y-5 transition-opacity duration-200">
          <div>
            <h3 className="text-lg font-semibold tracking-tight text-[#1C2321] sm:text-xl">
              Where should we send your project estimate?
            </h3>
            <p className="mt-1 text-sm text-[#5C6662]">
              No spam or obligation — your details go directly to our remodeling team.
            </p>

            {/* Concise selection summary pill bar */}
            <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
              <span className="rounded-md border border-[#DCE5E1] bg-[#EEF3F1] px-2.5 py-1 font-medium text-[#2F4F46]">
                {projectLabel} ({propertyLabel})
              </span>
              {budget && (
                <span className="rounded-md border border-[#E5E4DF] bg-[#FAF9F6] px-2.5 py-1 text-[#374151]">
                  Budget: {budget}
                </span>
              )}
              {timelineLabel && (
                <span className="rounded-md border border-[#E5E4DF] bg-[#FAF9F6] px-2.5 py-1 text-[#374151]">
                  {timelineLabel}
                </span>
              )}
              <span className="rounded-md border border-[#E5E4DF] bg-[#FAF9F6] px-2.5 py-1 text-[#374151]">
                {city.trim() ? `${city.trim()}, ${zipCode}` : `ZIP ${zipCode}`}
              </span>
            </div>
          </div>

          <div className="space-y-4">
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
                aria-invalid={Boolean(fieldErrors.fullName)}
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  clearFieldError("fullName");
                }}
                className={`mt-1.5 min-h-[46px] w-full rounded-md border bg-white px-3.5 py-2.5 text-base text-[#1C2321] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 sm:text-sm ${
                  fieldErrors.fullName
                    ? "border-red-400 focus:border-red-500 focus:ring-red-200"
                    : "border-[#D4D4CE] focus:border-[#2F4F46] focus:ring-[#2F4F46]/20"
                }`}
              />
              {fieldErrors.fullName && (
                <p className="mt-1 text-xs font-medium text-red-700">{fieldErrors.fullName}</p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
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
                  aria-invalid={Boolean(fieldErrors.email)}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearFieldError("email");
                  }}
                  className={`mt-1.5 min-h-[46px] w-full rounded-md border bg-white px-3.5 py-2.5 text-base text-[#1C2321] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 sm:text-sm ${
                    fieldErrors.email
                      ? "border-red-400 focus:border-red-500 focus:ring-red-200"
                      : "border-[#D4D4CE] focus:border-[#2F4F46] focus:ring-[#2F4F46]/20"
                  }`}
                />
                {fieldErrors.email && (
                  <p className="mt-1 text-xs font-medium text-red-700">{fieldErrors.email}</p>
                )}
              </div>

              <div>
                <label htmlFor="phone" className="block text-sm font-medium text-[#1C2321]">
                  Phone Number <span className="text-red-600">*</span>
                </label>
                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  placeholder="(512) 555-0148"
                  aria-invalid={Boolean(fieldErrors.phone)}
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    clearFieldError("phone");
                  }}
                  className={`mt-1.5 min-h-[46px] w-full rounded-md border bg-white px-3.5 py-2.5 text-base text-[#1C2321] placeholder:text-[#9CA3AF] focus:outline-none focus:ring-2 sm:text-sm ${
                    fieldErrors.phone
                      ? "border-red-400 focus:border-red-500 focus:ring-red-200"
                      : "border-[#D4D4CE] focus:border-[#2F4F46] focus:ring-[#2F4F46]/20"
                  }`}
                />
                {fieldErrors.phone && (
                  <p className="mt-1 text-xs font-medium text-red-700">{fieldErrors.phone}</p>
                )}
                <label
                  htmlFor="whatsappOptIn"
                  className="mt-2.5 flex cursor-pointer items-center gap-2 text-xs font-medium text-[#374151]"
                >
                  <input
                    id="whatsappOptIn"
                    name="whatsappOptIn"
                    type="checkbox"
                    checked={whatsappOptIn}
                    onChange={(e) => setWhatsappOptIn(e.target.checked)}
                    className="h-4 w-4 rounded border-[#D4D4CE] text-[#2F4F46]"
                  />
                  <span>Message me on WhatsApp instead of text</span>
                </label>
              </div>
            </div>

            <div>
              <label
                htmlFor="projectDescription"
                className="block text-sm font-medium text-[#1C2321]"
              >
                Additional project details{" "}
                <span className="font-normal text-[#6B7280]">(Optional)</span>
              </label>
              <textarea
                id="projectDescription"
                name="projectDescription"
                rows={3}
                placeholder="Tell us about cabinetry, layout changes, shower upgrades, or must-have finishes..."
                value={projectDescription}
                onChange={(e) => setProjectDescription(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-[#D4D4CE] bg-white px-3.5 py-2.5 text-base text-[#1C2321] placeholder:text-[#9CA3AF] focus:border-[#2F4F46] focus:outline-none focus:ring-2 focus:ring-[#2F4F46]/20 sm:text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="emailConsent"
                className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-xs leading-relaxed ${
                  fieldErrors.emailConsent
                    ? "border-red-300 bg-red-50/70 text-red-900"
                    : "border-[#E5E4DF] bg-[#FAF9F6] text-[#374151]"
                }`}
              >
                <input
                  id="emailConsent"
                  name="emailConsent"
                  type="checkbox"
                  required
                  aria-invalid={Boolean(fieldErrors.emailConsent)}
                  checked={emailConsent}
                  onChange={(e) => {
                    setEmailConsent(e.target.checked);
                    clearFieldError("emailConsent");
                    if (e.target.checked) setError(null);
                  }}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#D4D4CE] text-[#2F4F46]"
                />
                <span>
                  I agree that {tenantName} may contact me by phone, text, email or WhatsApp about
                  my request. Message and data rates may apply. Reply STOP to opt out.{" "}
                  <span className="text-red-600">*</span>
                </span>
              </label>
              {fieldErrors.emailConsent && (
                <p className="mt-1 text-xs font-medium text-red-700">{fieldErrors.emailConsent}</p>
              )}
            </div>
          </div>

          <div className="flex flex-col-reverse items-center justify-between gap-3 pt-2 sm:flex-row">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep(3);
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-[#5C6662] hover:text-[#1C2321]"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md px-6 py-3 text-sm font-semibold text-white transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              style={{ backgroundColor: primaryColor }}
            >
              <Check className="h-4 w-4" />
              {submitting ? "Submitting Request..." : "Request My Free Design Visit"}
            </button>
          </div>

          <p className="flex items-center justify-center gap-1.5 text-center text-xs text-[#6B7280] sm:justify-start">
            <ShieldCheck className="h-3.5 w-3.5 text-[#2F4F46]" />
            Your information stays private and is never sold to third-party lead brokers.
          </p>
        </div>
      )}
    </form>
  );
}
