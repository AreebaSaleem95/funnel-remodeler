import { NextResponse } from "next/server";
import { processUnsubscribeToken } from "@/lib/booking";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const token = (searchParams.get("token") || "").trim();

  if (!token || token.length < 16) {
    return new NextResponse(
      `<!DOCTYPE html><html lang="en"><body style="font-family:system-ui,sans-serif;max-width:520px;margin:64px auto;padding:24px;color:#1F2937;"><h1>Invalid Unsubscribe Link</h1><p>This unsubscribe link is missing or invalid.</p></body></html>`,
      { status: 400, headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  }

  const result = await processUnsubscribeToken(token);
  if (!result) {
    return new NextResponse(
      `<!DOCTYPE html><html lang="en"><body style="font-family:system-ui,sans-serif;max-width:520px;margin:64px auto;padding:24px;color:#1F2937;"><h1>Link Not Found</h1><p>We could not match this unsubscribe request.</p></body></html>`,
      { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } },
    );
  }

  return new NextResponse(
    `<!DOCTYPE html><html lang="en"><body style="font-family:system-ui,sans-serif;max-width:520px;margin:64px auto;padding:24px;color:#1F2937;border:1px solid #E5E7EB;border-radius:8px;"><h1 style="color:#2F4F46;margin-top:0;">You Have Been Unsubscribed</h1><p>No further automated marketing follow-up emails will be sent to your address.</p></body></html>`,
    { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } },
  );
}

export async function POST(request: Request) {
  let body: { token?: string };
  try {
    body = (await request.json()) as { token?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const token = (body.token || "").trim();
  if (!token || token.length < 16) {
    return NextResponse.json({ error: "Invalid unsubscribe token." }, { status: 400 });
  }

  const result = await processUnsubscribeToken(token);
  if (!result) {
    return NextResponse.json({ error: "Unsubscribe token not found." }, { status: 404 });
  }

  return NextResponse.json({
    success: true,
    alreadyUnsubscribed: result.alreadyUnsubscribed,
    suppressedCount: result.suppressedCount,
  });
}
