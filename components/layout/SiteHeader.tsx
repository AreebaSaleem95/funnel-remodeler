import Link from "next/link";
import { Calendar } from "lucide-react";
import { isExternalBookingUrl, resolveConsultationBookingUrl } from "@/lib/booking-url";
import type { PublicTenantConfig } from "@/lib/tenant/resolver";

interface SiteHeaderProps {
  tenant: PublicTenantConfig;
}

export function SiteHeader({ tenant }: SiteHeaderProps) {
  const calUrl = resolveConsultationBookingUrl(tenant.bookingUrl);
  const externalBooking = isExternalBookingUrl(calUrl);

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5E4DF] bg-white/95 backdrop-blur">
      {tenant.isDemo && (
        <div className="bg-[#1C2321] px-4 py-1.5 text-center text-xs tracking-wide text-[#D7E2DE]">
          DEMO SHOWCASE — {tenant.name} is a fictional remodeling contractor built by Eta Logics. All sample emails run safely in simulation mode.
        </div>
      )}
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5 text-[#1C2321]">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-sm font-semibold tracking-tight text-white"
            style={{ backgroundColor: tenant.primaryColor }}
            aria-hidden="true"
          >
            OK
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-sm font-semibold tracking-tight sm:text-base">{tenant.name}</span>
            <span className="text-[10px] uppercase tracking-[0.14em] text-[#5C6662] sm:text-[11px]">
              Kitchen &amp; Bath Remodeling
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-6 text-sm font-medium text-[#374151] lg:flex" aria-label="Primary">
          <Link href="/#designer" className="transition hover:text-[#2F4F46]">
            3D Designer
          </Link>
          <Link href="/#estimate" className="transition hover:text-[#2F4F46]">
            Price Guide
          </Link>
          <Link href="/#finishes" className="transition hover:text-[#2F4F46]">
            Finishes
          </Link>
          <Link href="/#process" className="transition hover:text-[#2F4F46]">
            Process
          </Link>
          <Link href="/#faq" className="transition hover:text-[#2F4F46]">
            FAQ
          </Link>
          <Link href="/admin" className="text-[#5C6662] transition hover:text-[#1C2321]">
            Admin Portal
          </Link>
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          {externalBooking ? (
            <a
              href={calUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-cal-booking-cta="header"
              className="hidden min-h-[40px] items-center gap-1.5 rounded-md border border-[#D4D4CE] bg-white px-3.5 py-2 text-xs font-semibold text-[#1C2321] transition hover:bg-[#FAF9F6] sm:inline-flex sm:text-sm"
            >
              <Calendar className="h-3.5 w-3.5 text-[#2F4F46]" aria-hidden="true" />
              Book Consultation
            </a>
          ) : (
            <Link
              href={calUrl}
              data-cal-booking-cta="header"
              className="hidden min-h-[40px] items-center gap-1.5 rounded-md border border-[#D4D4CE] bg-white px-3.5 py-2 text-xs font-semibold text-[#1C2321] transition hover:bg-[#FAF9F6] sm:inline-flex sm:text-sm"
            >
              <Calendar className="h-3.5 w-3.5 text-[#2F4F46]" aria-hidden="true" />
              Book Consultation
            </Link>
          )}
          <Link
            href="/quote"
            className="inline-flex min-h-[40px] items-center rounded-md px-3.5 py-2 text-xs font-semibold text-white transition hover:opacity-95 sm:px-4 sm:py-2.5 sm:text-sm"
            style={{ backgroundColor: tenant.primaryColor }}
          >
            Get a Free Quote
          </Link>
        </div>
      </div>
    </header>
  );
}
