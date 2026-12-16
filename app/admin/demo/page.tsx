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

  return (
    <AdminShell
      tenantName={tenant?.name || "Oakline Kitchen & Bath"}
      isDemo={tenant?.isDemo ?? true}
      userEmail={session.email}
    >
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-[#1C2321]">
          Manager Demo Studio &amp; Live API Inspector
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Inspect live Demo Google Sheet rows, verified Demo Zapier webhook payloads, outage recovery, and reset demo data between presentations.
        </p>
      </div>
      <AdminDemoStudioClient />
    </AdminShell>
  );
}
