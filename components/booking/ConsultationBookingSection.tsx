import { Calendar, CheckCircle2, Clock, ExternalLink, MessageSquare } from "lucide-react";
import { resolveConsultationBookingUrl } from "@/lib/booking-url";

interface ConsultationBookingSectionProps {
  bookingUrl?: string | null;
  primaryColor?: string;
  tenantName?: string;
  phone?: string;
  ctaLabel?: string;
  variant?: "v1" | "v2";
  id?: string;
}

const CONSULTATION_BENEFITS = [
  {
    icon: MessageSquare,
    title: "Clarify Scope & Feasibility",
    desc: "Walk through layout ideas, structural questions, and finish priorities with an estimator.",
  },
  {
    icon: Clock,
    title: "Realistic Budget & Timeline",
    desc: "Get honest price ranges and material lead-time expectations before committing.",
  },
  {
    icon: CheckCircle2,
    title: "Zero Pressure, Clear Next Steps",
    desc: "Leave the call knowing exactly what an in-home visit and itemized proposal include.",
  },
];

export function ConsultationBookingSection({
  bookingUrl,
  primaryColor = "#2F4F46",
  tenantName = "Oakline Kitchen & Bath",
  phone,
  ctaLabel = "Book a Free Consultation",
  variant = "v1",
  id = "book-consultation",
}: ConsultationBookingSectionProps) {
  const safeBookingUrl = resolveConsultationBookingUrl(bookingUrl);

  if (variant === "v2") {
    return (
      <section id={id} className="v2-booking v2-section" aria-labelledby="v2-booking-heading">
        <div className="v2-wrap v2-booking-wrap">
          <div className="v2-booking-copy">
            <p className="v2-eyebrow">Direct Consultation Scheduling</p>
            <h2 id="v2-booking-heading" className="v2-display">
              Let&apos;s Discuss Your
              <br />
              <em>Remodeling Project</em>
            </h2>
            <p className="v2-booking-lede">
              Have questions about your project? Schedule a consultation call to discuss your
              requirements, timeline, and next steps.
            </p>
            <ul className="v2-booking-list">
              {CONSULTATION_BENEFITS.map((item) => (
                <li key={item.title}>
                  <strong>{item.title}:</strong> {item.desc}
                </li>
              ))}
            </ul>
          </div>

          <div className="v2-booking-card">
            <div className="v2-booking-badge">
              <Calendar className="h-4 w-4" aria-hidden="true" />
              <span>Cal.com Live Scheduling</span>
            </div>
            <h3>Book directly on our calendar</h3>
            <p>
              Choose a convenient time from our calendar. Your appointment is confirmed directly
              through Cal.com once you select an open slot.
            </p>
            <div className="v2-booking-actions">
              <a
                href={safeBookingUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-cal-booking-cta="v2-section"
                className="v2-btn v2-btn-dark"
              >
                {ctaLabel}
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
              <a href="#estimate" className="v2-btn v2-btn-outline">
                Or Request a Written Quote
              </a>
            </div>
            <p className="v2-booking-foot">
              Opens Cal.com in a new tab · Free, no-obligation consultation with {tenantName}
              {phone ? ` · ${phone}` : ""}
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section id={id} className="border-y border-[#E5E4DF] bg-white" aria-labelledby="v1-booking-heading">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="grid items-center gap-8 rounded-2xl border border-[#DCE5E1] bg-[#FAF9F6] p-6 sm:p-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#DCE5E1] bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-[#2F4F46]">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              Consultation Scheduling
            </div>
            <h2
              id="v1-booking-heading"
              className="mt-4 text-3xl font-semibold tracking-tight text-[#1C2321]"
            >
              Let&apos;s Discuss Your Remodeling Project
            </h2>
            <p className="mt-3 max-w-2xl text-base leading-relaxed text-[#4B5563]">
              Have questions about your project? Schedule a consultation call to discuss your
              requirements, timeline, and next steps.
            </p>

            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              {CONSULTATION_BENEFITS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-xl border border-[#E5E4DF] bg-white p-4"
                  >
                    <Icon className="h-4 w-4 text-[#2F4F46]" aria-hidden="true" />
                    <h3 className="mt-2.5 text-sm font-semibold text-[#1C2321]">{item.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#5C6662]">{item.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-xl border border-[#DCE5E1] bg-white p-6 shadow-xs sm:p-7">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#2F4F46]">
                Online Calendar · Cal.com
              </p>
              <h3 className="mt-2 text-xl font-semibold text-[#1C2321]">
                Free Project Consultation Call
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
                Choose a convenient time from our calendar. You&apos;ll pick an open slot directly
                on Cal.com with {tenantName}.
              </p>

              <div className="mt-6 space-y-3">
                <a
                  href={safeBookingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-cal-booking-cta="v1-section"
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md px-5 py-3 text-sm font-semibold text-white transition hover:opacity-95"
                  style={{ backgroundColor: primaryColor }}
                >
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                  {ctaLabel}
                  <ExternalLink className="h-3.5 w-3.5 opacity-90" aria-hidden="true" />
                </a>
                <a
                  href="#quote-form"
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md border border-[#D4D4CE] bg-white px-5 py-2.5 text-sm font-semibold text-[#1C2321] transition hover:bg-[#FAF9F6]"
                >
                  Prefer a Quote First? Complete the 4-Step Form
                </a>
              </div>

              <p className="mt-4 text-center text-xs text-[#6B7280]">
                Opens Cal.com in a new tab · Booking is confirmed once selected on Cal.com.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
