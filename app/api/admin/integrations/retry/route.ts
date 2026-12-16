import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth/session";
import { processPendingDeliveries } from "@/lib/integrations/delivery-service";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  let body: { deliveryId?: string } = {};
  try {
    body = (await request.json()) as { deliveryId?: string };
  } catch {
    // allow empty body to retry all pending deliveries for tenant
  }

  const stats = await processPendingDeliveries({
    tenantId: session.tenantId,
    deliveryId: body.deliveryId?.trim() || undefined,
  });

  return NextResponse.json({ success: true, stats });
}
