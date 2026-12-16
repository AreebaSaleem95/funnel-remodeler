import Link from "next/link";
import { AdminDemoStudioClient } from "@/components/dashboard/AdminDemoStudioClient";
import { AdminLoginForm } from "@/components/dashboard/AdminLoginForm";
import { AdminShell } from "@/components/dashboard/AdminShell";
import { getAdminSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function AdminDemoStudioPage() {
  const session = await getAdminSession();
  if (!session) {
    return <AdminLoginForm />;
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: session.tenantId },
    select: { name: true, isDemo: true },
  });

  const isDemo = tenant?.isDemo ?? false;

  return (
    <AdminShell
      tenantName={tenant?.name || "Remodeling Admin"}
      isDemo={isDemo}
      userEmail={session.email}
    >
      {isDemo ? (
        <>
          <div className="mb-6">
            <h1 className="text-2xl font-semibold tracking-tight text-[#1C2321]">
              Manager Demo Studio &amp; Live API Inspector
            </h1>
            <p className="mt-1 text-sm text-[#4B5563]">
              Inspect live Demo Google Sheet rows, verified Demo Zapier webhook payloads, outage recovery, and reset demo data between presentations.
            </p>
          </div>
          <AdminDemoStudioClient />
        </>
      ) : (
        <div className="rounded-xl border border-[#E5E4DF] bg-white p-8 text-center">
          <h1 className="text-xl font-semibold text-[#1C2321]">Demo Studio Unavailable</h1>
          <p className="mt-2 text-sm text-[#4B5563]">
            This account is a production client tenant. Demo API simulators and reset tools are strictly restricted to designated demo accounts.
          </p>
          <Link
            href="/admin"
            className="mt-5 inline-block rounded-md bg-[#2F4F46] px-4 py-2 text-sm font-semibold text-white"
          >
            Return to Dashboard
          </Link>
        </div>
      )}
    </AdminShell>
  );
}
