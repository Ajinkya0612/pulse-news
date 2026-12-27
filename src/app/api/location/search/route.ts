import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }
  try {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`,
      { signal: AbortSignal.timeout(6000), cache: "no-store" }
    );
    if (!res.ok) {
      return NextResponse.json({ results: [] });
    }
    const data = (await res.json()) as {
      results?: Array<{
        name: string;
        admin1?: string;
        country?: string;
        country_code?: string;
        latitude: number;
        longitude: number;
      }>;
    };
    return NextResponse.json({
      results: (data.results ?? []).map((r) => ({
        city: r.name,
        region: r.admin1 || "",
        country: r.country || "",
        countryCode: r.country_code || "IN",
        lat: r.latitude,
        lon: r.longitude,
        source: "manual",
      })),
    });
  } catch {
    return NextResponse.json({ results: [] });
  }
}
