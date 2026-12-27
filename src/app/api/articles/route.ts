import { NextRequest, NextResponse } from "next/server";
import { getActiveAiMode } from "@/lib/ai";
import { queryArticles } from "@/lib/db";
import type { Edition, SortOption, TimeRange } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const sortParam = sp.get("sort");
    const sort: SortOption =
      sortParam === "latest" ||
      sortParam === "discussed" ||
      sortParam === "foryou" ||
      sortParam === "nearme"
        ? sortParam
        : "trending";

    const rangeParam = sp.get("range");
    const range: TimeRange =
      rangeParam === "24h" || rangeParam === "7d" || rangeParam === "30d" ? rangeParam : "all";

    const editionParam = sp.get("edition");
    const edition: Edition =
      editionParam === "india" || editionParam === "global" ? editionParam : "all";

    const readParam = sp.get("read");
    const read = readParam === "read" || readParam === "unread" ? readParam : undefined;

    const limit = Number(sp.get("limit") ?? 30);
    const offset = Number(sp.get("offset") ?? 0);

    const latParam = sp.get("lat");
    const lonParam = sp.get("lon");
    const lat = latParam !== null && latParam !== "" ? Number(latParam) : undefined;
    const lon = lonParam !== null && lonParam !== "" ? Number(lonParam) : undefined;

    const data = queryArticles({
      q: sp.get("q") ?? undefined,
      category: sp.get("category") ?? undefined,
      sourceId: sp.get("sourceId") ?? undefined,
      topic: sp.get("topic") ?? undefined,
      sort,
      bookmarked: sp.get("bookmarked") === "true",
      read,
      range,
      edition,
      country: sp.get("country") ?? undefined,
      cluster: sp.get("cluster") !== "false",
      watchlistOnly: sp.get("watchlist") === "true",
      lat: Number.isFinite(lat) ? lat : undefined,
      lon: Number.isFinite(lon) ? lon : undefined,
      city: sp.get("city") ?? undefined,
      limit: Number.isFinite(limit) ? limit : 30,
      offset: Number.isFinite(offset) ? offset : 0,
    });

    const ai = getActiveAiMode();
    return NextResponse.json({
      ...data,
      aiMode: ai.mode,
      aiLabel: ai.label,
    });
  } catch (err) {
    console.error("GET /api/articles error:", err);
    return NextResponse.json({ error: "Failed to load articles" }, { status: 500 });
  }
}
