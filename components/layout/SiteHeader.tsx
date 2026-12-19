"use client";

import { useRef } from "react";
import Link from "next/link";
import { Calendar, Menu, X } from "lucide-react";
import { isExternalBookingUrl, resolveConsultationBookingUrl } from "@/lib/booking-url";
import type { PublicTenantConfig } from "@/lib/tenant/resolver";

interface SiteHeaderProps {
  tenant: PublicTenantConfig;
}

const NAV_LINKS = [
  { href: "/#designer", label: "3D Designer" },
  { href: "/#estimate", label: "Price Guide" },
  { href: "/#finishes", label: "Finishes" },
  { href: "/#process", label: "Process" },
  { href: "/#faq", label: "FAQ" },
  { href: "/admin", label: "Admin" },
];

export function SiteHeader({ tenant }: SiteHeaderProps) {
  const calUrl = resolveConsultationBookingUrl(tenant.bookingUrl);
  const externalBooking = isExternalBookingUrl(calUrl);
  const menuDialogRef = useRef<HTMLDialogElement>(null);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line bg-linen/95 pt-[env(safe-area-inset-top)] text-espresso backdrop-blur-md">
        {tenant.isDemo && (
          <div className="bg-espresso px-4 py-1 text-center text-[11px] leading-snug tracking-wide text-travertine sm:py-1.5 sm:text-xs">
            DEMO SHOWCASE · {tenant.name} (fictional contractor by Eta Logics)
          </div>
        )}

        <div className="mx-auto flex max-w-screen-2xl items-center gap-4 px-page py-3 sm:gap-5 sm:py-3.5">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2.5 font-serif text-2xl leading-none text-espresso whitespace-nowrap no-underline"
          >
            <span
              aria-hidden="true"
              className="h-6 w-5 shrink-0 rounded-t-[10px] rounded-b-[2px] border-[1.5px] border-current"
            />
            <span>Oakline</span>
          </Link>

          <nav
            className="ml-auto hidden items-center gap-5 text-sm font-medium text-ink-soft lg:flex xl:gap-6"
            aria-label="Primary"
          >
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="whitespace-nowrap transition hover:text-espresso"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-2.5 lg:ml-4">
            {externalBooking ? (
              <a
                href={calUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-cal-booking-cta="header"
                className="btn btn-outline hidden min-h-[40px] px-4 text-xs sm:inline-flex sm:text-sm"
              >
                <Calendar className="h-3.5 w-3.5 text-clay" aria-hidden="true" />
                Book Visit
              </a>
            ) : (
              <Link
                href={calUrl}
                data-cal-booking-cta="header"
                className="btn btn-outline hidden min-h-[40px] px-4 text-xs sm:inline-flex sm:text-sm"
              >
                <Calendar className="h-3.5 w-3.5 text-clay" aria-hidden="true" />
                Book Visit
              </Link>
            )}

            <Link
              href="/quote"
              className="btn btn-primary min-h-[40px] px-4 text-xs sm:px-5 sm:text-sm"
            >
              Get a Quote
            </Link>

            <button
              type="button"
              onClick={() => menuDialogRef.current?.showModal()}
              aria-label="Open navigation menu"
              aria-haspopup="dialog"
              aria-controls="site-mobile-menu"
              className="btn btn-icon-dark size-10 shrink-0 lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <dialog
        id="site-mobile-menu"
        ref={menuDialogRef}
        aria-label="Navigation menu"
        onClick={(e) => {
          if (e.target === menuDialogRef.current) menuDialogRef.current.close();
        }}
        className="dialog-panel m-0 ml-auto h-dvh max-h-none w-full max-w-sm bg-linen p-0 text-espresso"
      >
        <div className="flex h-full flex-col p-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between">
            <Link
              href="/"
              onClick={() => menuDialogRef.current?.close()}
              className="flex items-center gap-2.5 font-serif text-2xl leading-none text-espresso no-underline"
            >
              <span
                aria-hidden="true"
                className="h-6 w-5 rounded-t-[10px] rounded-b-[2px] border-[1.5px] border-current"
              />
              Oakline
            </Link>
            <button
              type="button"
              onClick={() => menuDialogRef.current?.close()}
              aria-label="Close navigation menu"
              className="btn btn-icon-dark"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <nav aria-label="Mobile navigation" className="mt-8">
            <ul className="grid gap-1 font-serif text-3xl">
              {NAV_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => menuDialogRef.current?.close()}
                    className="menu-link"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="mt-auto grid gap-3">
            <Link
              href="/quote"
              onClick={() => menuDialogRef.current?.close()}
              className="btn btn-primary w-full"
            >
              Get a Quote
            </Link>
            {externalBooking ? (
              <a
                href={calUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => menuDialogRef.current?.close()}
                className="btn btn-outline w-full"
              >
                Book Free Design Visit
              </a>
            ) : (
              <Link
                href={calUrl}
                onClick={() => menuDialogRef.current?.close()}
                className="btn btn-outline w-full"
              >
                Book Free Design Visit
              </Link>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
