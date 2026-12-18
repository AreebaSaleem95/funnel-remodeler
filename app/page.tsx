import Image from "next/image";
import Link from "next/link";
import { Calendar, Check, ClipboardList, Compass, ExternalLink, Hammer, ShieldCheck } from "lucide-react";
import { ConsultationBookingSection } from "@/components/booking/ConsultationBookingSection";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { QuoteRequestForm } from "@/components/quote-form/QuoteRequestForm";
import { DEFAULT_CAL_BOOKING_URL, resolveConsultationBookingUrl } from "@/lib/booking-url";
import { resolveTenantBySlugSafe, toPublicTenantConfig } from "@/lib/tenant/resolver";

export const dynamic = "force-dynamic";

const GALLERY_ITEMS = [
  {
    src: "/images/hero-kitchen.jpg",
    title: "White Oak & Quartz Island Kitchen",
    category: "Kitchen Remodeling",
    scope: "Custom shaker cabinetry, waterfall quartz island, recessed LED lighting",
  },
  {
    src: "/images/kitchen-remodel.jpg",
    title: "Craftsman Chef's Kitchen Renovation",
    category: "Kitchen Remodeling",
    scope: "Honed marble backsplash, pro-grade range hood, solid maple pantry storage",
  },
  {
    src: "/images/bathroom-remodel.jpg",
    title: "Primary Suite Spa Bathroom",
    category: "Bathroom Remodeling",
    scope: "Frameless walk-in shower, freestanding soaking tub, large-format porcelain tile",
  },
  {
    src: "/images/gallery-vanity.jpg",
    title: "Custom Double Vanity & Lighting",
    category: "Bathroom Remodeling",
    scope: "Rift-cut white oak vanity, backlit mirrors, brushed brass & matte fixtures",
  },
];

const DEMO_TESTIMONIALS = [
  {
    quote:
      "The detailed line-item proposal made every material decision straightforward before demolition started. Our kitchen finished right on the agreed schedule.",
    author: "Rachel & Daniel K. — Fictional Demo Homeowner",
    project: "Full Kitchen Remodel",
  },
  {
    quote:
      "Having one dedicated project coordinator kept tiling, plumbing, and glass installation completely organized. The crew left the hallway spotless each evening.",
    author: "Thomas W. — Fictional Demo Homeowner",
    project: "Primary Bathroom Renovation",
  },
  {
    quote:
      "We requested a quote online, booked a walkthrough the same day, and had clear allowances within a week. No high-pressure sales pitch at any stage.",
    author: "Elena M. — Fictional Demo Homeowner",
    project: "Kitchen & Guest Bath Update",
  },
];

const FAQS = [
  {
    q: "How soon do I hear back after requesting a quote?",
    a: "Right away. Our project coordinator reviews your request immediately and contacts you shortly, or you can pick a convenient consultation slot yourself on our Cal.com calendar.",
  },
  {
    q: "Do you handle permits, plumbing, and electrical trades?",
    a: "Yes. Every full kitchen and bathroom remodel includes permitting coordination and licensed plumbing, electrical, cabinetry, and tile installation under one unified build schedule.",
  },
  {
    q: "How long does a typical kitchen or bathroom remodel take?",
    a: "A standard full bathroom renovation typically runs 3 to 5 weeks on-site once materials arrive. Full kitchen renovations usually take 6 to 10 weeks depending on structural changes and custom cabinetry lead times.",
  },
  {
    q: "What happens if I am still comparing budgets or timelines?",
    a: "That is completely fine. During your consultation we review realistic budget ranges and material allowances so you can plan confidently on your own schedule.",
  },
];

export default async function HomePage() {
  const tenantRecord = await resolveTenantBySlugSafe();
  const tenant = tenantRecord
    ? toPublicTenantConfig(tenantRecord)
    : {
        id: "fallback",
        name: "Oakline Kitchen & Bath",
        slug: "oakline-kitchen-bath",
        logo: null,
        primaryColor: "#2F4F46",
        accentColor: "#1F2937",
        bookingUrl: DEFAULT_CAL_BOOKING_URL,
        phone: "(512) 555-0194",
        serviceArea: "Greater Austin & Central Texas",
        isDemo: false,
      };
  const calBookingUrl = resolveConsultationBookingUrl(tenant.bookingUrl);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader tenant={tenant} />

      <main className="flex-1">
        {/* Hero */}
        <section className="border-b border-[#E5E4DF] bg-white">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:py-20 lg:px-8">
            <div className="lg:col-span-6">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2F4F46]">
                Architectural Kitchen &amp; Bathroom Remodeling
              </p>
              <h1 className="mt-4 text-4xl font-semibold tracking-tight text-[#1C2321] sm:text-5xl sm:leading-[1.12]">
                Spaces built with clear scopes, lasting materials, and disciplined schedules.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-[#4B5563]">
                {tenant.name} pairs thoughtful residential design with transparent, fixed-scope construction for homeowners planning kitchen and bathroom renovations.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <a
                  href="#quote-form"
                  className="inline-flex min-h-[48px] items-center justify-center rounded-md px-6 py-3.5 text-sm font-semibold text-white transition hover:opacity-95"
                  style={{ backgroundColor: tenant.primaryColor }}
                >
                  Request Your Free Quote
                </a>
                <a
                  href={calBookingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-cal-booking-cta="v1-hero"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-md border border-[#2F4F46] bg-white px-5 py-3.5 text-sm font-semibold text-[#2F4F46] transition hover:bg-[#EEF3F1]"
                >
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                  Book a Free Consultation
                  <ExternalLink className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
                </a>
              </div>
              <dl className="mt-10 grid grid-cols-3 gap-6 border-t border-[#E5E4DF] pt-6">
                <div>
                  <dt className="text-xs uppercase tracking-wider text-[#6B7280]">Credentials</dt>
                  <dd className="mt-1 text-base font-semibold text-[#1C2321]">Licensed &amp; Insured</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider text-[#6B7280]">Proposals</dt>
                  <dd className="mt-1 text-base font-semibold text-[#1C2321]">Itemized Scope</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wider text-[#6B7280]">Consultation</dt>
                  <dd className="mt-1 text-base font-semibold text-[#1C2321]">Free &amp; No-Obligation</dd>
                </div>
              </dl>
            </div>

            <div className="lg:col-span-6">
              <div className="relative aspect-[16/11] overflow-hidden rounded-xl border border-[#E5E4DF] bg-[#ECEBE6] shadow-sm">
                <Image
                  src="/images/hero-kitchen.jpg"
                  alt="Custom modern kitchen remodel with white quartz island and white oak cabinetry"
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Services: Kitchen & Bathroom */}
        <section id="services" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2F4F46]">
              Our Core Services
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-[#1C2321]">
              Focused exclusively on kitchens and bathrooms
            </h2>
            <p className="mt-3 text-base text-[#4B5563]">
              Specializing in the two highest-craft rooms in your home allows our estimators and trades to deliver tighter tolerances and predictable timelines.
            </p>
          </div>

          <div className="mt-12 grid gap-8 lg:grid-cols-2">
            {/* Kitchen */}
            <article className="overflow-hidden rounded-xl border border-[#E5E4DF] bg-white">
              <div className="relative aspect-[4/3] bg-[#ECEBE6]">
                <Image
                  src="/images/kitchen-remodel.jpg"
                  alt="American craftsman kitchen remodeling project with shaker cabinets and marble backsplash"
                  fill
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover"
                />
              </div>
              <div className="p-7">
                <h3 className="text-xl font-semibold text-[#1C2321]">Kitchen Remodeling</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
                  From structural wall removals and custom islands to inset cabinetry, quartz countertops, lighting plans, and appliance integration.
                </p>
                <ul className="mt-5 space-y-2.5 text-sm text-[#374151]">
                  {[
                    "Layout reconfiguration & load-bearing beam engineering",
                    "Custom & semi-custom cabinetry with soft-close hardware",
                    "Stone countertops, tile backsplashes & task lighting",
                    "Licensed electrical, plumbing & ventilation upgrades",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2F4F46]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </article>

            {/* Bathroom */}
            <article className="overflow-hidden rounded-xl border border-[#E5E4DF] bg-white">
              <div className="relative aspect-[4/3] bg-[#ECEBE6]">
                <Image
                  src="/images/bathroom-remodel.jpg"
                  alt="Luxury primary bathroom remodel with walk-in glass shower and freestanding tub"
                  fill
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover"
                />
              </div>
              <div className="p-7">
                <h3 className="text-xl font-semibold text-[#1C2321]">Bathroom Remodeling</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
                  Primary suites, tub-to-shower conversions, guest baths, and powder rooms waterproofed to modern tile-council standards.
                </p>
                <ul className="mt-5 space-y-2.5 text-sm text-[#374151]">
                  {[
                    "Curbless & frameless glass walk-in showers",
                    "Freestanding soaking tubs & custom double vanities",
                    "Heated porcelain flooring & niche waterproofing",
                    "Humidity-sensing ventilation & layered vanity lighting",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2F4F46]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          </div>
        </section>

        {/* Renovation Gallery */}
        <section id="gallery" className="border-y border-[#E5E4DF] bg-white">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2F4F46]">
                  Portfolio Showcase
                </p>
                <h2 className="mt-3 text-3xl font-semibold tracking-tight text-[#1C2321]">
                  Recent Renovation Concepts
                </h2>
              </div>
              <p className="text-xs text-[#6B7280]">
                Illustrative architectural photography for the {tenant.name} demo.
              </p>
            </div>

            <div className="mt-10 grid gap-6 sm:grid-cols-2">
              {GALLERY_ITEMS.map((item) => (
                <figure
                  key={item.title}
                  className="overflow-hidden rounded-xl border border-[#E5E4DF] bg-[#FAF9F6]"
                >
                  <div className="relative aspect-[4/3] bg-[#ECEBE6]">
                    <Image
                      src={item.src}
                      alt={item.title}
                      fill
                      sizes="(max-width: 640px) 100vw, 50vw"
                      className="object-cover"
                    />
                  </div>
                  <figcaption className="p-5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#2F4F46]">
                      {item.category}
                    </p>
                    <p className="mt-1 text-base font-semibold text-[#1C2321]">{item.title}</p>
                    <p className="mt-1 text-sm text-[#4B5563]">{item.scope}</p>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* Why Choose Us */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2F4F46]">
              Why Homeowners Choose {tenant.name}
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-[#1C2321]">
              Built around clarity before construction begins
            </h2>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: ClipboardList,
                title: "Transparent Scope",
                desc: "Every quote breaks down cabinetry, stone, tile, fixtures, and labor allowances in plain English.",
              },
              {
                icon: Compass,
                title: "Pre-Build Planning",
                desc: "We verify lead times and order long-lead materials before demolition day so your home isn't left waiting.",
              },
              {
                icon: Hammer,
                title: "Dedicated Project Lead",
                desc: "One point of contact coordinates licensed plumbers, electricians, tile setters, and inspectors.",
              },
              {
                icon: ShieldCheck,
                title: "Clean, Protected Sites",
                desc: "Floor protection, dust containment, and daily end-of-shift cleanup respect your occupied home.",
              },
            ].map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="rounded-xl border border-[#E5E4DF] bg-white p-6"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EEF3F1] text-[#2F4F46]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-[#1C2321]">{feature.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">{feature.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Process */}
        <section id="process" className="border-y border-[#E5E4DF] bg-[#1C2321] text-white">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#9BC1B5]">
                How Our Process Works
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight">
                Four structured steps from inquiry to final walkthrough
              </h2>
            </div>

            <ol className="mt-12 grid gap-6 md:grid-cols-4">
              {[
                {
                  step: "01",
                  title: "Submit Quote Request",
                  desc: "Share your room goals, approximate budget, and preferred timeline using our 2-minute form.",
                },
                {
                  step: "02",
                  title: "Book Design Consultation",
                  desc: "Receive an instant confirmation email and choose a consultation slot directly on our calendar.",
                },
                {
                  step: "03",
                  title: "Detailed Scope & Proposal",
                  desc: "Review a clear written proposal covering layout, material selections, allowances, and start dates.",
                },
                {
                  step: "04",
                  title: "Build & Final Walkthrough",
                  desc: "Coordinated construction with weekly progress updates through final punch-list sign-off.",
                },
              ].map((item) => (
                <li
                  key={item.step}
                  className="rounded-xl border border-[#303B37] bg-[#242E2B] p-6"
                >
                  <span className="text-xs font-semibold tracking-[0.16em] text-[#9BC1B5]">
                    STEP {item.step}
                  </span>
                  <h3 className="mt-3 text-base font-semibold text-white">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#B6C2BD]">{item.desc}</p>
                </li>
              ))}
            </ol>

            <div className="mt-10 flex flex-wrap items-center gap-4">
              <a
                href="#quote-form"
                className="inline-flex min-h-[44px] items-center rounded-md bg-white px-5 py-2.5 text-sm font-semibold text-[#1C2321] transition hover:bg-[#FAF9F6]"
              >
                Start Your 4-Step Project Quote
              </a>
              <a
                href={calBookingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-[#5B756D] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#242E2B]"
              >
                <Calendar className="h-4 w-4 text-[#9BC1B5]" aria-hidden="true" />
                Book a Free Consultation
              </a>
            </div>
          </div>
        </section>

        {/* Consultation Booking Section (Cal.com) */}
        <ConsultationBookingSection
          bookingUrl={calBookingUrl}
          primaryColor={tenant.primaryColor}
          tenantName={tenant.name}
          phone={tenant.phone}
          variant="v1"
        />

        {/* Fictional Demo Testimonials */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2F4F46]">
                Homeowner Feedback (Fictional Demo Content)
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-[#1C2321]">
                What homeowners look for in a remodeling partner
              </h2>
            </div>
            <span className="inline-flex w-fit rounded border border-[#D4D4CE] bg-white px-2.5 py-1 text-xs font-medium text-[#5C6662]">
              Illustrative Demo Testimonials
            </span>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {DEMO_TESTIMONIALS.map((item) => (
              <blockquote
                key={item.author}
                className="flex flex-col justify-between rounded-xl border border-[#E5E4DF] bg-white p-6"
              >
                <p className="text-sm leading-relaxed text-[#374151]">&ldquo;{item.quote}&rdquo;</p>
                <footer className="mt-6 border-t border-[#F0EFEA] pt-4">
                  <p className="text-sm font-semibold text-[#1C2321]">{item.author}</p>
                  <p className="text-xs text-[#6B7280]">{item.project}</p>
                </footer>
              </blockquote>
            ))}
          </div>
        </section>

        {/* Quote Request Form Section */}
        <section id="quote-form" className="border-t border-[#E5E4DF] bg-[#EEF3F1]/60">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-24">
            <div className="lg:col-span-5">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2F4F46]">
                Free In-Home Design Visit
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-[#1C2321]">
                Book your free in-home design visit
              </h2>
              <p className="mt-4 text-base leading-relaxed text-[#4B5563]">
                Answer 3 quick questions about your project. We&apos;ll call or text you in the
                next few minutes to book your free in-home walkthrough and prepare a clear written
                estimate.
              </p>

              {/* Homeowner Reviews right beside the form */}
              <div className="mt-7 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2F4F46]">
                  Homeowner Reviews {tenant.isDemo ? "(Demo Samples)" : ""}
                </p>
                {DEMO_TESTIMONIALS.slice(0, 2).map((review) => (
                  <blockquote
                    key={review.author}
                    className="rounded-xl border border-[#DCE5E1] bg-white p-4"
                  >
                    <p className="text-xs font-semibold tracking-wide text-amber-600">★★★★★ 5.0</p>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#1C2321]">
                      &ldquo;{review.quote}&rdquo;
                    </p>
                    <footer className="mt-2 text-xs text-[#5C6662]">
                      <strong>{review.author}</strong> · {review.project}
                    </footer>
                  </blockquote>
                ))}
              </div>

              <div className="mt-5 rounded-xl border border-[#DCE5E1] bg-white p-5">
                <p className="text-sm font-semibold text-[#1C2321]">Direct Contact</p>
                <div className="mt-1.5 space-y-1 text-sm text-[#4B5563]">
                  <p>Phone: {tenant.phone}</p>
                  <p>Service Area: {tenant.serviceArea}</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <QuoteRequestForm
                tenantSlug={tenant.slug}
                tenantName={tenant.name}
                primaryColor={tenant.primaryColor}
                isDemo={tenant.isDemo}
              />
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t border-[#E5E4DF] bg-white">
          <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2F4F46]">
              Common Questions
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-[#1C2321]">
              Frequently asked questions
            </h2>

            <div className="mt-8 divide-y divide-[#E5E4DF] border-y border-[#E5E4DF]">
              {FAQS.map((faq) => (
                <details key={faq.q} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between text-base font-medium text-[#1C2321]">
                    <span>{faq.q}</span>
                    <span className="ml-4 text-xl text-[#5C6662] transition group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-[#4B5563]">{faq.a}</p>
                </details>
              ))}
            </div>

            <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-xl border border-[#E5E4DF] bg-[#FAF9F6] p-6 sm:flex-row sm:items-center">
              <div>
                <p className="text-base font-semibold text-[#1C2321]">
                  Ready to discuss your kitchen or bathroom?
                </p>
                <p className="mt-1 text-sm text-[#4B5563]">
                  Submit your project details in two minutes and book your consultation online.
                </p>
              </div>
              <Link
                href="/quote"
                className="shrink-0 rounded-md px-5 py-3 text-sm font-semibold text-white transition hover:opacity-95"
                style={{ backgroundColor: tenant.primaryColor }}
              >
                Get Your Free Quote
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter tenant={tenant} />
    </div>
  );
}
