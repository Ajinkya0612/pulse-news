import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, getSourceById } from "@/lib/db";
import { ingestSingleSource } from "@/lib/ingest";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  city: z.string().trim().min(2).max(60),
  countryCode: z.string().trim().min(2).max(3).default("IN"),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Valid city name is required." }, { status: 400 });
    }

    const city = parsed.data.city;
    const gl = parsed.data.countryCode.toUpperCase();
    const slug = city
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 24);
    const id = `local-${slug || "city"}`;
    const feedUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(city)}&hl=en-${gl}&gl=${gl}&ceid=${gl}:en`;
    const category = gl === "IN" ? "India" : "World";

    const db = getDb();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO sources (id, name, url, type, category, color, enabled, is_custom, created_at)
      VALUES (?, ?, ?, 'rss', ?, '#0F766E', 1, 1, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        url = excluded.url,
        category = excluded.category,
        enabled = 1
    `).run(id, `Local — ${city}`, feedUrl, category, now);

    const source = getSourceById(id)!;
    const result = await ingestSingleSource(source);

    return NextResponse.json({
      source: getSourceById(id),
      ingest: result,
    });
  } catch (err) {
    console.error("POST /api/location/local-news error:", err);
    return NextResponse.json({ error: "Could not fetch local headlines" }, { status: 500 });
  }
}
