import { NextRequest, NextResponse } from "next/server";
import { AVAILABLE_CITIES, getWidgetData } from "@/lib/widgets";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const city = sp.get("city") ?? undefined;
    const latRaw = sp.get("lat");
    const lonRaw = sp.get("lon");
    const lat = latRaw !== null && latRaw !== "" ? Number(latRaw) : undefined;
    const lon = lonRaw !== null && lonRaw !== "" ? Number(lonRaw) : undefined;

    const data = await getWidgetData({
      city,
      lat: Number.isFinite(lat) ? lat : undefined,
      lon: Number.isFinite(lon) ? lon : undefined,
    });
    return NextResponse.json({ ...data, cities: AVAILABLE_CITIES });
  } catch (err) {
    console.error("GET /api/widgets error:", err);
    return NextResponse.json({ error: "Failed to load widgets" }, { status: 500 });
  }
}
