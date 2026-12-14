import { NextResponse } from "next/server";
import { ADMIN_SESSION_COOKIE, buildSessionCookieOptions } from "@/lib/auth/session";

export async function POST() {
  const response = NextResponse.json({ success: true });
  response.cookies.set(ADMIN_SESSION_COOKIE, "", buildSessionCookieOptions(0));
  return response;
}
