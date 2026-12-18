"use client";
/* eslint-disable @next/next/no-img-element -- Pre-optimized responsive WebP srcSet layers with scroll-driven CSS masks */

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ConsultationBookingSection } from "@/components/booking/ConsultationBookingSection";
import { resolveConsultationBookingUrl } from "@/lib/booking-url";
import type { PublicTenantConfig } from "@/lib/tenant/resolver";
import type {
  BUDGET_RANGES,
  PROJECT_TIMELINES,
  PROJECT_TYPES,
  PROPERTY_TYPES,
} from "@/lib/validation";

interface EditorialLandingV2Props {
  tenant: PublicTenantConfig;
}

interface FinishOption {
  id: string;
  name: string;
  note: string;
  img: string;
  swatch: string;
}

const FINISHES: FinishOption[] = [
  {
    id: "oak",
    name: "Natural oak",
    note: "Pale oak fronts, travertine and brass.",
    img: "k4-complete",
    swatch: "#c49a6c",
  },
  {
    id: "midnight",
    name: "Midnight",
    note: "Deep navy lacquer around warm stone.",
    img: "f-midnight",
    swatch: "#23304a",
  },
  {
    id: "sage",
    name: "Garden sage",
    note: "Muted green walls of storage, an oak island.",
    img: "f-sage",
    swatch: "#97a48e",
  },
  {
    id: "clay",
    name: "Soft clay",
    note: "Linen white storage and a terracotta island.",
    img: "f-clay",
    swatch: "#b0644a",
  },
  {
    id: "walnut",
    name: "Walnut",
    note: "Dark walnut grain, top to bottom.",
    img: "f-walnut",
    swatch: "#5e3c27",
  },
];

const CHAPTERS = [
  {
    from: 0,
    to: 0.2,
    kicker: "01 / The empty room",
    titleTop: "A kitchen",
    titleEm: "of your own.",
    lede: "It starts with an empty room and the way you picture living in it.",
    isLight: false,
  },
  {
    from: 0.2,
    to: 0.4,
    kicker: "02 / The plan",
    titleTop: "A place for",
    titleEm: "everything.",
    lede: "Tall storage and base cabinets go in first, laid out around how you cook.",
    isLight: false,
  },
  {
    from: 0.4,
    to: 0.6,
    kicker: "03 / The details",
    titleTop: "The details",
    titleEm: "fall into place.",
    lede: "Oak fronts, travertine, a built-in oven and a line of warm light.",
    isLight: false,
  },
  {
    from: 0.6,
    to: 0.8,
    kicker: "04 / The kitchen",
    titleTop: "Ready for",
    titleEm: "real life.",
    lede: "The room is ready. How it looks and feels is up to you.",
    isLight: false,
  },
  {
    from: 0.8,
    to: 1.01,
    kicker: "05 / Make it yours",
    titleTop: "Make it",
    titleEm: "yours.",
    lede: "",
    isLight: true,
  },
];

const SERVICE_AREAS = [
  "Austin",
  "Round Rock",
  "Cedar Park",
  "Georgetown",
  "Pflugerville",
  "Lakeway",
];

const V2_REVIEWS = [
  {
    quote:
      "The free in-home design visit gave us a clear layout and line-item proposal before demolition ever started.",
    author: "Rachel & Daniel K.",
    project: "Full Kitchen Remodel",
  },
  {
    quote:
      "They called within minutes, visited our home the next day, and kept tiling, cabinetry, and lighting right on schedule.",
    author: "Thomas W.",
    project: "Primary Bathroom Renovation",
  },
];

const V2_PROJECT_OPTIONS: Array<{ value: (typeof PROJECT_TYPES)[number]; label: string }> = [
  { value: "kitchen", label: "Kitchen Remodeling" },
  { value: "bathroom", label: "Bathroom Remodeling" },
  { value: "full_home", label: "Full Home Remodeling" },
  { value: "other", label: "Other" },
];

const V2_PROPERTY_OPTIONS: Array<{ value: (typeof PROPERTY_TYPES)[number]; label: string }> = [
  { value: "house", label: "House" },
  { value: "apartment", label: "Apartment" },
  { value: "other", label: "Other" },
];

const V2_BUDGET_OPTIONS: Array<{ value: (typeof BUDGET_RANGES)[number]; label: string }> = [
  { value: "$5,000–$15,000", label: "$5,000 – $15,000" },
  { value: "$15,000–$30,000", label: "$15,000 – $30,000" },
  { value: "$30,000–$50,000", label: "$30,000 – $50,000" },
  { value: "$50,000+", label: "$50,000+" },
  { value: "Not sure yet", label: "Not sure yet" },
];

const V2_TIMELINE_OPTIONS: Array<{ value: (typeof PROJECT_TIMELINES)[number]; label: string }> = [
  { value: "immediately", label: "Immediately" },
  { value: "within_1_month", label: "Within 1 month" },
  { value: "1_3_months", label: "Within 3 months" },
  { value: "3_6_months", label: "Within 6 months" },
  { value: "flexible", label: "Just exploring" },
];

const V2_STEP_TITLES = ["Project", "Details", "Location", "Contact"] as const;

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function segmentProgress(progress: number, start: number, duration: number): number {
  return clamp01((progress - start) / duration);
}

export function EditorialLandingV2({ tenant }: EditorialLandingV2Props) {
  const router = useRouter();
  const storyRef = useRef<HTMLElement | null>(null);
  const contentRef = useRef<HTMLElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const shadeRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLSpanElement | null>(null);
  const layer1Ref = useRef<HTMLImageElement | null>(null);
  const layer2Ref = useRef<HTMLImageElement | null>(null);
  const layer3Ref = useRef<HTMLImageElement | null>(null);
  const parallaxGroupRef = useRef<HTMLDivElement | null>(null);

  const [activeFinish, setActiveFinish] = useState(0);
  const [activeChapter, setActiveChapter] = useState(0);
  const [isLightMode, setIsLightMode] = useState(false);
  const [navSolid, setNavSolid] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // 4-step remodeling quote form — wired directly to hardened POST /api/leads
  const submittingRef = useRef(false);
  const [formStep, setFormStep] = useState<1 | 2 | 3 | 4>(1);
  const [projectType, setProjectType] = useState<(typeof PROJECT_TYPES)[number] | "">("");
  const [propertyType, setPropertyType] = useState<(typeof PROPERTY_TYPES)[number]>("house");
  const [budget, setBudget] = useState<(typeof BUDGET_RANGES)[number] | "">("");
  const [projectTimeline, setProjectTimeline] = useState<(typeof PROJECT_TIMELINES)[number] | "">(
    "",
  );
  const [zipCode, setZipCode] = useState("");
  const [city, setCity] = useState("");
  const [stateCode, setStateCode] = useState("");
  const [zipLookupStatus, setZipLookupStatus] = useState<"idle" | "loading" | "found" | "not_found">(
    "idle",
  );
  const lastLookedUpZipRef = useRef("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [email, setEmail] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [emailConsent, setEmailConsent] = useState(false); // STEP 1: Unticked by default
  const [companyWebsite, setCompanyWebsite] = useState(""); // Anti-spam honeypot
  const [submitting, setSubmitting] = useState(false);
  const [formMsg, setFormMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const calBookingUrl = resolveConsultationBookingUrl(tenant.bookingUrl);

  // STEP 2: Auto-fill City + State from https://api.zippopotam.us/us/{zip} via /api/zip-lookup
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
    fetch(`/api/zip-lookup?zip=${encodeURIComponent(cleanZip)}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : { found: false }))
      .then(
        (data: {
          found?: boolean;
          display?: string;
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
        if (!controller.signal.aborted) setZipLookupStatus("not_found");
      });
    return () => controller.abort();
  }, [zipCode]);

  const brandShort = tenant.name.split(/\s+/)[0] || "Oakline";
  const phoneDigits = tenant.phone.replace(/\D/g, "");
  const phoneHref = phoneDigits.length === 10 ? `+1${phoneDigits}` : `+${phoneDigits || "15125550194"}`;

  // Smooth 60fps scroll storytelling engine (zero third-party blobs, respects prefers-reduced-motion)
  useEffect(() => {
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let targetProgress = 0;
    let currentProgress = 0;
    let rafId = 0;
    let lastChapter = -1;
    let lastLight = false;

    const applyVisuals = (p: number) => {
      const isDesktopLandscape =
        (window.innerWidth >= 761 && window.innerWidth > window.innerHeight) ||
        window.innerWidth >= 1101;

      const frame = frameRef.current;
      if (frame) {
        const baseScale = 1.1 - 0.1 * segmentProgress(p, 0, 0.78);
        const shrinkT = easeInOutQuad(segmentProgress(p, 0.8, 0.1));
        if (isDesktopLandscape) {
          const scale = baseScale + (0.64 - baseScale) * shrinkT;
          const xPct = 15 * shrinkT;
          const yPct = -3 * shrinkT;
          const radius = 22 * shrinkT;
          frame.style.transform = `translate3d(${xPct}%, ${yPct}%, 0) scale(${scale.toFixed(4)})`;
          frame.style.borderRadius = `${radius.toFixed(1)}px`;
        } else {
          const scale = baseScale + (0.96 - baseScale) * shrinkT;
          frame.style.transform = `scale(${scale.toFixed(4)})`;
          frame.style.borderRadius = "0px";
        }
      }

      const revealLayers: Array<[HTMLImageElement | null, number]> = [
        [layer1Ref.current, 0.2],
        [layer2Ref.current, 0.4],
        [layer3Ref.current, 0.6],
      ];
      for (const [el, start] of revealLayers) {
        if (!el) continue;
        const r = easeInOutQuad(segmentProgress(p, start, 0.14));
        el.style.setProperty("--r", r.toFixed(4));
        el.style.transform = `translate3d(0, ${((1 - r) * 2.5).toFixed(3)}%, 0)`;
      }

      if (shadeRef.current) {
        const shadeFade = 1 - segmentProgress(p, 0.8, 0.06);
        shadeRef.current.style.opacity = shadeFade.toFixed(3);
      }

      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${p.toFixed(4)})`;
      }

      const chIndex = Math.max(
        0,
        CHAPTERS.findIndex((c) => p >= c.from && p < c.to),
      );
      if (chIndex !== lastChapter) {
        lastChapter = chIndex;
        setActiveChapter(chIndex);
      }

      const nextLight = chIndex === CHAPTERS.length - 1 && p < 0.995;
      if (nextLight !== lastLight) {
        lastLight = nextLight;
        setIsLightMode(nextLight);
      }
    };

    const computeScrollTarget = () => {
      const storyEl = storyRef.current;
      if (storyEl) {
        const rect = storyEl.getBoundingClientRect();
        const scrollable = Math.max(1, storyEl.offsetHeight - window.innerHeight);
        targetProgress = clamp01(-rect.top / scrollable);
      }
      const contentEl = contentRef.current;
      if (contentEl) {
        const cRect = contentEl.getBoundingClientRect();
        setNavSolid(cRect.top <= window.innerHeight * 0.85);
      }
    };

    const tick = () => {
      if (prefersReducedMotion) {
        currentProgress = targetProgress;
      } else {
        currentProgress += (targetProgress - currentProgress) * 0.14;
        if (Math.abs(targetProgress - currentProgress) < 0.0004) {
          currentProgress = targetProgress;
        }
      }
      applyVisuals(currentProgress);
      rafId = window.requestAnimationFrame(tick);
    };

    computeScrollTarget();
    applyVisuals(targetProgress);
    rafId = window.requestAnimationFrame(tick);

    window.addEventListener("scroll", computeScrollTarget, { passive: true });
    window.addEventListener("resize", computeScrollTarget, { passive: true });

    // Subtle pointer parallax on fine-pointer desktop devices
    let onPointerMove: ((e: PointerEvent) => void) | null = null;
    if (!prefersReducedMotion && window.matchMedia("(pointer: fine)").matches) {
      onPointerMove = (e: PointerEvent) => {
        const group = parallaxGroupRef.current;
        if (!group) return;
        if (lastLight) {
          group.style.transform = "translate3d(0, 0, 0)";
          return;
        }
        const dx = (e.clientX / window.innerWidth - 0.5) * -14;
        const dy = (e.clientY / window.innerHeight - 0.5) * -10;
        group.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      };
      window.addEventListener("pointermove", onPointerMove, { passive: true });
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", computeScrollTarget);
      window.removeEventListener("resize", computeScrollTarget);
      if (onPointerMove) window.removeEventListener("pointermove", onPointerMove);
    };
  }, []);

  function handleSelectWay(index: number) {
    setActiveFinish(index);
    const storyEl = storyRef.current;
    if (!storyEl) return;
    const scrollable = Math.max(1, storyEl.offsetHeight - window.innerHeight);
    const targetTop = storyEl.offsetTop + scrollable * 0.93;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: targetTop, behavior: reduced ? "auto" : "smooth" });
  }

  function handleSwatchKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const nextIdx = (activeFinish + (event.key === "ArrowRight" ? 1 : FINISHES.length - 1)) % FINISHES.length;
    setActiveFinish(nextIdx);
  }

  function handleFillDemoSample() {
    const stamp = String(Date.now()).slice(-5);
    setProjectType("kitchen");
    setPropertyType("house");
    setBudget("$5,000–$15,000");
    setProjectTimeline("immediately");
    setZipCode("80102");
    lastLookedUpZipRef.current = "80102";
    setCity("Bennett, Colorado");
    setStateCode("CO");
    setFullName("Evelyn Brooks");
    setPhone("(512) 555-0196");
    setEmail(`evelyn.brooks.v2.${stamp}@example.com`);
    setProjectDescription(
      `[DEMO V2] Interested in ${FINISHES[activeFinish].name} kitchen cabinetry, honed travertine island, and warm recessed lighting.`,
    );
    setEmailConsent(false);
    setWhatsappOptIn(false);
    setFormMsg(null);
    setFormStep(4);
  }

  function handleStep1Next() {
    if (!projectType) {
      setFormMsg({ kind: "err", text: "Please select your project type." });
      return;
    }
    setFormMsg(null);
    setFormStep(2);
  }

  function handleStep2Next() {
    if (!budget) {
      setFormMsg({ kind: "err", text: "Please select an estimated project budget." });
      return;
    }
    if (!projectTimeline) {
      setFormMsg({ kind: "err", text: "Please choose when you would like to start." });
      return;
    }
    setFormMsg(null);
    setFormStep(3);
  }

  function handleZipNext() {
    if (!/^\d{5}(-\d{4})?$/.test(zipCode.trim())) {
      setFormMsg({ kind: "err", text: "Please enter a valid 5-digit US ZIP code." });
      return;
    }
    setFormMsg(null);
    setFormStep(4);
  }

  async function handleEstimateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;
    setFormMsg(null);

    if (!projectType) {
      setFormStep(1);
      setFormMsg({ kind: "err", text: "Please select your project type." });
      return;
    }
    if (!budget || !projectTimeline) {
      setFormStep(2);
      setFormMsg({ kind: "err", text: "Please choose your estimated budget and start timeline." });
      return;
    }
    if (!/^\d{5}(-\d{4})?$/.test(zipCode.trim())) {
      setFormStep(3);
      setFormMsg({ kind: "err", text: "Please enter a valid 5-digit US ZIP code." });
      return;
    }
    if (fullName.trim().length < 2) {
      setFormMsg({ kind: "err", text: "Please enter your full name." });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormMsg({ kind: "err", text: "Please enter a valid email address." });
      return;
    }
    const digits = phone.replace(/\D/g, "");
    if (!(digits.length === 10 || (digits.length === 11 && digits.startsWith("1")))) {
      setFormMsg({ kind: "err", text: "Please enter a valid 10-digit US phone number." });
      return;
    }
    if (!emailConsent) {
      setFormMsg({
        kind: "err",
        text: "Please tick the consent box so we can contact you about your request.",
      });
      return;
    }

    const parsedParts = city.trim().split(",").map((p) => p.trim()).filter(Boolean);
    const resolvedCity = parsedParts[0] || undefined;
    const resolvedState = stateCode || parsedParts[1] || undefined;

    const finalDescription =
      projectDescription.trim().length > 0
        ? projectDescription.trim()
        : `Free design consultation request (${FINISHES[activeFinish].name} finish, ${projectType}, ZIP ${zipCode.trim()}).`;

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const searchParams = new URLSearchParams(window.location.search);
      const resp = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantSlug: tenant.slug,
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          zipCode: zipCode.trim(),
          city: resolvedCity,
          state: resolvedState,
          projectType,
          propertyType,
          budget,
          projectTimeline,
          projectDescription: finalDescription,
          emailConsent,
          whatsappOptIn,
          companyWebsite,
          landingPageUrl: window.location.href,
          utmSource: searchParams.get("utm_source") || "v2_editorial",
          utmMedium: searchParams.get("utm_medium") || "website",
          utmCampaign: searchParams.get("utm_campaign") || `finish_${FINISHES[activeFinish].id}`,
          referrer: document.referrer || undefined,
        }),
      });

      const data = (await resp.json()) as {
        error?: string;
        leadId?: string;
        fullName?: string;
        bookingUrl?: string;
      };

      if (!resp.ok) {
        setFormMsg({
          kind: "err",
          text: data.error || `Could not submit your request. Call us at ${tenant.phone}.`,
        });
        submittingRef.current = false;
        setSubmitting(false);
        return;
      }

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
        // Ignore storage errors
      }

      const params = new URLSearchParams();
      if (data.leadId) params.set("leadId", data.leadId);
      if (data.fullName) params.set("name", data.fullName);
      router.push(`/thank-you?${params.toString()}`);
    } catch {
      setFormMsg({
        kind: "err",
        text: `Network error while sending your request. Call us at ${tenant.phone}.`,
      });
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div
      className={`v2-root ${isLightMode ? "v2-light" : ""} ${menuOpen ? "v2-menu-open" : ""}`}
    >
      <a className="v2-skip" href="#estimate">
        Skip to the estimate form
      </a>

      <header className={`v2-nav ${navSolid ? "solid" : ""}`}>
        <a href="#top" className="v2-logo" aria-label={`${tenant.name} Home`}>
          <span className="v2-logo-mark" aria-hidden="true" />
          <span>{brandShort}</span>
          <span className="v2-badge-v2">V2</span>
        </a>

        <nav className="v2-nav-links" id="v2-nav-links" aria-label="Main">
          <a href="#finishes" onClick={() => setMenuOpen(false)}>
            Finishes
          </a>
          <a href="#bath" onClick={() => setMenuOpen(false)}>
            Bathrooms
          </a>
          <a href="#process" onClick={() => setMenuOpen(false)}>
            Process
          </a>
          <a href="#area" onClick={() => setMenuOpen(false)}>
            Service area
          </a>
          <Link href="/" onClick={() => setMenuOpen(false)}>
            Version 1
          </Link>
          <Link href="/admin" onClick={() => setMenuOpen(false)}>
            Admin
          </Link>
          <a
            href={calBookingUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-cal-booking-cta="v2-header"
            onClick={() => setMenuOpen(false)}
          >
            Book call
          </a>
          <a href="#estimate" className="v2-btn v2-btn-sm" onClick={() => setMenuOpen(false)}>
            Free design visit
          </a>
        </nav>

        <a className="v2-nav-phone" href={`tel:${phoneHref}`}>
          {tenant.phone}
        </a>

        <button
          id="menu-btn"
          type="button"
          className="v2-menu-btn"
          aria-label="Menu"
          aria-expanded={menuOpen}
          aria-controls="v2-nav-links"
          onClick={() => setMenuOpen((prev) => !prev)}
        >
          <span />
          <span />
        </button>
      </header>

      {/* ═════════ Scroll story: the kitchen builds itself ═════════ */}
      <section ref={storyRef} id="story" className="v2-story" aria-label="A kitchen, built as you scroll">
        <div className="v2-stage" id="top">
          <div className="v2-frame" id="frame" ref={frameRef}>
            <div
              ref={parallaxGroupRef}
              style={{ position: "absolute", inset: 0, transition: "transform 0.35s ease-out" }}
            >
              <img
                className="v2-layer"
                alt="An empty sunlit room with a steel-framed garden window"
                src="/v2/img/k1-empty-2400.webp"
                srcSet="/v2/img/k1-empty-1280.webp 1280w, /v2/img/k1-empty-2400.webp 2400w"
                sizes="100vw"
                fetchPriority="high"
              />
              <img
                ref={layer1Ref}
                className="v2-layer v2-layer-reveal"
                alt="Plywood cabinet boxes installed along the back wall"
                src="/v2/img/k2-frame-2400.webp"
                srcSet="/v2/img/k2-frame-1280.webp 1280w, /v2/img/k2-frame-2400.webp 2400w"
                sizes="100vw"
              />
              <img
                ref={layer2Ref}
                className="v2-layer v2-layer-reveal"
                alt="Oak cabinet fronts, travertine backsplash and a built-in oven"
                src="/v2/img/k3-details-2400.webp"
                srcSet="/v2/img/k3-details-1280.webp 1280w, /v2/img/k3-details-2400.webp 2400w"
                sizes="100vw"
              />
              <img
                ref={layer3Ref}
                className="v2-layer v2-layer-reveal"
                alt="Finished oak kitchen with a travertine island, three stools and two pendant lights"
                src="/v2/img/k4-complete-2400.webp"
                srcSet="/v2/img/k4-complete-1280.webp 1280w, /v2/img/k4-complete-2400.webp 2400w"
                sizes="100vw"
              />

              {FINISHES.slice(1).map((finish, idx) => {
                const finishIndex = idx + 1;
                return (
                  <img
                    key={finish.id}
                    className={`v2-finish ${activeFinish === finishIndex ? "on" : ""}`}
                    alt={`The same kitchen in ${finish.name.toLowerCase()}`}
                    src={`/v2/img/${finish.img}-2400.webp`}
                    srcSet={`/v2/img/${finish.img}-1280.webp 1280w, /v2/img/${finish.img}-2400.webp 2400w`}
                    sizes="100vw"
                    loading="lazy"
                    decoding="async"
                  />
                );
              })}
            </div>
            <div ref={shadeRef} className="v2-shade" aria-hidden="true" />
          </div>

          <span className="v2-concept">
            {tenant.isDemo ? "Design concept · Demo mode" : "Design concept"}
          </span>

          <div className="v2-m-card" aria-hidden="true">
            {FINISHES.map((finish, idx) => (
              <img
                key={finish.id}
                src={`/v2/img/${finish.img}-1280.webp`}
                alt=""
                loading="lazy"
                className={activeFinish === idx ? "on" : ""}
              />
            ))}
          </div>

          <div className="v2-chapters">
            {CHAPTERS.map((ch, idx) => (
              <article
                key={ch.kicker}
                className={`v2-chapter ${ch.isLight ? "v2-chapter-light" : ""} ${
                  activeChapter === idx ? "on" : ""
                }`}
              >
                <p className="v2-kicker">{ch.kicker}</p>
                {idx === 0 ? (
                  <h1>
                    {ch.titleTop}
                    <br />
                    <em>{ch.titleEm}</em>
                  </h1>
                ) : (
                  <h2>
                    {ch.titleTop}
                    <br />
                    <em>{ch.titleEm}</em>
                  </h2>
                )}
                {ch.isLight ? (
                  <p className="v2-lede">
                    <strong>{FINISHES[activeFinish].name}</strong>. {FINISHES[activeFinish].note}
                  </p>
                ) : (
                  <p className="v2-lede">{ch.lede}</p>
                )}
              </article>
            ))}
          </div>

          <div
            className="v2-swatches"
            role="radiogroup"
            aria-label="Cabinet finish"
            onKeyDown={handleSwatchKeyDown}
          >
            {FINISHES.map((finish, idx) => (
              <button
                key={finish.id}
                type="button"
                className="v2-swatch"
                role="radio"
                aria-checked={activeFinish === idx}
                aria-label={finish.name}
                onClick={() => setActiveFinish(idx)}
              >
                <i style={{ background: finish.swatch }} />
                {finish.name}
              </button>
            ))}
          </div>

          <div className="v2-story-foot" aria-hidden="true">
            <span className="v2-scroll-hint">
              <i />
              Scroll to build
            </span>
            <span className="v2-ch-progress">
              <b>{String(activeChapter + 1).padStart(2, "0")}</b> / 05
              <span className="v2-ch-track">
                <span ref={barRef} className="v2-ch-bar" />
              </span>
            </span>
          </div>
        </div>
      </section>

      <main ref={contentRef} className="v2-content">
        {/* Room for real life */}
        <section className="v2-split v2-section" id="finishes">
          <figure className="v2-split-img">
            <img
              src="/v2/img/d-walnut-side-1400.webp"
              srcSet="/v2/img/d-walnut-side-800.webp 800w, /v2/img/d-walnut-side-1400.webp 1400w"
              sizes="(max-width: 900px) 100vw, 50vw"
              alt="A walnut kitchen with a travertine island, oak stools and a cup of coffee"
              loading="lazy"
            />
            <figcaption>Walnut and travertine. Design concept.</figcaption>
          </figure>
          <div className="v2-split-text">
            <h2 className="v2-display">
              Room for
              <br />
              <em>real life.</em>
            </h2>
            <p>
              Your kitchen has to hold Tuesday breakfast and Saturday dinner for twelve. We plan
              the island, the walkways and every drawer around the way your household actually
              moves.
            </p>
            <p>Then we show it to you in your materials, before a single cabinet is ordered.</p>
            <a className="v2-text-link" href="#estimate">
              Book a design visit
            </a>
          </div>
        </section>

        {/* One room, four ways */}
        <section className="v2-ways v2-section">
          <div className="v2-wrap">
            <h2 className="v2-display v2-center">
              One room.
              <br />
              <em>Four ways to live in it.</em>
            </h2>
            <div className="v2-ways-grid">
              {FINISHES.slice(0, 4).map((finish, idx) => (
                <button
                  key={finish.id}
                  type="button"
                  className="v2-way"
                  aria-label={`See the kitchen in ${finish.name.toLowerCase()}`}
                  onClick={() => handleSelectWay(idx)}
                >
                  <img src={`/v2/img/${finish.img}-1280.webp`} alt="" loading="lazy" />
                  <b>
                    <i style={{ background: finish.swatch }} />
                    {finish.name}
                  </b>
                  <span>{finish.note}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Craft */}
        <section className="v2-section">
          <div className="v2-wrap v2-craft-wrap">
            <div>
              <h2 className="v2-display">
                Built to be
                <br />
                <em>opened every day.</em>
              </h2>
              <dl className="v2-specs">
                <div>
                  <dt>Drawers</dt>
                  <dd>Solid oak boxes with dovetail joints and soft-close runners.</dd>
                </div>
                <div>
                  <dt>Stone</dt>
                  <dd>Honed travertine or quartz, cut to your walls and sealed on site.</dd>
                </div>
                <div>
                  <dt>Light</dt>
                  <dd>Under-cabinet LED on its own switch, warm white.</dd>
                </div>
                <div>
                  <dt>Hardware</dt>
                  <dd>Brushed brass taps and handleless fronts.</dd>
                </div>
              </dl>
            </div>
            <figure className="v2-craft-img">
              <img
                src="/v2/img/d-joinery-1400.webp"
                srcSet="/v2/img/d-joinery-800.webp 800w, /v2/img/d-joinery-1400.webp 1400w"
                sizes="(max-width: 900px) 100vw, 45vw"
                alt="An open oak drawer with dovetail joints under a travertine countertop"
                loading="lazy"
              />
            </figure>
          </div>
        </section>

        {/* Bathrooms */}
        <section className="v2-bath v2-section" id="bath">
          <div className="v2-wrap">
            <div className="v2-bath-head">
              <h2 className="v2-display">
                And the bathroom,
                <br />
                <em>in the same hand.</em>
              </h2>
              <p>
                The same stone, oak and brass, carried through vanities, walk-in showers and
                freestanding tubs.
              </p>
            </div>
            <div className="v2-bath-row" tabIndex={0} aria-label="Bathroom concepts">
              <figure>
                <img
                  src="/v2/img/b-vanity-1400.webp"
                  srcSet="/v2/img/b-vanity-800.webp 800w, /v2/img/b-vanity-1400.webp 1400w"
                  sizes="(max-width: 900px) 80vw, 33vw"
                  alt="A floating walnut vanity with a travertine basin and a round brass mirror"
                  loading="lazy"
                />
                <figcaption>Floating vanity</figcaption>
              </figure>
              <figure>
                <img
                  src="/v2/img/b-shower-1400.webp"
                  srcSet="/v2/img/b-shower-800.webp 800w, /v2/img/b-shower-1400.webp 1400w"
                  sizes="(max-width: 900px) 80vw, 33vw"
                  alt="A walk-in travertine shower with a brass rain head and a black steel screen"
                  loading="lazy"
                />
                <figcaption>Walk-in shower</figcaption>
              </figure>
              <figure>
                <img
                  src="/v2/img/b-tub-1400.webp"
                  srcSet="/v2/img/b-tub-800.webp 800w, /v2/img/b-tub-1400.webp 1400w"
                  sizes="(max-width: 900px) 80vw, 33vw"
                  alt="A freestanding travertine bathtub under a garden window"
                  loading="lazy"
                />
                <figcaption>Freestanding tub</figcaption>
              </figure>
            </div>
            <p className="v2-note">Images are design concepts, not completed client projects.</p>
          </div>
        </section>

        {/* Process */}
        <section className="v2-section" id="process">
          <div className="v2-wrap">
            <h2 className="v2-display">
              From empty room
              <br />
              <em>to first dinner.</em>
            </h2>
            <ol className="v2-steps">
              <li>
                <b>Design visit</b>
                <span>We measure the room and listen to how you use it.</span>
              </li>
              <li>
                <b>Plan and quote</b>
                <span>A drawn layout in your finishes, with a clear written estimate.</span>
              </li>
              <li>
                <b>Build</b>
                <span>One team handles demolition, cabinetry, stone, plumbing and light.</span>
              </li>
              <li>
                <b>Walkthrough</b>
                <span>We walk the finished room with you and fix any detail.</span>
              </li>
            </ol>
          </div>
        </section>

        {/* Service Area */}
        <section className="v2-area v2-section" id="area">
          <div className="v2-wrap v2-area-wrap">
            <div>
              <h2 className="v2-display">
                Serving {tenant.serviceArea.split(",")[0] || "Austin"}
                <br />
                <em>and nearby.</em>
              </h2>
              <p>
                Licensed and insured. Not sure if we cover your street? Call{" "}
                <a href={`tel:${phoneHref}`}>{tenant.phone}</a>.
              </p>
            </div>
            <ul className="v2-area-list">
              {SERVICE_AREAS.map((city) => (
                <li key={city}>{city}</li>
              ))}
            </ul>
          </div>
        </section>

        {/* Consultation Booking Section (Cal.com) */}
        <ConsultationBookingSection
          bookingUrl={calBookingUrl}
          tenantName={tenant.name}
          phone={tenant.phone}
          variant="v2"
        />

        {/* Free In-Home Design Visit Form + Nearby Reviews — Connected to PostgreSQL, Google Sheets, Zapier & Follow-Up Engine */}
        <section id="estimate" className="v2-estimate v2-section">
          <div className="v2-wrap v2-estimate-wrap">
            <div>
              <h2 className="v2-display">
                Free in-home
                <br />
                <em>design visit.</em>
              </h2>
              <p>
                Complete our short 4-step project questionnaire. Our team will review your project
                details and contact you shortly, or you can schedule a call directly.
              </p>

              <div className="v2-near-reviews">
                {V2_REVIEWS.map((rev) => (
                  <blockquote key={rev.author} className="v2-near-review">
                    <div className="v2-stars">★★★★★ 5.0</div>
                    <p>&ldquo;{rev.quote}&rdquo;</p>
                    <footer>
                      {rev.author} · {rev.project}
                      {tenant.isDemo ? " (Demo)" : ""}
                    </footer>
                  </blockquote>
                ))}
              </div>

              <p className="v2-contact">
                <a href={`tel:${phoneHref}`}>{tenant.phone}</a>
                <br />
                <span>{tenant.name}</span>
              </p>
            </div>

            <form
              id="v2-estimate-form"
              className="v2-form"
              onSubmit={handleEstimateSubmit}
              noValidate
            >
              {/* Anti-spam honeypot hidden from real users */}
              <div style={{ display: "none" }} aria-hidden="true">
                <label>
                  Company Website
                  <input
                    name="companyWebsite"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={companyWebsite}
                    onChange={(e) => setCompanyWebsite(e.target.value)}
                  />
                </label>
              </div>

              <div className="v2-step-head">
                <span>
                  Step {formStep} of 4 · {V2_STEP_TITLES[formStep - 1]}
                </span>
                {tenant.isDemo && (
                  <button
                    type="button"
                    className="v2-demo-fill"
                    onClick={handleFillDemoSample}
                  >
                    Demo: Fill Sample
                  </button>
                )}
              </div>
              <div className="v2-step-pills" aria-label="Form progress">
                {V2_STEP_TITLES.map((title, idx) => {
                  const num = (idx + 1) as 1 | 2 | 3 | 4;
                  const stateClass =
                    formStep === num ? "current" : formStep > num ? "done" : "";
                  return (
                    <button
                      key={title}
                      type="button"
                      disabled={formStep <= num}
                      className={`v2-step-pill ${stateClass}`}
                      onClick={() => {
                        if (num < formStep) {
                          setFormMsg(null);
                          setFormStep(num);
                        }
                      }}
                    >
                      <span>{num}</span> {title}
                    </button>
                  );
                })}
              </div>
              <div className="v2-step-bar">
                <span style={{ width: `${formStep * 25}%` }} />
              </div>

              {formStep === 1 && (
                <div className="v2-step-group">
                  <p className="v2-step-title">What type of project are you planning? *</p>
                  <div className="v2-choice-grid v2-choice-grid-2">
                    {V2_PROJECT_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        data-v2-project={opt.value}
                        aria-pressed={projectType === opt.value}
                        className={`v2-choice ${projectType === opt.value ? "on" : ""}`}
                        onClick={() => {
                          setProjectType(opt.value);
                          setFormMsg(null);
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <p className="v2-sub-label">What type of property do you own? *</p>
                  <div className="v2-choice-grid v2-choice-grid-3">
                    {V2_PROPERTY_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        data-v2-property={opt.value}
                        aria-pressed={propertyType === opt.value}
                        className={`v2-choice ${propertyType === opt.value ? "on" : ""}`}
                        onClick={() => {
                          setPropertyType(opt.value);
                          setFormMsg(null);
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="v2-form-actions">
                    <button type="button" className="v2-btn v2-btn-light" onClick={handleStep1Next}>
                      Continue &rarr;
                    </button>
                  </div>
                </div>
              )}

              {formStep === 2 && (
                <div className="v2-step-group">
                  <p className="v2-step-title">What is your estimated project budget? *</p>
                  <div className="v2-choice-grid v2-choice-grid-2">
                    {V2_BUDGET_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        data-v2-budget={opt.value}
                        aria-pressed={budget === opt.value}
                        className={`v2-choice ${budget === opt.value ? "on" : ""}`}
                        onClick={() => {
                          setBudget(opt.value);
                          setFormMsg(null);
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <p className="v2-sub-label">When would you like to start? *</p>
                  <div className="v2-choice-grid v2-choice-grid-2">
                    {V2_TIMELINE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        data-v2-timeline={opt.value}
                        aria-pressed={projectTimeline === opt.value}
                        className={`v2-choice ${projectTimeline === opt.value ? "on" : ""}`}
                        onClick={() => {
                          setProjectTimeline(opt.value);
                          setFormMsg(null);
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="v2-form-actions">
                    <button
                      type="button"
                      className="v2-step-back"
                      onClick={() => setFormStep(1)}
                    >
                      &larr; Back
                    </button>
                    <button type="button" className="v2-btn v2-btn-light" onClick={handleStep2Next}>
                      Continue &rarr;
                    </button>
                  </div>
                </div>
              )}

              {formStep === 3 && (
                <div className="v2-step-group">
                  <p className="v2-step-title">Where is your project located?</p>
                  <div className="v2-row">
                    <label>
                      ZIP Code *
                      <input
                        id="v2-zipCode"
                        name="zipCode"
                        inputMode="numeric"
                        maxLength={10}
                        autoComplete="postal-code"
                        required
                        placeholder="78704"
                        value={zipCode}
                        onChange={(e) => setZipCode(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleZipNext();
                          }
                        }}
                      />
                    </label>
                    <label>
                      City {zipLookupStatus === "loading" ? "(Looking up...)" : "(Auto-filled from ZIP, editable)"}
                      <input
                        id="v2-city"
                        name="city"
                        autoComplete="address-level2"
                        maxLength={80}
                        placeholder="Bennett, Colorado"
                        value={city}
                        onChange={(e) => {
                          setCity(e.target.value);
                          if (!e.target.value.includes(",")) setStateCode("");
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleZipNext();
                          }
                        }}
                      />
                    </label>
                  </div>
                  <div className="v2-form-actions">
                    <button
                      type="button"
                      className="v2-step-back"
                      onClick={() => setFormStep(2)}
                    >
                      &larr; Back
                    </button>
                    <button type="button" className="v2-btn v2-btn-light" onClick={handleZipNext}>
                      Continue &rarr;
                    </button>
                  </div>
                </div>
              )}

              {formStep === 4 && (
                <div className="v2-step-group">
                  <p className="v2-step-title">Contact information</p>
                  <label>
                    Full name *
                    <input
                      id="v2-fullName"
                      name="fullName"
                      autoComplete="name"
                      required
                      placeholder="Jordan Miller"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                    />
                  </label>

                  <div className="v2-row">
                    <label>
                      Email *
                      <input
                        id="v2-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        required
                        placeholder="jordan@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </label>
                    <label>
                      Phone *
                      <input
                        id="v2-phone"
                        name="phone"
                        type="tel"
                        autoComplete="tel"
                        inputMode="tel"
                        required
                        placeholder="(512) 555-0148"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                      />
                    </label>
                  </div>

                  <label className="v2-consent">
                    <input
                      id="v2-whatsappOptIn"
                      name="whatsappOptIn"
                      type="checkbox"
                      checked={whatsappOptIn}
                      onChange={(e) => setWhatsappOptIn(e.target.checked)}
                    />
                    <span>Message me on WhatsApp instead of text</span>
                  </label>

                  <label>
                    Additional project details (Optional)
                    <textarea
                      id="v2-projectDescription"
                      name="projectDescription"
                      rows={2}
                      placeholder={`Layout goals, finish (${FINISHES[activeFinish].name}), stone or lighting...`}
                      value={projectDescription}
                      onChange={(e) => setProjectDescription(e.target.value)}
                    />
                  </label>

                  <label className="v2-consent">
                    <input
                      id="v2-emailConsent"
                      type="checkbox"
                      required
                      checked={emailConsent}
                      onChange={(e) => {
                        setEmailConsent(e.target.checked);
                        if (e.target.checked) setFormMsg(null);
                      }}
                    />
                    <span>
                      I agree that {tenant.name} may contact me by phone, text, email or WhatsApp
                      about my request. Message and data rates may apply. Reply STOP to opt out. *
                    </span>
                  </label>

                  <div className="v2-form-actions">
                    <button
                      type="button"
                      className="v2-step-back"
                      onClick={() => setFormStep(3)}
                    >
                      &larr; Back
                    </button>
                    <button className="v2-btn v2-btn-light" type="submit" disabled={submitting}>
                      {submitting ? "Sending..." : "Request My Free Design Visit"}
                    </button>
                  </div>
                </div>
              )}

              {formMsg && (
                <p
                  className={`v2-form-msg ${formMsg.kind}`}
                  role={formMsg.kind === "err" ? "alert" : "status"}
                  aria-live="polite"
                >
                  {formMsg.text}
                </p>
              )}
            </form>
          </div>
        </section>
      </main>

      <footer className="v2-footer">
        <p className="v2-wordmark v2-wrap" aria-hidden="true">
          {brandShort}
        </p>
        <div className="v2-wrap v2-foot">
          <a href="#top" className="v2-logo">
            <span className="v2-logo-mark" aria-hidden="true" />
            <span>{tenant.name}</span>
          </a>
          <p>Kitchens and bathrooms, built around how you live.</p>
          <p>
            © {new Date().getFullYear()} {tenant.name} ·{" "}
            <Link href="/" style={{ textDecoration: "underline" }}>
              Version 1
            </Link>{" "}
            ·{" "}
            <Link href="/admin" style={{ textDecoration: "underline" }}>
              Admin Portal
            </Link>
          </p>
        </div>
      </footer>
    </div>
  );
}
