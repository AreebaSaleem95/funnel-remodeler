import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import {
  isDemoSpreadsheetId,
  testDemoGoogleSheetConnection,
} from "@/lib/demo/demo-integrations";
import { testGoogleSheetConnection } from "@/lib/integrations/google-sheets";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  let body: { spreadsheetId?: string; sheetName?: string } = {};
  try {
    body = (await request.json()) as { spreadsheetId?: string; sheetName?: string };
  } catch {
    // allow empty body to test saved tenant config
  }

  const tenant = await prisma.tenant.findUnique({
    where: { id: session.tenantId },
    select: { isDemo: true, googleSpreadsheetId: true, googleSheetName: true },
  });
  if (!tenant) {
    return NextResponse.json({ error: "Tenant not found." }, { status: 404 });
  }

  const spreadsheetId = (body.spreadsheetId ?? tenant.googleSpreadsheetId ?? "").trim();
  const sheetName = (body.sheetName ?? tenant.googleSheetName ?? "Leads").trim();

  if (!spreadsheetId) {
    return NextResponse.json(
      { success: false, errorMessage: "Enter a Google Spreadsheet ID before testing connection." },
      { status: 400 },
    );
  }

  const result =
    tenant.isDemo && isDemoSpreadsheetId(spreadsheetId)
      ? testDemoGoogleSheetConnection({ spreadsheetId, sheetName })
      : await testGoogleSheetConnection({ spreadsheetId, sheetName });

  return NextResponse.json(result, { status: result.success ? 200 : 400 });
}
