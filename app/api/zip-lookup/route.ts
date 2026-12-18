import { NextResponse } from "next/server";

interface ZippopotamResponse {
  "post code"?: string;
  places?: Array<{
    "place name"?: string;
    state?: string;
    "state abbreviation"?: string;
  }>;
}

/**
 * Server-side US ZIP-to-City lookup backed by https://api.zippopotam.us/us/{zip}.
 * Keeps browser CSP `connect-src 'self'` strict while providing instant auto-fill
 * for US ZIP codes (e.g. 80102 -> "Bennett, Colorado", stateAbbreviation "CO").
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const zip = (searchParams.get("zip") || "").trim();

  if (!/^\d{5}$/.test(zip)) {
    return NextResponse.json(
      { found: false, error: "Please provide a valid 5-digit US ZIP code." },
      { status: 400 },
    );
  }

  try {
    const resp = await fetch(`https://api.zippopotam.us/us/${encodeURIComponent(zip)}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
      next: { revalidate: 86400 },
    });

    if (!resp.ok) {
      return NextResponse.json(
        { found: false, zip },
        { status: 200, headers: { "Cache-Control": "public, max-age=3600" } },
      );
    }

    const data = (await resp.json()) as ZippopotamResponse;
    const place = data.places?.[0];
    const city = (place?.["place name"] || "").trim();
    const state = (place?.state || "").trim();
    const stateAbbreviation = (place?.["state abbreviation"] || "").trim().toUpperCase();

    if (!city) {
      return NextResponse.json(
        { found: false, zip },
        { status: 200, headers: { "Cache-Control": "public, max-age=3600" } },
      );
    }

    const display = state ? `${city}, ${state}` : city;
    return NextResponse.json(
      {
        found: true,
        zip,
        city,
        state,
        stateAbbreviation,
        display,
      },
      {
        status: 200,
        headers: { "Cache-Control": "public, max-age=86400" },
      },
    );
  } catch {
    return NextResponse.json(
      { found: false, zip },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }
}
