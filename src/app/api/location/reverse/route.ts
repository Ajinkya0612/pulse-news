import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const lat = Number(req.nextUrl.searchParams.get("lat"));
  const lon = Number(req.nextUrl.searchParams.get("lon"));
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return NextResponse.json({ error: "Valid lat and lon are required." }, { status: 400 });
  }

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}&format=json&zoom=10`,
      {
        headers: {
          "User-Agent": "PulseNews/1.0 (+https://localhost)",
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(6000),
        cache: "no-store",
      }
    );
    if (!res.ok) {
      return NextResponse.json({ error: "Reverse geocoding failed" }, { status: 502 });
    }
    const data = (await res.json()) as {
      address?: {
        city?: string;
        town?: string;
        village?: string;
        county?: string;
        state_district?: string;
        state?: string;
        country?: string;
        country_code?: string;
      };
    };
    const addr = data.address ?? {};
    const city =
      addr.city || addr.town || addr.village || addr.state_district || addr.county || addr.state || "Local";
    return NextResponse.json({
      city,
      region: addr.state || "",
      country: addr.country || "",
      countryCode: (addr.country_code || "IN").toUpperCase(),
      lat,
      lon,
      source: "gps",
    });
  } catch {
    return NextResponse.json({ error: "Reverse geocoding unreachable" }, { status: 502 });
  }
}
