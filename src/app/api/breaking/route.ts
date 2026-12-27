import { NextResponse } from "next/server";
import { getBreakingNews } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ items: getBreakingNews(12) });
  } catch (err) {
    console.error("GET /api/breaking error:", err);
    return NextResponse.json({ error: "Failed to load breaking headlines" }, { status: 500 });
  }
}
