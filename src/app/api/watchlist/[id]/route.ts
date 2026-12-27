import { NextRequest, NextResponse } from "next/server";
import { deleteWatchlistKeyword, listWatchlist } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const deleted = deleteWatchlistKeyword(id);
    if (!deleted) {
      return NextResponse.json({ error: "Keyword not found" }, { status: 404 });
    }
    return NextResponse.json({ deleted: true, items: listWatchlist() });
  } catch (err) {
    console.error("DELETE /api/watchlist/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete keyword" }, { status: 500 });
  }
}
