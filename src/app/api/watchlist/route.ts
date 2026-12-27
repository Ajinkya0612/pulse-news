import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { addWatchlistKeyword, listWatchlist } from "@/lib/db";

export const dynamic = "force-dynamic";

const addSchema = z.object({
  keyword: z.string().trim().min(2).max(40),
});

export async function GET() {
  try {
    return NextResponse.json({ items: listWatchlist() });
  } catch (err) {
    console.error("GET /api/watchlist error:", err);
    return NextResponse.json({ error: "Failed to load watchlist" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = addSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Keyword must be between 2 and 40 characters." },
        { status: 400 }
      );
    }
    const item = addWatchlistKeyword(parsed.data.keyword);
    return NextResponse.json({ item, items: listWatchlist() }, { status: 201 });
  } catch (err) {
    console.error("POST /api/watchlist error:", err);
    return NextResponse.json({ error: "Failed to save keyword" }, { status: 500 });
  }
}
