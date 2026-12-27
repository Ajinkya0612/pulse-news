import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCountryByCode, getCountryFeedUrl } from "@/lib/countries";
import { getDb, getSourceById } from "@/lib/db";
import { ingestSingleSource } from "@/lib/ingest";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  code: z.string().trim().min(2).max(3),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Valid country code is required." }, { status: 400 });
    }

    const country = getCountryByCode(parsed.data.code);
    if (!country) {
      return NextResponse.json({ error: "Unsupported country code." }, { status: 404 });
    }

    const id = `country-${country.code.toLowerCase()}`;
    const feedUrl = getCountryFeedUrl(country);
    const category = country.code === "IN" ? "India" : "World";
    const sourceName = `${country.flag} ${country.name} News`;

    const db = getDb();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO sources (id, name, url, type, category, color, enabled, is_custom, created_at)
      VALUES (?, ?, ?, 'rss', ?, ?, 1, 1, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        url = excluded.url,
        category = excluded.category,
        color = excluded.color,
        enabled = 1
    `).run(id, sourceName, feedUrl, category, country.color, now);

    const source = getSourceById(id)!;
    const result = await ingestSingleSource(source);

    return NextResponse.json({
      country,
      source: getSourceById(id),
      ingest: result,
    });
  } catch (err) {
    console.error("POST /api/location/country-news error:", err);
    return NextResponse.json({ error: "Could not fetch country news" }, { status: 500 });
  }
}
