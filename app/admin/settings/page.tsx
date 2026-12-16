import { AdminIntegrationsClient } from "@/components/dashboard/AdminIntegrationsClient";
import { AdminLoginForm } from "@/components/dashboard/AdminLoginForm";
import { AdminShell } from "@/components/dashboard/AdminShell";
import { getAdminSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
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
      isDemo={tenant?.isDemo ?? false}
      userEmail={session.email}
    >
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-[#1C2321]">
          Integrations &amp; Lead Routing
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Configure Google Sheets export, Zapier webhooks, per-tenant follow-up email automation, and monitor delivery reliability.
        </p>
      </div>
      <AdminIntegrationsClient />
    </AdminShell>
  );
}
