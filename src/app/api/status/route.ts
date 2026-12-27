import { NextResponse } from "next/server";
import { getAppStatus } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(getAppStatus());
  } catch (err) {
    console.error("GET /api/status error:", err);
    return NextResponse.json({ error: "Failed to load status" }, { status: 500 });
  }
}
