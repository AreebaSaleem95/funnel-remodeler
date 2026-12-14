import Link from "next/link";
import type { PublicTenantConfig } from "@/lib/tenant/resolver";

interface SiteFooterProps {
  tenant: PublicTenantConfig;
}

export function SiteFooter({ tenant }: SiteFooterProps) {
  return (
    <footer className="border-t border-[#E5E4DF] bg-[#1C2321] text-[#D1D5DB]">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-4 lg:px-8">
        <div className="md:col-span-2">
          <p className="text-lg font-semibold text-white">{tenant.name}</p>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-[#A3AEA9]">
            Architectural kitchen and bathroom remodeling focused on transparent scopes, reliable trade scheduling, and lasting craftsmanship.
          </p>
          {tenant.isDemo && (
            <p className="mt-4 inline-block rounded border border-[#3B4C46] bg-[#25332E] px-2.5 py-1 text-xs text-[#C6D6D0]">
              Fictional Demo Company — Not an Active Licensed Contractor
            </p>
          )}
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white">Navigation</p>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li>
              <Link href="/#services" className="transition hover:text-white">
                Kitchen &amp; Bath Services
              </Link>
            </li>
            <li>
              <Link href="/#gallery" className="transition hover:text-white">
                Project Gallery
              </Link>
            </li>
            <li>
              <Link href="/#process" className="transition hover:text-white">
                Our Process
              </Link>
            </li>
            <li>
              <Link href="/quote" className="transition hover:text-white">
                Request a Free Quote
              </Link>
            </li>
            <li>
              <Link href="/admin" className="transition hover:text-white">
                Admin Dashboard
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white">Contact</p>
          <ul className="mt-4 space-y-2.5 text-sm text-[#A3AEA9]">
            <li>{tenant.phone}</li>
            <li>{tenant.serviceArea}</li>
            <li>Mon–Fri: 8:00 AM – 6:00 PM</li>
            <li>Sat: By Consultation</li>
          </ul>
        </div>
      </div>

      <div className="border-t border-[#2E3835]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-[#8D9994] sm:flex-row sm:px-6 lg:px-8">
          <p>&copy; {new Date().getFullYear()} {tenant.name}. Demo system by Eta Logics.</p>
          <p>Automated Quote &amp; Follow-Up Funnel Architecture</p>
        </div>
      </div>
    </footer>
  );
}
