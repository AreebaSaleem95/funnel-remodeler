import Link from "next/link";
import type { PublicTenantConfig } from "@/lib/tenant/resolver";

interface SiteFooterProps {
  tenant: PublicTenantConfig;
}

export function SiteFooter({ tenant }: SiteFooterProps) {
  return (
    <footer className="border-t border-white/10 bg-espresso text-linen/75">
      <div className="mx-auto grid max-w-screen-2xl gap-10 px-page py-14 md:grid-cols-4">
        <div className="md:col-span-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 font-serif text-2xl text-linen no-underline"
          >
            <span
              aria-hidden="true"
              className="h-5 w-4 rounded-t-lg rounded-b-[2px] border-[1.5px] border-current"
            />
            {tenant.name}
          </Link>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-linen/65">
            Architectural kitchen and bathroom remodeling focused on transparent scopes, custom
            cabinetry, natural stone, and disciplined build schedules.
          </p>
          {tenant.isDemo && (
            <p className="mt-4 inline-block rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-travertine">
              Fictional Demo Company · Built by Eta Logics
            </p>
          )}
        </div>

        <div>
          <p className="kicker text-travertine">Navigation</p>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li>
              <Link href="/#designer" className="transition hover:text-linen">
                3D Kitchen Designer
              </Link>
            </li>
            <li>
              <Link href="/#estimate" className="transition hover:text-linen">
                Instant Price Guide
              </Link>
            </li>
            <li>
              <Link href="/book" className="transition hover:text-linen">
                Book Design Visit
              </Link>
            </li>
            <li>
              <Link href="/quote" className="transition hover:text-linen">
                Request a Free Quote
              </Link>
            </li>
            <li>
              <Link href="/admin" className="transition hover:text-linen">
                Admin Dashboard
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <p className="kicker text-travertine">Contact</p>
          <ul className="mt-4 space-y-2.5 text-sm text-linen/65">
            <li>{tenant.phone}</li>
            <li>{tenant.serviceArea}</li>
            <li>Mon–Fri: 8:00 AM – 6:00 PM</li>
            <li>Sat: By Consultation</li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-screen-2xl flex-col items-center justify-between gap-2 px-page py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-xs text-linen/50 sm:flex-row">
          <p>
            &copy; {new Date().getFullYear()} {tenant.name}.
            {tenant.isDemo ? " Demo system by Eta Logics." : ""}
          </p>
          <p>Kitchen &amp; Bathroom Remodeling</p>
        </div>
      </div>
    </footer>
  );
}
