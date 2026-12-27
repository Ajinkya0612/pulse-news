import { NextRequest, NextResponse } from "next/server";
import { AVAILABLE_CITIES, getWidgetData } from "@/lib/widgets";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const city = req.nextUrl.searchParams.get("city") ?? "Delhi";
    const data = await getWidgetData(city);
    return NextResponse.json({ ...data, cities: AVAILABLE_CITIES });
  } catch (err) {
    console.error("GET /api/widgets error:", err);
    return NextResponse.json({ error: "Failed to load widgets" }, { status: 500 });
  }
}
