import Link from "next/link";
import type { PublicTenantConfig } from "@/lib/tenant/resolver";

interface SiteHeaderProps {
  tenant: PublicTenantConfig;
}

export function SiteHeader({ tenant }: SiteHeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-[#E5E4DF] bg-white/95 backdrop-blur">
      {tenant.isDemo && (
        <div className="bg-[#1C2321] px-4 py-1.5 text-center text-xs tracking-wide text-[#D7E2DE]">
          DEMO SHOWCASE — {tenant.name} is a fictional remodeling contractor built by Eta Logics. All sample emails run safely in simulation mode.
        </div>
      )}
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-3 text-[#1C2321]">
          <span
            className="flex h-9 w-9 items-center justify-center rounded-md text-sm font-semibold tracking-tight text-white"
            style={{ backgroundColor: tenant.primaryColor }}
            aria-hidden="true"
          >
            OK
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-base font-semibold tracking-tight">{tenant.name}</span>
            <span className="text-[11px] uppercase tracking-[0.14em] text-[#5C6662]">
              Kitchen &amp; Bath Remodeling
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-7 text-sm font-medium text-[#374151] md:flex" aria-label="Primary">
          <Link href="/#services" className="transition hover:text-[#2F4F46]">
            Services
          </Link>
          <Link href="/#gallery" className="transition hover:text-[#2F4F46]">
            Projects
          </Link>
          <Link href="/#process" className="transition hover:text-[#2F4F46]">
            Process
          </Link>
          <Link href="/#faq" className="transition hover:text-[#2F4F46]">
            FAQ
          </Link>
          <Link href="/v2" className="font-semibold text-[#2F4F46] transition hover:opacity-80">
            Version 2
          </Link>
          <Link href="/admin" className="text-[#5C6662] transition hover:text-[#1C2321]">
            Admin Portal
          </Link>
        </nav>

        <div className="flex items-center gap-3">
          <Link
            href="/quote"
            className="rounded-md px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-95"
            style={{ backgroundColor: tenant.primaryColor }}
          >
            Free In-Home Design Visit
          </Link>
        </div>
      </div>
    </header>
  );
}
