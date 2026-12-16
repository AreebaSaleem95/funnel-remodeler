import { AdminLeadsClient } from "@/components/dashboard/AdminLeadsClient";
import { AdminLoginForm } from "@/components/dashboard/AdminLoginForm";
import { AdminShell } from "@/components/dashboard/AdminShell";
import { getAdminSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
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
          Quote Funnel Dashboard
        </h1>
        <p className="mt-1 text-sm text-[#4B5563]">
          Monitor incoming remodeling inquiries, automated Day 1 / Day 3 / Day 7 follow-ups, and booked consultations.
        </p>
      </div>
      <AdminLeadsClient showMetrics />
    </AdminShell>
  );
}
