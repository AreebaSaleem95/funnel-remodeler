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
      <header className="border-b border-[#E5E4DF] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <Link href="/admin" className="flex items-center gap-2.5 text-[#1C2321]">
              <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#2F4F46] text-xs font-semibold text-white">
                OK
              </span>
              <span className="font-semibold tracking-tight">{tenantName}</span>
            </Link>
            {isDemo && (
              <span className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                DEMO DATA — SIMULATION MODE
              </span>
            )}
          </div>

          <nav className="flex items-center gap-5 text-sm font-medium">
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
              Funnel V1
            </Link>
            <Link href="/v2" className="text-[#4B5563] hover:text-[#1C2321]">
              Funnel V2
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
