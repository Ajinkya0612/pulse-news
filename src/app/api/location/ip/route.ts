import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const res = await fetch("https://ipwho.is/", {
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });
    if (!res.ok) {
      return NextResponse.json({ error: "IP lookup failed" }, { status: 502 });
    }
    const data = (await res.json()) as {
      success?: boolean;
      city?: string;
      region?: string;
      country?: string;
      country_code?: string;
      latitude?: number;
      longitude?: number;
    };
    if (!data.success || !Number.isFinite(data.latitude) || !Number.isFinite(data.longitude)) {
      return NextResponse.json({ error: "Could not resolve location" }, { status: 404 });
    }
    return NextResponse.json({
      city: data.city || data.region || "Local",
      region: data.region || "",
      country: data.country || "",
      countryCode: data.country_code || "IN",
      lat: Number(data.latitude),
      lon: Number(data.longitude),
      source: "ip",
    });
  } catch (err) {
    console.error("GET /api/location/ip error:", err);
    return NextResponse.json({ error: "Location service unreachable" }, { status: 502 });
  }
}
