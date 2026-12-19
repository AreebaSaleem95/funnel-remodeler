"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut } from "lucide-react";

interface AdminShellProps {
  tenantName: string;
  isDemo: boolean;
  userEmail: string;
  children: React.ReactNode;
}

export function AdminShell({
  tenantName,
  isDemo,
  userEmail,
  children,
}: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6]">
      <header className="sticky top-0 z-30 border-b border-[#E5E4DF] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/admin" className="flex items-center gap-2.5 text-[#1C2321] whitespace-nowrap">
              <span
                aria-hidden="true"
                className="h-6 w-5 shrink-0 rounded-t-[10px] rounded-b-[2px] border-[1.5px] border-[#231d18]"
              />
              <span className="font-serif text-xl leading-none tracking-tight text-[#231d18]">
                {tenantName}
              </span>
            </Link>
            {isDemo && (
              <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-amber-900">
                DEMO · SIMULATION
              </span>
            )}
          </div>

          <nav className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-medium">
            <Link
              href="/admin"
              className={
                pathname === "/admin"
                  ? "text-[#2F4F46] underline underline-offset-4"
                  : "text-[#4B5563] hover:text-[#1C2321]"
              }
            >
              Overview
            </Link>
            <Link
              href="/admin/leads"
              className={
                pathname.startsWith("/admin/leads")
                  ? "text-[#2F4F46] underline underline-offset-4"
                  : "text-[#4B5563] hover:text-[#1C2321]"
              }
            >
              Leads
            </Link>
            <Link
              href="/admin/settings"
              className={
                pathname.startsWith("/admin/settings")
                  ? "text-[#2F4F46] underline underline-offset-4"
                  : "text-[#4B5563] hover:text-[#1C2321]"
              }
            >
              Integrations
            </Link>
            {isDemo && (
              <Link
                href="/admin/demo"
                className={
                  pathname.startsWith("/admin/demo")
                    ? "text-[#2F4F46] underline underline-offset-4"
                    : "text-amber-800 hover:text-amber-950"
                }
              >
                Demo Studio
              </Link>
            )}
            <Link href="/" className="text-[#4B5563] hover:text-[#1C2321]">
              Public Site
            </Link>
            <span className="hidden text-xs text-[#6B7280] sm:inline">{userEmail}</span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D4D4CE] bg-white px-3 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#FAF9F6]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}
