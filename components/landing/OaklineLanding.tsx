"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { QuoteModal } from "@/components/quote-form/QuoteModal";
import { isExternalBookingUrl, resolveConsultationBookingUrl } from "@/lib/booking-url";
import {
  COUNTERTOPS,
  DEFAULT_DESIGN,
  EXTRAS,
  FINISHES,
  KITCHEN_STYLES,
  LAYOUTS,
  RUN_CONFIG,
  buildPlanSummaryText,
  describeDesign,
  estimateRange,
  findById,
  formatUsd,
  type CountertopOption,
  type ExtraOption,
  type FinishOption,
  type KitchenDesignState,
  type KitchenStyleCard,
  type LayoutOption,
} from "@/lib/designer/config";
import type { MountedKitchen3D } from "@/lib/designer/kitchen3d";
import type { PublicTenantConfig } from "@/lib/tenant/resolver";

interface OaklineLandingProps {
  tenant: PublicTenantConfig;
}

const ROTATING_WORDS = ["cook.", "host.", "live.", "unwind."];

const STORY_CHAPTERS = [
  {
    kicker: "01 / The empty room",
    body: "It starts with an empty room and the way you picture living in it.",
  },
  {
    kicker: "02 / The plan",
    body: "Tall storage and base cabinets go in first, laid out around how you cook.",
  },
  {
    kicker: "03 / The details",
    body: "Oak fronts, travertine, a built-in oven and a line of warm light.",
  },
  {
    kicker: "04 / The kitchen",
    body: "The room is ready. How it looks and feels is up to you.",
  },
  {
    kicker: "05 / Make it yours",
    body: "Pick a finish to see the same room in it.",
  },
];

const BELT_ROW_ONE = [
  "Custom cabinetry",
  "3D kitchen designer",
  "Made to measure",
  "Stone countertops",
  "Under-cabinet lighting",
  "Instant price guide",
];

const BELT_ROW_TWO = [
  "Travertine & quartz",
  "Kitchen islands",
  "Walk-in pantries",
  "Soft-close drawers",
  "Walk-in showers",
  "Brushed brass",
];

const SERVICES = [
  {
    num: "01",
    title: "Full kitchen remodels",
    body: "Layout, cabinetry, stone, plumbing and light, run by one team from first measure to handover.",
    tags: ["Layout", "Demolition", "Project management"],
    href: "#designer",
    cta: "Try it in 3D",
  },
  {
    num: "02",
    title: "Custom cabinetry",
    body: "Made-to-measure fronts in oak, walnut or painted finishes, with soft-close drawers inside.",
    tags: ["Oak", "Walnut", "Painted"],
    href: "#finishes",
    cta: "See the finishes",
  },
  {
    num: "03",
    title: "Stone countertops",
    body: "Quartz, travertine, marble or porcelain, cut to your walls and sealed on site.",
    tags: ["Quartz", "Travertine", "Marble"],
    href: "#estimate",
    cta: "Price a countertop",
  },
  {
    num: "04",
    title: "Kitchen islands",
    body: "Seating, storage and prep space in one piece, planned around the walkways you use most.",
    tags: ["Seating", "Storage", "Pendant lights"],
    href: "#designer",
    cta: "Add an island in 3D",
  },
  {
    num: "05",
    title: "Pantries & storage",
    body: "Tall pantries, drawer organisers and hidden appliance garages that keep the counters clear.",
    tags: ["Tall pantry", "Organisers"],
    href: "#estimate",
    cta: "Price a pantry",
  },
  {
    num: "06",
    title: "Bathroom remodels",
    body: "The same stone, oak and brass, carried through vanities, walk-in showers and freestanding tubs.",
    tags: ["Vanities", "Showers", "Tubs"],
    href: "#bath",
    cta: "See bathrooms",
  },
];

const BATH_CONCEPTS = [
  {
    title: "Floating vanity",
    img: "b-vanity",
    alt: "A floating walnut vanity with a travertine basin and a round brass mirror",
  },
  {
    title: "Walk-in shower",
    img: "b-shower",
    alt: "A walk-in travertine shower with a brass rain head and a black steel screen",
  },
  {
    title: "Freestanding tub",
    img: "b-tub",
    alt: "A freestanding travertine bathtub under a garden window",
  },
];

const HOMEOWNER_REVIEWS = [
  {
    quote:
      "The in-home design visit gave us exact layout drawings, real finish samples, and a clear line-item proposal before demolition ever started.",
    author: "Rachel & Daniel K.",
    project: "Full Kitchen Remodel",
  },
  {
    quote:
      "They called back within minutes, measured our bathroom the next afternoon, and kept tiling, plumbing, and glass installation right on schedule.",
    author: "Thomas W.",
    project: "Primary Bathroom Renovation",
  },
  {
    quote:
      "Trying finishes in 3D made picking walnut and travertine effortless. No high-pressure pitch — just clear numbers and clean workmanship.",
    author: "Elena M.",
    project: "Kitchen Island & Cabinetry",
  },
];

const SERVICE_CITIES = [
  "Austin",
  "Round Rock",
  "Cedar Park",
  "Georgetown",
  "Pflugerville",
  "Lakeway",
];

function formatTelHref(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return "tel:+15125550194";
  if (digits.length === 11 && digits.startsWith("1")) return `tel:+${digits}`;
  return `tel:+1${digits}`;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function OaklineLanding({ tenant }: OaklineLandingProps) {
  const [design, setDesign] = useState<KitchenDesignState>(DEFAULT_DESIGN);
  const designRef = useRef<KitchenDesignState>(design);
  designRef.current = design;

  const [wordIndex, setWordIndex] = useState(0);
  const [wordPhase, setWordPhase] = useState<"in" | "out">("in");
  const [activeChapter, setActiveChapter] = useState(0);
  const [storyProgress, setStoryProgress] = useState(0);
  const [headerSolid, setHeaderSolid] = useState(false);
  const [showDock, setShowDock] = useState(false);

  // Finish carousel state
  const [carouselIndex, setCarouselIndex] = useState(0);

  // 3D Designer state
  const [plannerStep, setPlannerStep] = useState(0);
  const [webglReady, setWebglReady] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const kitchenHostRef = useRef<HTMLDivElement>(null);
  const kitchen3DRef = useRef<MountedKitchen3D | null>(null);

  // Rail scroll controls
  const servicesRailRef = useRef<HTMLUListElement>(null);
  const [railRatio, setRailRatio] = useState(0.08);
  const [railAtStart, setRailAtStart] = useState(true);
  const [railAtEnd, setRailAtEnd] = useState(false);

  // Scroll & layout refs
  const rootRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const storyRef = useRef<HTMLElement>(null);
  const layerRefs = useRef<Array<HTMLImageElement | null>>([]);
  const processSectionRef = useRef<HTMLElement>(null);
  const processPathRef = useRef<SVGPathElement>(null);

  // Dialog states
  const menuDialogRef = useRef<HTMLDialogElement>(null);
  const detailDialogRef = useRef<HTMLDialogElement>(null);
  const [activeStyle, setActiveStyle] = useState<KitchenStyleCard | null>(null);

  // Quote modal state
  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [quoteModalKey, setQuoteModalKey] = useState(0);
  const [quotePlanSummary, setQuotePlanSummary] = useState<string | undefined>(undefined);

  const calBookingUrl = useMemo(
    () => resolveConsultationBookingUrl(tenant.bookingUrl),
    [tenant.bookingUrl],
  );
  const externalBooking = isExternalBookingUrl(calBookingUrl);
  const telHref = useMemo(() => formatTelHref(tenant.phone), [tenant.phone]);
  const serviceAreaLabel = tenant.serviceArea || "Austin, TX";

  const activeFinish = useMemo(() => findById(FINISHES, design.finish), [design.finish]);
  const planDescription = useMemo(() => describeDesign(design), [design]);
  const priceRange = useMemo(() => estimateRange(design), [design]);
  const formattedRange = `${formatUsd(priceRange.low)} to ${formatUsd(priceRange.high)}`;

  const openQuoteModal = useCallback((includePlan = false) => {
    setQuotePlanSummary(includePlan ? buildPlanSummaryText(designRef.current) : undefined);
    setQuoteModalKey((k) => k + 1);
    setQuoteModalOpen(true);
  }, []);

  const closeQuoteModal = useCallback(() => {
    setQuoteModalOpen(false);
  }, []);

  const updateDesign = useCallback((patch: Partial<KitchenDesignState>) => {
    setDesign((prev) => ({ ...prev, ...patch }));
  }, []);

  const toggleExtra = useCallback((id: ExtraOption["id"]) => {
    setDesign((prev) => {
      const exists = prev.extras.includes(id);
      return {
        ...prev,
        extras: exists ? prev.extras.filter((item) => item !== id) : [...prev.extras, id],
      };
    });
  }, []);

  const goToDesignerWithFinish = useCallback(
    (finishId: FinishOption["id"]) => {
      updateDesign({ finish: finishId });
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      document
        .getElementById("designer")
        ?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
    },
    [updateDesign],
  );

  // 0. Measure fixed header height dynamically into --header-h so hero & anchors never overlap on any device
  useEffect(() => {
    const header = headerRef.current;
    const root = rootRef.current;
    if (!header || !root) return;

    const syncHeaderHeight = () => {
      const h = Math.ceil(header.getBoundingClientRect().height);
      if (h > 0) {
        root.style.setProperty("--header-h", `${h}px`);
      }
    };

    syncHeaderHeight();
    const ro = new ResizeObserver(syncHeaderHeight);
    ro.observe(header);
    window.addEventListener("resize", syncHeaderHeight);

    return () => {
      ro.disconnect();
      window.removeEventListener("resize", syncHeaderHeight);
    };
  }, []);

  // 1. Scroll story progress & layer opacity (NaN-guarded)
  useEffect(() => {
    const story = storyRef.current;
    if (!story) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const chapterCount = STORY_CHAPTERS.length;
    const chapterLength = 1 / chapterCount;

    const renderProgress = (progress: number) => {
      layerRefs.current.forEach((img, index) => {
        if (!img || index === 0) return;
        const opacity = clamp01(
          (progress - (index - 0.5) * chapterLength) / (chapterLength / 2),
        );
        img.style.opacity = opacity.toFixed(3);
      });
      setActiveChapter(Math.min(chapterCount - 1, Math.floor(progress / chapterLength)));
      setStoryProgress(progress);
    };

    if (reduceMotion) {
      renderProgress(1);
      return;
    }

    let frameId = 0;
    let queued = false;

    const onScroll = () => {
      if (queued) return;
      queued = true;
      frameId = window.requestAnimationFrame(() => {
        queued = false;
        const rect = story.getBoundingClientRect();
        const travel = Math.max(1, story.offsetHeight - window.innerHeight);
        renderProgress(clamp01(-rect.top / travel));
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    onScroll();

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frameId) window.cancelAnimationFrame(frameId);
    };
  }, []);

  // 2. Rotating headline word
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let swapTimer: ReturnType<typeof setTimeout> | null = null;
    const interval = setInterval(() => {
      setWordPhase("out");
      swapTimer = setTimeout(() => {
        setWordIndex((idx) => (idx + 1) % ROTATING_WORDS.length);
        setWordPhase("in");
      }, 200);
    }, 2600);

    return () => {
      clearInterval(interval);
      if (swapTimer) clearTimeout(swapTimer);
    };
  }, []);

  // 3. Header solid + sticky dock visibility
  useEffect(() => {
    const story = storyRef.current;
    if (!story) return;

    let pastStory = false;
    const quietSet = new Set<Element>();

    const sync = () => {
      setHeaderSolid(pastStory);
      setShowDock(pastStory && quietSet.size === 0);
    };

    const storyObserver = new IntersectionObserver(
      ([entry]) => {
        pastStory = !entry.isIntersecting && entry.boundingClientRect.top < 0;
        sync();
      },
      { rootMargin: "-64px 0px 0px 0px" },
    );
    storyObserver.observe(story);

    const quietObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) quietSet.add(entry.target);
          else quietSet.delete(entry.target);
        });
        sync();
      },
      { rootMargin: "-30% 0px -30% 0px" },
    );

    ["designer", "estimate", "contact"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) quietObserver.observe(el);
    });

    return () => {
      storyObserver.disconnect();
      quietObserver.disconnect();
    };
  }, []);

  // 4. Reveal & animated counters
  useEffect(() => {
    const revealItems = Array.from(document.querySelectorAll<HTMLElement>(".reveal"));
    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.setAttribute("data-shown", "");
          revealObserver.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    revealItems.forEach((item) => revealObserver.observe(item));

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const counterItems = Array.from(document.querySelectorAll<HTMLElement>("[data-count-to]"));
    let counterObserver: IntersectionObserver | null = null;
    const animFrames = new Set<number>();

    if (!reduceMotion && counterItems.length > 0) {
      counterObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const target = entry.target as HTMLElement;
            counterObserver?.unobserve(target);
            const end = Number(target.dataset.countTo || "0");
            const start = performance.now();
            const tick = (now: number) => {
              const t = Math.min(1, (now - start) / 1200);
              target.textContent = String(Math.round(end * (1 - (1 - t) ** 3)));
              if (t < 1) {
                const fid = window.requestAnimationFrame(tick);
                animFrames.add(fid);
              }
            };
            const fid = window.requestAnimationFrame(tick);
            animFrames.add(fid);
          });
        },
        { threshold: 0.6 },
      );

      counterItems.forEach((el) => {
        el.textContent = "0";
        counterObserver?.observe(el);
      });
    }

    return () => {
      revealObserver.disconnect();
      counterObserver?.disconnect();
      animFrames.forEach((fid) => window.cancelAnimationFrame(fid));
    };
  }, []);

  // 5. Services rail progress sync
  useEffect(() => {
    const rail = servicesRailRef.current;
    if (!rail) return;

    const syncRail = () => {
      const max = rail.scrollWidth - rail.clientWidth;
      const ratio = max > 0 ? rail.scrollLeft / max : 1;
      setRailRatio(Math.max(0.08, ratio));
      setRailAtStart(rail.scrollLeft <= 2);
      setRailAtEnd(rail.scrollLeft >= max - 2);
    };

    rail.addEventListener("scroll", syncRail, { passive: true });
    window.addEventListener("resize", syncRail);
    syncRail();

    return () => {
      rail.removeEventListener("scroll", syncRail);
      window.removeEventListener("resize", syncRail);
    };
  }, []);

  // 6. Lazy-mount 3D kitchen designer with full cleanup
  useEffect(() => {
    const host = kitchenHostRef.current;
    if (!host) return;

    let cancelled = false;
    const observer = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        try {
          const { mountKitchen3D } = await import("@/lib/designer/kitchen3d");
          if (cancelled || !kitchenHostRef.current) return;
          const mounted = await mountKitchen3D(kitchenHostRef.current, designRef.current);
          if (cancelled) {
            mounted.dispose();
            return;
          }
          kitchen3DRef.current = mounted;
          setWebglReady(true);
        } catch {
          if (!cancelled) {
            setWebglFailed(true);
          }
        }
      },
      { rootMargin: "400px 0px" },
    );

    observer.observe(host);

    return () => {
      cancelled = true;
      observer.disconnect();
      kitchen3DRef.current?.dispose();
      kitchen3DRef.current = null;
    };
  }, []);

  // Push design changes into mounted 3D view
  useEffect(() => {
    kitchen3DRef.current?.update(design);
  }, [design]);

  // 7. Process SVG path scroll draw
  useEffect(() => {
    const path = processPathRef.current;
    const section = processSectionRef.current;
    if (!path || !section) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    path.style.strokeDasharray = "1";
    path.style.strokeDashoffset = "1";

    let frameId = 0;
    const draw = () => {
      const box = section.getBoundingClientRect();
      const denom = Math.max(1, box.height + window.innerHeight * 0.4);
      const progress = clamp01((window.innerHeight - box.top) / denom);
      path.style.strokeDashoffset = String(1 - progress);
    };

    const onScroll = () => {
      frameId = window.requestAnimationFrame(draw);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    draw();

    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frameId) window.cancelAnimationFrame(frameId);
    };
  }, []);

  // Sync style detail dialog open/close
  useEffect(() => {
    const dialog = detailDialogRef.current;
    if (!dialog) return;
    if (activeStyle) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [activeStyle]);

  const scrollServicesRail = (direction: -1 | 1) => {
    const rail = servicesRailRef.current;
    if (!rail || !rail.firstElementChild) return;
    const step = rail.firstElementChild.getBoundingClientRect().width + 20;
    rail.scrollBy({ left: direction * step, behavior: "smooth" });
  };

  const handleSaveEstimatePng = () => {
    const plan = describeDesign(design);
    const { low, high } = estimateRange(design);
    const width = 1080;
    const height = 1350;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const pad = 90;
    ctx.fillStyle = "#f1ebe3";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#231d18";
    ctx.font = "56px 'Instrument Serif', serif";
    ctx.fillText(tenant.name, pad, 150);
    ctx.fillStyle = "#5d5248";
    ctx.font = "500 30px Inter, sans-serif";
    ctx.fillText("Kitchen price guide", pad, 205);

    const rows: Array<[string, string]> = [
      ["Layout", plan.layout],
      ["Cabinets", plan.finish],
      ["Countertop", plan.countertop],
      ["Size", plan.run],
      ["Extras", plan.extras],
    ];
    let y = 330;
    rows.forEach(([term, value]) => {
      ctx.fillStyle = "#5d5248";
      ctx.font = "400 30px Inter, sans-serif";
      ctx.fillText(term, pad, y);
      ctx.fillStyle = "#231d18";
      ctx.font = "500 32px Inter, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(value, width - pad, y, width - pad * 2 - 260);
      ctx.textAlign = "left";
      ctx.fillStyle = "rgba(35,29,24,.14)";
      ctx.fillRect(pad, y + 30, width - pad * 2, 2);
      y += 100;
    });

    ctx.fillStyle = "#231d18";
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(pad, y + 20, width - pad * 2, 260, 40);
    } else {
      ctx.rect(pad, y + 20, width - pad * 2, 260);
    }
    ctx.fill();
    ctx.fillStyle = "#d8c8b2";
    ctx.font = "400 30px Inter, sans-serif";
    ctx.fillText("Indicative range", pad + 50, y + 95);
    ctx.fillStyle = "#f1ebe3";
    ctx.font = "84px 'Instrument Serif', serif";
    ctx.fillText(`${formatUsd(low)} to ${formatUsd(high)}`, pad + 50, y + 200, width - pad * 2 - 100);

    ctx.fillStyle = "#5d5248";
    ctx.font = "400 26px Inter, sans-serif";
    const date = new Date().toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    ctx.fillText(
      `Saved ${date}. Indicative guide: your written proposal follows a free in-home design visit.`,
      pad,
      height - 150,
      width - pad * 2,
    );
    ctx.fillText(`${tenant.phone} · ${serviceAreaLabel}`, pad, height - 100);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "oakline-kitchen-estimate.png";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "image/png");
  };

  const carouselFinish = FINISHES[carouselIndex];

  return (
    <div
      ref={rootRef}
      style={
        {
          "--header-h": tenant.isDemo ? "6.75rem" : "4.75rem",
        } as React.CSSProperties
      }
      className="bg-linen font-sans text-espresso antialiased"
    >
      <a
        href="#main"
        className="sr-only z-60 rounded-lg bg-espresso px-4 py-2.5 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>

      {/* Header: transparent over the scroll story, solid after it */}
      <header
        ref={headerRef}
        data-header
        data-solid={headerSolid ? "" : undefined}
        className="group/header fixed inset-x-0 top-0 z-40 pt-[env(safe-area-inset-top)] text-white transition-colors duration-300 data-solid:bg-linen/95 data-solid:text-espresso data-solid:shadow-[0_1px_0_var(--color-line)] data-solid:backdrop-blur-md"
      >
        {tenant.isDemo && (
          <div className="bg-espresso/95 px-4 py-1 text-center text-[11px] leading-snug tracking-wide text-travertine sm:py-1.5 sm:text-xs">
            DEMO SHOWCASE · {tenant.name} (fictional contractor by Eta Logics)
          </div>
        )}
        <div className="mx-auto flex max-w-screen-2xl items-center gap-4 px-page py-3 sm:gap-5 sm:py-3.5">
          <a
            href="#top"
            className="flex shrink-0 items-center gap-2.5 font-serif text-2xl leading-none whitespace-nowrap no-underline"
          >
            <span
              aria-hidden="true"
              className="h-6 w-5 shrink-0 rounded-t-[10px] rounded-b-[2px] border-[1.5px] border-current"
            />
            Oakline
          </a>

          <nav aria-label="Main" className="ml-auto hidden lg:block">
            <ul className="flex items-center gap-6 text-sm font-medium xl:gap-7">
              <li>
                <a className="nav-link whitespace-nowrap" href="#designer">
                  3D designer
                </a>
              </li>
              <li>
                <a className="nav-link whitespace-nowrap" href="#estimate">
                  Price guide
                </a>
              </li>
              <li>
                <a className="nav-link whitespace-nowrap" href="#finishes">
                  Finishes
                </a>
              </li>
              <li>
                <a className="nav-link whitespace-nowrap" href="#process">
                  Process
                </a>
              </li>
              <li>
                <a className="nav-link whitespace-nowrap" href="#faq">
                  FAQ
                </a>
              </li>
            </ul>
          </nav>

          <a href={telHref} className="hidden shrink-0 text-sm font-medium whitespace-nowrap xl:inline">
            {tenant.phone}
          </a>

          {externalBooking ? (
            <a
              href={calBookingUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-cal-booking-cta="header"
              className="hidden shrink-0 text-sm font-medium whitespace-nowrap underline-offset-4 hover:underline md:inline"
            >
              Book visit
            </a>
          ) : (
            <Link
              href={calBookingUrl}
              data-cal-booking-cta="header"
              className="hidden shrink-0 text-sm font-medium whitespace-nowrap underline-offset-4 hover:underline md:inline"
            >
              Book visit
            </Link>
          )}

          <button
            type="button"
            onClick={() => openQuoteModal(false)}
            data-open-quote
            className="btn btn-primary ml-auto hidden shrink-0 sm:inline-flex lg:ml-0"
          >
            Get a quote
          </button>

          <button
            type="button"
            onClick={() => menuDialogRef.current?.showModal()}
            data-open-menu
            className="btn btn-icon ml-auto shrink-0 sm:ml-0 lg:hidden"
            aria-haspopup="dialog"
            aria-controls="menu"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            >
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
            <span className="sr-only">Open menu</span>
          </button>
        </div>
      </header>

      {/* 1. Scroll story: the kitchen is built as you scroll */}
      <section
        id="top"
        ref={storyRef}
        data-story
        aria-label="A kitchen, built as you scroll"
        className="relative h-[300vh] bg-espresso md:h-[420vh] motion-reduce:h-svh"
      >
        <div className="sticky top-0 h-svh overflow-hidden">
          <div className="story-frame" data-story-frame>
            <img
              ref={(el) => {
                layerRefs.current[0] = el;
              }}
              data-layer="0"
              src="/v2/img/k1-empty-1280.webp"
              srcSet="/v2/img/k1-empty-1280.webp 1280w, /v2/img/k1-empty-2400.webp 2400w"
              sizes="(min-width: 48rem) 100vw, 92vw"
              alt=""
              className="story-layer opacity-100"
            />
            <img
              ref={(el) => {
                layerRefs.current[1] = el;
              }}
              data-layer="1"
              src="/v2/img/k2-frame-1280.webp"
              srcSet="/v2/img/k2-frame-1280.webp 1280w, /v2/img/k2-frame-2400.webp 2400w"
              sizes="(min-width: 48rem) 100vw, 92vw"
              alt=""
              className="story-layer"
            />
            <img
              ref={(el) => {
                layerRefs.current[2] = el;
              }}
              data-layer="2"
              src="/v2/img/k3-details-1280.webp"
              srcSet="/v2/img/k3-details-1280.webp 1280w, /v2/img/k3-details-2400.webp 2400w"
              sizes="(min-width: 48rem) 100vw, 92vw"
              alt=""
              className="story-layer"
            />
            <img
              ref={(el) => {
                layerRefs.current[3] = el;
              }}
              data-layer="3"
              data-final-image
              src={`/v2/img/${activeFinish.img}-1280.webp`}
              srcSet={`/v2/img/${activeFinish.img}-1280.webp 1280w, /v2/img/${activeFinish.img}-2400.webp 2400w`}
              sizes="(min-width: 48rem) 100vw, 92vw"
              alt={`The finished kitchen in ${activeFinish.name.toLowerCase()}. ${activeFinish.note}`}
              className="story-layer"
            />
          </div>

          <div
            aria-hidden="true"
            className="absolute inset-0 hidden bg-[linear-gradient(to_top,rgb(35_29_24/.78),rgb(35_29_24/.1)_55%,rgb(35_29_24/.35))] md:block"
          />

          <div className="story-content relative mx-auto flex h-full max-w-screen-2xl flex-col justify-between gap-5 px-page pb-8 text-white sm:pb-14">
            <ol data-chapters className="grid w-full md:ml-auto md:max-w-sm">
              {STORY_CHAPTERS.map((chapter, idx) => (
                <li
                  key={chapter.kicker}
                  data-chapter
                  className="chapter glass"
                  aria-current={activeChapter === idx ? "step" : undefined}
                >
                  <p className="kicker text-white/75">{chapter.kicker}</p>
                  <p className="mt-1" id={idx === 4 ? "hero-finish-label" : undefined}>
                    {chapter.body}
                  </p>
                  {idx === 4 && (
                    <div
                      className="mt-3 flex flex-wrap gap-2"
                      role="group"
                      aria-labelledby="hero-finish-label"
                      data-hero-swatches
                    >
                      {FINISHES.map((finish) => (
                        <button
                          key={finish.id}
                          type="button"
                          className="swatch"
                          style={{ background: finish.swatch }}
                          aria-label={finish.name}
                          aria-pressed={design.finish === finish.id}
                          onClick={() => updateDesign({ finish: finish.id })}
                        />
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ol>

            <div className="max-w-3xl">
              <p className="kicker hidden text-white/80 sm:block">
                Free in-home design visit · <span data-service-area>{serviceAreaLabel}</span>
              </p>
              <h1 className="font-serif text-[clamp(2.25rem,7vw,6rem)] leading-[0.95] text-balance sm:mt-3">
                A kitchen built around how you{" "}
                <span className="sr-only">cook, host and live.</span>
                <em
                  aria-hidden="true"
                  className={`relative inline-block min-w-[4ch] text-travertine transition-all duration-200 ${
                    wordPhase === "out" ? "translate-y-[0.2em] opacity-0" : "translate-y-0 opacity-100"
                  }`}
                >
                  {ROTATING_WORDS[wordIndex]}
                </em>
              </h1>
              <div className="mt-6 grid grid-cols-2 gap-3 sm:mt-7 sm:flex">
                <button
                  type="button"
                  onClick={() => openQuoteModal(false)}
                  data-open-quote
                  className="btn btn-light"
                >
                  Get a quote
                </button>
                <a href="#designer" className="btn btn-outline-light">
                  Design in 3D
                </a>
              </div>
              <div
                className="mt-8 hidden items-center gap-3 text-xs font-medium tracking-wide text-white/75 uppercase md:flex motion-reduce:hidden"
                aria-hidden="true"
              >
                <span>Scroll to build</span>
                <span className="h-px w-28 bg-white/25">
                  <span
                    data-story-bar
                    style={{ transform: `scaleX(${storyProgress.toFixed(3)})` }}
                    className="block h-px w-full origin-left bg-white"
                  />
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <main id="main">
        {/* 2. Moving belts of what we do */}
        <section
          aria-label="What we work with"
          className="overflow-hidden border-b border-line bg-linen-2 py-5"
        >
          <div className="belt" data-belt>
            <ul className="belt-track">
              {BELT_ROW_ONE.map((label) => (
                <li key={label} className="pill">
                  {label}
                </li>
              ))}
            </ul>
            <ul className="belt-track" aria-hidden="true">
              {BELT_ROW_ONE.map((label) => (
                <li key={`${label}-dup`} className="pill">
                  {label}
                </li>
              ))}
            </ul>
          </div>
          <div className="belt mt-3" data-belt data-reverse>
            <ul className="belt-track">
              {BELT_ROW_TWO.map((label) => (
                <li key={label} className="pill">
                  {label}
                </li>
              ))}
            </ul>
            <ul className="belt-track" aria-hidden="true">
              {BELT_ROW_TWO.map((label) => (
                <li key={`${label}-dup`} className="pill">
                  {label}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 3. Intro and numbers from the designer */}
        <section className="section">
          <div className="wrap grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
            <figure className="reveal">
              <img
                src="/v2/img/d-walnut-side-800.webp"
                srcSet="/v2/img/d-walnut-side-800.webp 800w, /v2/img/d-walnut-side-1400.webp 1400w"
                sizes="(min-width: 1024px) 45vw, 100vw"
                width={1400}
                height={1751}
                loading="lazy"
                alt="A walnut kitchen with a travertine island, oak stools and a cup of coffee"
                className="mx-auto aspect-[4/5] w-full max-w-sm rounded-3xl object-cover lg:max-w-none"
              />
              <figcaption className="mt-3 text-sm text-ink-soft">
                Walnut and travertine. Design concept.
              </figcaption>
            </figure>

            <div className="reveal">
              <h2 className="display">
                Room for <em>real life.</em>
              </h2>
              <p className="mt-6 max-w-prose text-lg text-ink-soft">
                Your kitchen has to hold Tuesday breakfast and Saturday dinner for twelve. We plan
                the island, the walkways and every drawer around the way your household moves.
              </p>
              <p className="mt-4 max-w-prose text-lg text-ink-soft">
                Then we show it to you in your materials during a free in-home design visit, before
                a single cabinet is ordered.
              </p>
              <dl className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
                <div className="stat">
                  <dt className="stat-label">Kitchen layouts</dt>
                  <dd className="stat-value" data-count-to="4">
                    4
                  </dd>
                </div>
                <div className="stat">
                  <dt className="stat-label">Cabinet finishes</dt>
                  <dd className="stat-value" data-count-to="5">
                    5
                  </dd>
                </div>
                <div className="stat">
                  <dt className="stat-label">Countertop stones</dt>
                  <dd className="stat-value" data-count-to="4">
                    4
                  </dd>
                </div>
                <div className="stat">
                  <dt className="stat-label">Combinations to try</dt>
                  <dd className="stat-value" data-count-to="80">
                    80
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </section>

        {/* 4. Services rail */}
        <section className="section bg-linen-2" aria-labelledby="services-title">
          <div className="wrap">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <h2 id="services-title" className="display">
                Every part of <em>your kitchen.</em>
              </h2>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn btn-icon-dark"
                  disabled={railAtStart}
                  onClick={() => scrollServicesRail(-1)}
                  aria-controls="services-rail"
                >
                  <span className="sr-only">Previous services</span>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="size-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  >
                    <path d="m15 6-6 6 6 6" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="btn btn-icon-dark"
                  disabled={railAtEnd}
                  onClick={() => scrollServicesRail(1)}
                  aria-controls="services-rail"
                >
                  <span className="sr-only">Next services</span>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="size-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  >
                    <path d="m9 6 6 6-6 6" />
                  </svg>
                </button>
              </div>
            </div>
          </div>

          <ul
            id="services-rail"
            ref={servicesRailRef}
            tabIndex={0}
            aria-label="Services"
            className="rail mt-10"
          >
            {SERVICES.map((service) => (
              <li key={service.num} className="service-card">
                <span className="kicker text-clay">{service.num}</span>
                <h3 className="service-title">{service.title}</h3>
                <p>{service.body}</p>
                <ul className="tags">
                  {service.tags.map((tag) => (
                    <li key={tag}>{tag}</li>
                  ))}
                </ul>
                <a href={service.href} className="text-link mt-auto">
                  {service.cta}
                </a>
              </li>
            ))}
          </ul>

          <div className="wrap mt-8">
            <div className="h-0.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
              <div
                style={{ transform: `scaleX(${railRatio.toFixed(3)})` }}
                className="h-full w-full origin-left bg-espresso transition-transform duration-200"
              />
            </div>
          </div>
        </section>

        {/* 5. Finish library carousel */}
        <section id="finishes" className="section" aria-labelledby="finishes-title">
          <div className="wrap">
            <h2 id="finishes-title" className="display">
              One room. <em>Five ways to live in it.</em>
            </h2>
            <div
              data-carousel
              aria-roledescription="carousel"
              aria-label="Cabinet finishes"
              onKeyDown={(e) => {
                if ((e.target as HTMLElement).closest("input")) return;
                if (e.key === "ArrowLeft") {
                  setCarouselIndex((i) => (i - 1 + FINISHES.length) % FINISHES.length);
                } else if (e.key === "ArrowRight") {
                  setCarouselIndex((i) => (i + 1) % FINISHES.length);
                }
              }}
              className="mt-10 grid gap-8 lg:grid-cols-[1.6fr_1fr] lg:items-center"
            >
              <div className="relative overflow-hidden rounded-3xl bg-linen-2">
                <div className="aspect-video" aria-live="polite">
                  <img
                    src={`/v2/img/${carouselFinish.img}-1280.webp`}
                    srcSet={`/v2/img/${carouselFinish.img}-1280.webp 1280w, /v2/img/${carouselFinish.img}-2400.webp 2400w`}
                    sizes="(min-width: 1024px) 60vw, 100vw"
                    width={1280}
                    height={720}
                    loading="lazy"
                    alt={`The kitchen in ${carouselFinish.name.toLowerCase()}. ${carouselFinish.note}`}
                    className="size-full object-cover transition-opacity duration-300"
                  />
                </div>
              </div>

              <div>
                <p className="kicker text-ink-soft" data-carousel-count>
                  Finish {carouselIndex + 1} of {FINISHES.length}
                </p>
                <h3 className="mt-2 font-serif text-4xl" data-carousel-title>
                  {carouselFinish.name}
                </h3>
                <p className="mt-3 text-lg text-ink-soft" data-carousel-note>
                  {carouselFinish.note}
                </p>
                <button
                  type="button"
                  className="btn btn-primary mt-6"
                  onClick={() => goToDesignerWithFinish(carouselFinish.id)}
                >
                  Try this look in 3D
                </button>
                <div className="mt-8 flex items-center gap-4">
                  <button
                    type="button"
                    className="btn btn-icon-dark"
                    onClick={() =>
                      setCarouselIndex((i) => (i - 1 + FINISHES.length) % FINISHES.length)
                    }
                  >
                    <span className="sr-only">Previous finish</span>
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="size-5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    >
                      <path d="m15 6-6 6 6 6" />
                    </svg>
                  </button>
                  <div className="flex gap-2" role="group" aria-label="Choose a finish">
                    {FINISHES.map((finish, idx) => (
                      <button
                        key={finish.id}
                        type="button"
                        aria-label={finish.name}
                        aria-pressed={idx === carouselIndex}
                        onClick={() => setCarouselIndex(idx)}
                        className="relative size-3 cursor-pointer rounded-full bg-espresso/20 transition after:absolute after:-inset-3 after:content-[''] aria-pressed:w-8 aria-pressed:bg-espresso"
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    className="btn btn-icon-dark"
                    onClick={() => setCarouselIndex((i) => (i + 1) % FINISHES.length)}
                  >
                    <span className="sr-only">Next finish</span>
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="size-5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    >
                      <path d="m9 6 6 6-6 6" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6. 3D kitchen designer */}
        <section id="designer" className="section bg-espresso text-linen" aria-labelledby="designer-title">
          <div className="wrap">
            <p className="kicker text-travertine">Free 3D kitchen designer</p>
            <h2 id="designer-title" className="display mt-2">
              Build your kitchen <em>in three choices.</em>
            </h2>
            <div className="mt-10 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
              <div className="relative">
                <div
                  ref={kitchenHostRef}
                  data-kitchen-3d
                  tabIndex={webglFailed ? undefined : 0}
                  role="img"
                  aria-label={
                    webglFailed
                      ? "Photo of a finished kitchen. The 3D view is not available on this device."
                      : "3D view of your kitchen. Use the arrow keys to turn it and plus or minus to zoom."
                  }
                  aria-describedby="designer-help"
                  className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-[#e9e1d6] outline-offset-4"
                >
                  {!webglReady && (
                    <img
                      data-3d-fallback
                      src={`/v2/img/${activeFinish.img}-1280.webp`}
                      alt=""
                      className="absolute inset-0 size-full object-cover"
                    />
                  )}
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm text-linen/70">
                  <p id="designer-help">
                    {webglFailed
                      ? "Interactive finish preview · drag 3D controls require WebGL"
                      : "Drag to turn · pinch or scroll to zoom · arrow keys work too"}
                  </p>
                  {webglReady && (
                    <button
                      type="button"
                      onClick={() => kitchen3DRef.current?.reset()}
                      data-3d-reset
                      className="btn btn-ghost-light"
                    >
                      Reset view
                    </button>
                  )}
                </div>
              </div>

              <div
                data-planner
                className="flex flex-col rounded-3xl bg-linen p-6 text-espresso sm:p-8"
              >
                <div className="flex items-center justify-between text-sm text-ink-soft">
                  <p data-planner-count aria-live="polite">
                    Step {plannerStep + 1} of 4
                  </p>
                  {plannerStep < 3 && (
                    <p className="font-medium text-espresso" data-planner-live>
                      {formattedRange}
                    </p>
                  )}
                </div>
                <h3 id="planner-step-title" className="sr-only">
                  Kitchen designer
                </h3>

                {plannerStep === 0 && (
                  <fieldset className="planner-step">
                    <legend className="step-title">Which layout suits your room?</legend>
                    <div className="mt-5 grid grid-cols-2 gap-3">
                      {LAYOUTS.map((item: LayoutOption) => (
                        <label key={item.id} className="choice-card">
                          <input
                            type="radio"
                            name="plan-layout"
                            value={item.id}
                            checked={design.layout === item.id}
                            onChange={() => updateDesign({ layout: item.id })}
                          />
                          <span className="check" aria-hidden="true">
                            <svg
                              viewBox="0 0 24 24"
                              className="size-3"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="3"
                            >
                              <path d="m5 12 5 5 9-10" />
                            </svg>
                          </span>
                          <span className="font-medium">{item.name}</span>
                          <span className="hidden text-ink-soft sm:block">{item.note}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}

                {plannerStep === 1 && (
                  <fieldset className="planner-step">
                    <legend className="step-title">Choose your cabinet finish</legend>
                    <div className="mt-5 grid grid-cols-2 gap-3">
                      {FINISHES.map((item: FinishOption) => (
                        <label key={item.id} className="choice-card">
                          <input
                            type="radio"
                            name="plan-finish"
                            value={item.id}
                            checked={design.finish === item.id}
                            onChange={() => updateDesign({ finish: item.id })}
                          />
                          <span className="check" aria-hidden="true">
                            <svg
                              viewBox="0 0 24 24"
                              className="size-3"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="3"
                            >
                              <path d="m5 12 5 5 9-10" />
                            </svg>
                          </span>
                          <span
                            className="dot size-6"
                            style={{ background: item.swatch }}
                            aria-hidden="true"
                          />
                          <span className="font-medium">{item.name}</span>
                          <span className="hidden text-ink-soft sm:block">{item.note}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}

                {plannerStep === 2 && (
                  <fieldset className="planner-step">
                    <legend className="step-title">Pick a countertop stone</legend>
                    <div className="mt-5 grid grid-cols-2 gap-3">
                      {COUNTERTOPS.map((item: CountertopOption) => (
                        <label key={item.id} className="choice-card">
                          <input
                            type="radio"
                            name="plan-countertop"
                            value={item.id}
                            checked={design.countertop === item.id}
                            onChange={() => updateDesign({ countertop: item.id })}
                          />
                          <span className="check" aria-hidden="true">
                            <svg
                              viewBox="0 0 24 24"
                              className="size-3"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="3"
                            >
                              <path d="m5 12 5 5 9-10" />
                            </svg>
                          </span>
                          <span
                            className="dot size-6"
                            style={{ background: item.color }}
                            aria-hidden="true"
                          />
                          <span className="font-medium">{item.name}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}

                {plannerStep === 3 && (
                  <div className="planner-step">
                    <h4 className="step-title">Your kitchen plan</h4>
                    <dl className="mt-5 grid gap-2 text-sm" data-plan-summary>
                      {(
                        [
                          ["Layout", planDescription.layout],
                          ["Cabinets", planDescription.finish],
                          ["Countertop", planDescription.countertop],
                          ["Size", planDescription.run],
                          ["Extras", planDescription.extras],
                        ] as Array<[string, string]>
                      ).map(([term, value]) => (
                        <div
                          key={term}
                          className="flex justify-between gap-4 border-b border-line pb-2"
                        >
                          <dt className="text-ink-soft">{term}</dt>
                          <dd className="text-right font-medium">{value}</dd>
                        </div>
                      ))}
                    </dl>
                    <p className="mt-5 text-sm text-ink-soft">Indicative range for this plan</p>
                    <p className="font-serif text-3xl" data-plan-range>
                      {formattedRange}
                    </p>
                    <div className="mt-5 flex flex-wrap gap-3">
                      <button
                        type="button"
                        className="btn btn-primary"
                        data-open-quote-with-plan="designer"
                        onClick={() => openQuoteModal(true)}
                      >
                        Request a quote for this plan
                      </button>
                      <a href="#estimate" className="btn btn-outline">
                        Adjust size &amp; extras
                      </a>
                    </div>
                  </div>
                )}

                <div className="mt-auto flex justify-between gap-3 pt-8">
                  <button
                    type="button"
                    className="btn btn-outline"
                    data-planner-back
                    disabled={plannerStep === 0}
                    onClick={() => setPlannerStep((s) => Math.max(0, s - 1))}
                  >
                    Back
                  </button>
                  {plannerStep < 3 && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      data-planner-next
                      onClick={() => setPlannerStep((s) => Math.min(3, s + 1))}
                    >
                      Next
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 7. Price guide */}
        <section id="estimate" className="section" aria-labelledby="estimate-title">
          <div className="wrap">
            <h2 id="estimate-title" className="display">
              What might it <em>cost?</em>
            </h2>
            <p className="mt-4 max-w-prose text-lg text-ink-soft">
              Set the size, the stone and any extras. The range updates as you go.
            </p>
            <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_1.1fr]">
              <figure className="hidden lg:sticky lg:top-24 lg:block lg:self-start">
                <img
                  data-estimate-image
                  src={`/v2/img/${activeFinish.img}-1280.webp`}
                  width={1280}
                  height={720}
                  loading="lazy"
                  alt={`Kitchen concept in ${activeFinish.name.toLowerCase()}: ${activeFinish.note.toLowerCase()}`}
                  className="aspect-video w-full rounded-3xl object-cover"
                />
                <figcaption className="mt-3 text-sm text-ink-soft" data-estimate-caption>
                  {activeFinish.name}. {activeFinish.note}
                </figcaption>
              </figure>

              <div data-estimate className="grid gap-7">
                <div className="rounded-2xl border border-line p-4">
                  <div className="flex items-baseline justify-between gap-4">
                    <h3 className="font-medium">Your design</h3>
                    <a href="#designer" className="text-link text-sm">
                      Change in 3D
                    </a>
                  </div>
                  <dl className="mt-3 grid gap-1.5 text-sm" data-estimate-picks>
                    <div className="flex justify-between gap-4">
                      <dt className="text-ink-soft">Layout</dt>
                      <dd className="font-medium">{planDescription.layout}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-ink-soft">Cabinets</dt>
                      <dd className="font-medium">{planDescription.finish}</dd>
                    </div>
                  </dl>
                </div>

                <div>
                  <div className="flex items-baseline justify-between gap-4">
                    <label htmlFor="run-length" className="font-medium">
                      Cabinet run
                    </label>
                    <output htmlFor="run-length" data-run-output className="font-serif text-2xl">
                      {design.run} ft
                    </output>
                  </div>
                  <input
                    id="run-length"
                    type="range"
                    data-run
                    min={RUN_CONFIG.min}
                    max={RUN_CONFIG.max}
                    step={RUN_CONFIG.step}
                    value={design.run}
                    aria-valuetext={`${design.run} feet`}
                    aria-describedby="run-help"
                    onChange={(e) => updateDesign({ run: Number(e.target.value) })}
                    className="range mt-3 w-full"
                  />
                  <p id="run-help" className="mt-1 text-sm text-ink-soft">
                    Total length of base cabinets, in linear feet.
                  </p>
                </div>

                <fieldset>
                  <legend className="font-medium">Countertop</legend>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                    {COUNTERTOPS.map((item) => (
                      <label key={item.id} className="chip">
                        <input
                          type="radio"
                          name="estimate-countertop"
                          value={item.id}
                          checked={design.countertop === item.id}
                          onChange={() => updateDesign({ countertop: item.id })}
                          className="sr-only"
                        />
                        {item.name}
                      </label>
                    ))}
                  </div>
                </fieldset>

                <fieldset>
                  <legend className="font-medium">Extras</legend>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                    {EXTRAS.map((item) => (
                      <label key={item.id} className="chip">
                        <input
                          type="checkbox"
                          name="estimate-extras"
                          value={item.id}
                          checked={design.extras.includes(item.id)}
                          onChange={() => toggleExtra(item.id)}
                          className="sr-only"
                        />
                        {item.name}
                      </label>
                    ))}
                  </div>
                </fieldset>

                <div className="rounded-3xl bg-espresso p-6 text-linen sm:p-8">
                  <p className="text-sm text-linen/70" id="estimate-label">
                    Indicative range
                  </p>
                  <output
                    data-estimate-total
                    aria-labelledby="estimate-label"
                    aria-live="polite"
                    className="mt-1 block font-serif text-[clamp(2rem,5vw,3.4rem)] leading-tight"
                  >
                    {formattedRange}
                  </output>
                  <p className="mt-2 text-sm text-linen/75">
                    Appliances, structural and plumbing moves are extra. Your written itemized
                    proposal follows a free in-home design visit.
                  </p>
                  <div className="mt-6 grid grid-cols-2 gap-3 sm:flex">
                    <button
                      type="button"
                      className="btn btn-light"
                      data-open-quote-with-plan="estimate"
                      onClick={() => openQuoteModal(true)}
                    >
                      Get a quote
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-light"
                      data-save-png
                      onClick={handleSaveEstimatePng}
                    >
                      Save as PNG
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 8. Craft */}
        <section className="section bg-linen-2" aria-labelledby="craft-title">
          <div className="wrap grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
            <div className="reveal">
              <h2 id="craft-title" className="display">
                Built to be <em>opened every day.</em>
              </h2>
              <dl className="mt-8 divide-y divide-line border-y border-line">
                <div className="spec">
                  <dt>Drawers</dt>
                  <dd>Solid oak boxes with dovetail joints and soft-close runners.</dd>
                </div>
                <div className="spec">
                  <dt>Stone</dt>
                  <dd>Honed travertine or quartz, cut to your walls and sealed on site.</dd>
                </div>
                <div className="spec">
                  <dt>Light</dt>
                  <dd>Under-cabinet LED on its own switch, warm white.</dd>
                </div>
                <div className="spec">
                  <dt>Hardware</dt>
                  <dd>Brushed brass taps and handleless fronts.</dd>
                </div>
              </dl>
            </div>
            <figure className="reveal">
              <img
                src="/v2/img/d-joinery-800.webp"
                srcSet="/v2/img/d-joinery-800.webp 800w, /v2/img/d-joinery-1400.webp 1400w"
                sizes="(min-width: 1024px) 45vw, 100vw"
                width={1400}
                height={1751}
                loading="lazy"
                alt="An open oak drawer with dovetail joints under a travertine countertop"
                className="mx-auto aspect-[4/5] w-full max-w-sm rounded-3xl object-cover lg:max-w-none"
              />
            </figure>
          </div>
        </section>

        {/* 9. Bathrooms */}
        <section id="bath" className="section" aria-labelledby="bath-title">
          <div className="wrap">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <h2 id="bath-title" className="display">
                And the bathroom, <em>in the same hand.</em>
              </h2>
              <p className="max-w-md text-lg text-ink-soft">
                The same stone, oak and brass, carried through vanities, walk-in showers and
                freestanding tubs.
              </p>
            </div>
          </div>
          <ul className="rail mt-10" tabIndex={0} aria-label="Bathroom concepts">
            {BATH_CONCEPTS.map((item) => (
              <li
                key={item.title}
                className="w-[78vw] shrink-0 snap-start sm:w-[44vw] lg:w-[30vw]"
              >
                <figure>
                  <img
                    src={`/v2/img/${item.img}-800.webp`}
                    srcSet={`/v2/img/${item.img}-800.webp 800w, /v2/img/${item.img}-1400.webp 1400w`}
                    sizes="(min-width: 1024px) 30vw, 78vw"
                    width={1400}
                    height={1751}
                    loading="lazy"
                    alt={item.alt}
                    className="aspect-[4/5] w-full rounded-3xl object-cover"
                  />
                  <figcaption className="mt-3 font-medium">{item.title}</figcaption>
                </figure>
              </li>
            ))}
          </ul>
        </section>

        {/* 10. Styles, each opens a detail dialog */}
        <section className="section bg-linen-2" aria-labelledby="styles-title">
          <div className="wrap">
            <h2 id="styles-title" className="display">
              Three Oakline <em>kitchen styles.</em>
            </h2>
            <ul className="mt-10 grid gap-6 md:grid-cols-3" data-styles>
              {KITCHEN_STYLES.map((style) => {
                const thumbSrc = style.img.startsWith("f-")
                  ? `/v2/img/${style.img}-1280.webp`
                  : `/v2/img/${style.img}-800.webp`;
                return (
                  <li key={style.id} className="group relative overflow-hidden rounded-3xl">
                    <img
                      src={thumbSrc}
                      alt=""
                      loading="lazy"
                      className="aspect-[4/3] w-full object-cover transition duration-700 group-hover:scale-105 md:aspect-[4/5]"
                    />
                    <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 bg-gradient-to-t from-espresso/80 to-transparent p-5 pt-16 text-linen">
                      <h3 className="font-serif text-3xl">{style.title}</h3>
                      <button
                        type="button"
                        onClick={() => setActiveStyle(style)}
                        className="btn btn-light btn-icon shrink-0"
                        aria-haspopup="dialog"
                      >
                        <span className="sr-only">More about {style.title}</span>
                        <span aria-hidden="true" className="font-serif text-3xl leading-none">
                          +
                        </span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="mt-6 text-sm text-ink-soft">
              Images are design concepts, not completed client projects.
            </p>
          </div>
        </section>

        {/* 11. Process timeline */}
        <section
          id="process"
          ref={processSectionRef}
          className="section"
          aria-labelledby="process-title"
        >
          <div className="wrap">
            <h2 id="process-title" className="display">
              From empty room <em>to first dinner.</em>
            </h2>
            <div className="relative mt-14">
              <svg
                aria-hidden="true"
                viewBox="0 0 1000 120"
                preserveAspectRatio="none"
                className="absolute inset-x-0 top-2 hidden h-28 w-full md:block"
              >
                <path
                  ref={processPathRef}
                  data-process-path
                  d="M10 100 C 180 -10, 320 -10, 375 60 S 560 140, 625 60 S 820 -10, 990 100"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeDasharray="1"
                  className="text-oak"
                  pathLength={1}
                />
              </svg>
              <ol className="relative grid gap-10 md:grid-cols-4 md:gap-8">
                <li className="step reveal">
                  <span className="step-num">1</span>
                  <h3 className="step-name">Design visit</h3>
                  <p>We measure the room and listen to how you use it.</p>
                </li>
                <li className="step reveal md:mt-16">
                  <span className="step-num">2</span>
                  <h3 className="step-name">Plan &amp; quote</h3>
                  <p>A drawn layout in your finishes, with a clear written estimate.</p>
                </li>
                <li className="step reveal">
                  <span className="step-num">3</span>
                  <h3 className="step-name">Build</h3>
                  <p>One team handles demolition, cabinetry, stone, plumbing and light.</p>
                </li>
                <li className="step reveal md:mt-16">
                  <span className="step-num">4</span>
                  <h3 className="step-name">Walkthrough</h3>
                  <p>We walk the finished room with you and fix any detail.</p>
                </li>
              </ol>
            </div>
          </div>
        </section>

        {/* Reviews strip */}
        <section className="section border-t border-line bg-linen-2" aria-labelledby="reviews-title">
          <div className="wrap">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="kicker text-clay">
                  Homeowner reviews {tenant.isDemo ? "· Demo samples" : ""}
                </p>
                <h2 id="reviews-title" className="display mt-2">
                  Trusted by homeowners <em>across {serviceAreaLabel}.</em>
                </h2>
              </div>
              <button
                type="button"
                onClick={() => openQuoteModal(false)}
                className="btn btn-primary"
              >
                Book your free design visit
              </button>
            </div>
            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {HOMEOWNER_REVIEWS.map((review) => (
                <blockquote
                  key={review.author}
                  className="flex flex-col justify-between rounded-3xl border border-line bg-linen p-6 sm:p-7"
                >
                  <div>
                    <p className="text-xs font-semibold tracking-wider text-clay">★★★★★ 5.0</p>
                    <p className="mt-3 text-base leading-relaxed text-espresso">
                      &ldquo;{review.quote}&rdquo;
                    </p>
                  </div>
                  <footer className="mt-6 border-t border-line pt-4 text-sm text-ink-soft">
                    <strong className="font-medium text-espresso">{review.author}</strong>
                    <span className="block text-xs">{review.project}</span>
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>
        </section>

        {/* 12. FAQ */}
        <section id="faq" className="section" aria-labelledby="faq-title">
          <div className="wrap grid gap-10 lg:grid-cols-[1fr_1.6fr]">
            <h2 id="faq-title" className="display">
              Questions, <em>answered.</em>
            </h2>
            <div className="divide-y divide-line border-y border-line">
              <details className="faq" name="faq">
                <summary>What does the price guide include?</summary>
                <p>
                  Cabinets, countertops and the extras you pick, for the cabinet length you set.
                  Appliances, structural work and moving plumbing are priced separately in your
                  written quote.
                </p>
              </details>
              <details className="faq" name="faq">
                <summary>Can I keep my current appliances?</summary>
                <p>
                  Yes. Tell us which ones stay during the free in-home design visit and we plan the
                  cabinets around their sizes.
                </p>
              </details>
              <details className="faq" name="faq">
                <summary>How long will I be without a kitchen?</summary>
                <p>
                  It depends on the scope. Your written plan lists each stage with dates, so you
                  know when the kitchen is out of use and when it is back.
                </p>
              </details>
              <details className="faq" name="faq">
                <summary>Is the 3D designer my final design?</summary>
                <p>
                  No. It is a quick way to try layouts and finishes. After the free in-home design
                  visit we draw the real plan to your room&apos;s measurements.
                </p>
              </details>
              <details className="faq" name="faq">
                <summary>Which areas do you cover?</summary>
                <p>
                  {serviceAreaLabel} and nearby towns, listed below. Not sure about your street?
                  Call{" "}
                  <a className="underline underline-offset-4" href={telHref}>
                    {tenant.phone}
                  </a>
                  .
                </p>
              </details>
            </div>
          </div>
        </section>

        {/* 13. Service area and final call to action */}
        <section id="contact" className="section bg-espresso text-linen" aria-labelledby="contact-title">
          <div className="wrap grid gap-12 lg:grid-cols-2">
            <div>
              <p className="kicker text-travertine">Free In-Home Design Visit</p>
              <h2 id="contact-title" className="display mt-2">
                Let&apos;s Discuss Your <em>Remodeling Project.</em>
              </h2>
              <p className="mt-6 max-w-prose text-lg text-linen/75">
                Tell us about the room and we&apos;ll reach out in minutes, or choose a convenient
                time from our calendar for a free consultation call.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => openQuoteModal(false)}
                  className="btn btn-light"
                >
                  Get a quote
                </button>
                {externalBooking ? (
                  <a
                    href={calBookingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-cal-booking-cta="landing-section"
                    className="btn btn-outline-light"
                  >
                    Book a Free Consultation
                  </a>
                ) : (
                  <Link
                    href={calBookingUrl}
                    data-cal-booking-cta="landing-section"
                    className="btn btn-outline-light"
                  >
                    Book a Free Consultation
                  </Link>
                )}
                <a href={telHref} className="btn btn-ghost-light">
                  Call {tenant.phone}
                </a>
              </div>
            </div>
            <div>
              <h3 className="kicker text-travertine">Serving {serviceAreaLabel} and nearby</h3>
              <ul className="mt-4 flex flex-wrap gap-2">
                {SERVICE_CITIES.map((city) => (
                  <li key={city} className="pill-dark">
                    {city}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10 bg-espresso pb-28 text-sm text-linen/60 sm:pb-24">
        <div className="wrap flex flex-wrap items-center justify-between gap-4 py-8">
          <a
            href="#top"
            className="flex items-center gap-2.5 font-serif text-xl text-linen no-underline"
          >
            <span
              aria-hidden="true"
              className="h-5 w-4 rounded-t-lg rounded-b-[2px] border-[1.5px] border-current"
            />
            {tenant.name}
          </a>
          <div className="flex flex-wrap items-center gap-6">
            <Link href="/quote" className="transition hover:text-linen">
              Full Quote Form
            </Link>
            <Link href="/admin" className="transition hover:text-linen">
              Admin Portal
            </Link>
            <p className="text-xs text-linen/50">
              {tenant.isDemo
                ? "Demo site. Images are design concepts, not completed client projects."
                : "Images are design concepts, not completed client projects."}
            </p>
          </div>
        </div>
      </footer>

      {/* Sticky dock, shown after the scroll story */}
      <div
        data-dock
        data-shown={showDock ? "" : undefined}
        inert={!showDock}
        className="fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 flex translate-y-24 justify-center opacity-0 transition duration-300 data-shown:translate-y-0 data-shown:opacity-100"
      >
        <div className="flex items-center gap-2 rounded-full bg-espresso/95 p-1.5 shadow-xl backdrop-blur">
          <a href="#estimate" className="btn btn-icon-light" aria-label="Price guide">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <rect x="5" y="3" width="14" height="18" rx="2" />
              <path d="M8 7h8M8 11h2M12 11h2M16 11h0M8 15h2M12 15h2M8 18h2M12 18h2M16 14v4" />
            </svg>
          </a>
          <button
            type="button"
            onClick={() => openQuoteModal(false)}
            className="btn btn-light"
          >
            Get a quote
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      <dialog
        id="menu"
        ref={menuDialogRef}
        data-menu
        aria-label="Menu"
        onClick={(e) => {
          if (e.target === menuDialogRef.current) {
            menuDialogRef.current.close();
          }
        }}
        className="dialog-panel m-0 ml-auto h-dvh max-h-none w-full max-w-sm bg-linen p-0 text-espresso"
      >
        <div className="flex h-full flex-col p-6">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => menuDialogRef.current?.close()}
              className="btn btn-icon-dark"
            >
              <span className="sr-only">Close menu</span>
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="size-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              >
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          <nav aria-label="Menu" className="mt-6">
            <ul className="grid gap-1 font-serif text-3xl">
              {[
                ["#designer", "3D designer"],
                ["#estimate", "Price guide"],
                ["#finishes", "Finishes"],
                ["#bath", "Bathrooms"],
                ["#process", "Process"],
                ["#faq", "FAQ"],
              ].map(([href, label]) => (
                <li key={href}>
                  <a
                    className="menu-link"
                    href={href}
                    onClick={() => menuDialogRef.current?.close()}
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="mt-auto grid gap-3">
            <button
              type="button"
              className="btn btn-primary w-full"
              onClick={() => {
                menuDialogRef.current?.close();
                openQuoteModal(false);
              }}
            >
              Get a quote
            </button>
            {externalBooking ? (
              <a
                href={calBookingUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => menuDialogRef.current?.close()}
                className="btn btn-outline w-full"
              >
                Book a Free Consultation
              </a>
            ) : (
              <Link
                href={calBookingUrl}
                onClick={() => menuDialogRef.current?.close()}
                className="btn btn-outline w-full"
              >
                Book a Free Consultation
              </Link>
            )}
            <a
              href={telHref}
              onClick={() => menuDialogRef.current?.close()}
              className="btn btn-outline w-full"
            >
              Call {tenant.phone}
            </a>
            <Link
              href="/admin"
              onClick={() => menuDialogRef.current?.close()}
              className="text-center text-sm text-ink-soft underline underline-offset-4"
            >
              Admin Portal
            </Link>
          </div>
        </div>
      </dialog>

      {/* Style detail dialog (only renders <img> when activeStyle is selected — fixes empty src bug) */}
      <dialog
        ref={detailDialogRef}
        data-detail
        aria-labelledby="detail-title"
        onCancel={(e) => {
          e.preventDefault();
          setActiveStyle(null);
        }}
        onClick={(e) => {
          if (e.target === detailDialogRef.current) {
            setActiveStyle(null);
          }
        }}
        className="dialog-panel m-auto max-h-[92svh] w-[min(56rem,calc(100%-2rem))] overflow-y-auto rounded-3xl bg-linen p-0 text-espresso"
      >
        {activeStyle && (
          <div className="grid md:grid-cols-2">
            <img
              data-detail-image
              src={`/v2/img/${
                activeStyle.img.startsWith("f-")
                  ? `${activeStyle.img}-2400`
                  : `${activeStyle.img}-1400`
              }.webp`}
              alt={activeStyle.alt}
              className="aspect-[4/3] w-full object-cover md:aspect-auto md:h-full md:rounded-l-3xl"
            />
            <div className="flex flex-col p-6 sm:p-8">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setActiveStyle(null)}
                  className="btn btn-icon-dark"
                >
                  <span className="sr-only">Close</span>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="size-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  >
                    <path d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </button>
              </div>
              <p className="kicker text-clay">Design concept</p>
              <h2 id="detail-title" className="mt-2 font-serif text-4xl">
                {activeStyle.title}
              </h2>
              <p className="mt-3 text-ink-soft">{activeStyle.text}</p>
              <dl className="mt-6 grid gap-2 text-sm">
                {activeStyle.specs.map(([term, value]) => (
                  <div
                    key={term}
                    className="flex justify-between gap-4 border-b border-line pb-2"
                  >
                    <dt className="text-ink-soft">{term}</dt>
                    <dd className="font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
              <button
                type="button"
                className="btn btn-primary mt-8 self-start"
                onClick={() => {
                  const finishId = activeStyle.finish;
                  setActiveStyle(null);
                  goToDesignerWithFinish(finishId);
                }}
              >
                See this look in 3D
              </button>
            </div>
          </div>
        )}
      </dialog>

      {/* Live Multi-Step Quote Funnel Modal (Steps 1–7, ZIP lookup, WhatsApp opt-in, DB save & emails) */}
      <QuoteModal
        open={quoteModalOpen}
        sessionKey={quoteModalKey}
        onClose={closeQuoteModal}
        tenantSlug={tenant.slug}
        tenantName={tenant.name}
        isDemo={tenant.isDemo}
        planSummary={quotePlanSummary}
      />
    </div>
  );
}
