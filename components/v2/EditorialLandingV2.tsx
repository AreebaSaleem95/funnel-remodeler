"use client";
/* eslint-disable @next/next/no-img-element -- Pre-optimized responsive WebP srcSet layers with scroll-driven CSS masks */

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PublicTenantConfig } from "@/lib/tenant/resolver";
import {
  BUDGET_RANGES,
  PROJECT_TIMELINES,
  PROJECT_TYPES,
  PROPERTY_TYPE_LABELS,
  PROPERTY_TYPES,
  TIMELINE_LABELS,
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

  // Estimate Form State — wired directly to hardened POST /api/leads
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [zipCode, setZipCode] = useState("");
  const [projectType, setProjectType] = useState<(typeof PROJECT_TYPES)[number]>("kitchen");
  const [propertyType, setPropertyType] = useState<(typeof PROPERTY_TYPES)[number]>("single_family");
  const [budget, setBudget] = useState<(typeof BUDGET_RANGES)[number]>("$30,000–$50,000");
  const [projectTimeline, setProjectTimeline] =
    useState<(typeof PROJECT_TIMELINES)[number]>("1_3_months");
  const [projectDescription, setProjectDescription] = useState("");
  const [emailConsent, setEmailConsent] = useState(true);
  const [companyWebsite, setCompanyWebsite] = useState(""); // Anti-spam honeypot
  const [submitting, setSubmitting] = useState(false);
  const [formMsg, setFormMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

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
    setFullName("Evelyn Brooks");
    setPhone("(512) 555-0196");
    setEmail(`evelyn.brooks.v2.${stamp}@example.com`);
    setZipCode("78704");
    setProjectType("kitchen");
    setPropertyType("single_family");
    setBudget("$30,000–$50,000");
    setProjectTimeline("1_3_months");
    setProjectDescription(
      `[DEMO V2] Interested in ${FINISHES[activeFinish].name} kitchen cabinetry, honed travertine island, and updated recessed lighting.`,
    );
    setEmailConsent(true);
    setFormMsg(null);
  }

  async function handleEstimateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormMsg(null);

    if (fullName.trim().length < 2) {
      setFormMsg({ kind: "err", text: "Please enter your full name." });
      return;
    }
    const digits = phone.replace(/\D/g, "");
    if (!(digits.length === 10 || (digits.length === 11 && digits.startsWith("1")))) {
      setFormMsg({ kind: "err", text: "Please enter a valid 10-digit US phone number." });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormMsg({ kind: "err", text: "Please enter a valid email address." });
      return;
    }
    if (!/^\d{5}(-\d{4})?$/.test(zipCode.trim())) {
      setFormMsg({ kind: "err", text: "Please enter a valid 5-digit US ZIP code." });
      return;
    }

    const finalDescription =
      projectDescription.trim().length >= 10
        ? projectDescription.trim()
        : `Interested in ${FINISHES[activeFinish].name} finish for a ${projectType} remodeling project in ZIP ${zipCode.trim()}.`;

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
          projectType,
          propertyType,
          budget,
          projectTimeline,
          projectDescription: finalDescription,
          emailConsent,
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
        setSubmitting(false);
        return;
      }

      const params = new URLSearchParams();
      if (data.leadId) params.set("leadId", data.leadId);
      if (data.fullName) params.set("name", data.fullName);
      if (data.bookingUrl) params.set("bookingUrl", data.bookingUrl);
      router.push(`/thank-you?${params.toString()}`);
    } catch {
      setFormMsg({
        kind: "err",
        text: `Network error while sending your request. Call us at ${tenant.phone}.`,
      });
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
          <a href="#estimate" className="v2-btn v2-btn-sm" onClick={() => setMenuOpen(false)}>
            Free estimate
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

        {/* Estimate Form — Connected to PostgreSQL, Resend, Google Sheets, Zapier & Day 1/3/7 Engine */}
        <section id="estimate" className="v2-estimate v2-section">
          <div className="v2-wrap v2-estimate-wrap">
            <div>
              <h2 className="v2-display">
                Let&apos;s plan
                <br />
                <em>your room.</em>
              </h2>
              <p>
                Tell us a little about the project. You&apos;ll receive an immediate confirmation
                email with a direct consultation link, and our coordinator will follow up with you.
              </p>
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
              </div>

              <div className="v2-row">
                <label>
                  ZIP code *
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
                  />
                </label>
                <label>
                  Room *
                  <select
                    id="v2-projectType"
                    name="projectType"
                    value={projectType}
                    onChange={(e) =>
                      setProjectType(e.target.value as (typeof PROJECT_TYPES)[number])
                    }
                  >
                    <option value="kitchen">Kitchen</option>
                    <option value="bathroom">Bathroom</option>
                    <option value="both">Kitchen and bathroom</option>
                  </select>
                </label>
              </div>

              <div className="v2-row">
                <label>
                  Budget *
                  <select
                    id="v2-budget"
                    name="budget"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value as (typeof BUDGET_RANGES)[number])}
                  >
                    {BUDGET_RANGES.map((range) => (
                      <option key={range} value={range}>
                        {range}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  When *
                  <select
                    id="v2-projectTimeline"
                    name="projectTimeline"
                    value={projectTimeline}
                    onChange={(e) =>
                      setProjectTimeline(e.target.value as (typeof PROJECT_TIMELINES)[number])
                    }
                  >
                    {PROJECT_TIMELINES.map((tl) => (
                      <option key={tl} value={tl}>
                        {TIMELINE_LABELS[tl]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label>
                Property type
                <select
                  id="v2-propertyType"
                  name="propertyType"
                  value={propertyType}
                  onChange={(e) =>
                    setPropertyType(e.target.value as (typeof PROPERTY_TYPES)[number])
                  }
                >
                  {PROPERTY_TYPES.map((pt) => (
                    <option key={pt} value={pt}>
                      {PROPERTY_TYPE_LABELS[pt]}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Anything we should know?
                <textarea
                  id="v2-projectDescription"
                  name="projectDescription"
                  rows={3}
                  placeholder={`Tell us about layout goals, cabinetry finish (${FINISHES[activeFinish].name}), stone or lighting...`}
                  value={projectDescription}
                  onChange={(e) => setProjectDescription(e.target.value)}
                />
              </label>

              <label className="v2-consent">
                <input
                  id="v2-emailConsent"
                  type="checkbox"
                  checked={emailConsent}
                  onChange={(e) => setEmailConsent(e.target.checked)}
                />
                <span>
                  I agree to receive my quote confirmation and helpful project follow-up emails from{" "}
                  {tenant.name}. You can unsubscribe in one click at any time.
                </span>
              </label>

              <div className="v2-form-actions">
                <button className="v2-btn v2-btn-light" type="submit" disabled={submitting}>
                  {submitting ? "Sending..." : "Request my free estimate"}
                </button>
                {tenant.isDemo && (
                  <button
                    type="button"
                    className="v2-demo-fill"
                    onClick={handleFillDemoSample}
                  >
                    Demo: Fill Sample Homeowner
                  </button>
                )}
              </div>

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
