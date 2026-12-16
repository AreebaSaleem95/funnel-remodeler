import { AdminLoginForm } from "@/components/dashboard/AdminLoginForm";
import { AdminShell } from "@/components/dashboard/AdminShell";
import { LeadDetailClient } from "@/components/leads/LeadDetailClient";
import { getAdminSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function AdminLeadDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const session = await getAdminSession();
  if (!session) {
    return <AdminLoginForm />;
  }

  const { id } = await props.params;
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
      <LeadDetailClient leadId={id} />
    </AdminShell>
  );
}
