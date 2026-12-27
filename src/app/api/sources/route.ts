import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSource, listSources } from "@/lib/db";
import { ingestSingleSource, validateFeedUrl } from "@/lib/ingest";
import { CATEGORIES } from "@/lib/types";

export const dynamic = "force-dynamic";

const createSourceSchema = z.object({
  name: z.string().trim().min(2).max(60),
  url: z.string().trim().url().max(500),
  category: z.enum(CATEGORIES),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default("#2563EB"),
});

export async function GET() {
  try {
    return NextResponse.json({ sources: listSources() });
  } catch (err) {
    console.error("GET /api/sources error:", err);
    return NextResponse.json({ error: "Failed to load sources" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = createSourceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please provide a valid source name, RSS URL, and category." },
        { status: 400 }
      );
    }

    const existing = listSources().find(
      (s) => s.url.toLowerCase() === parsed.data.url.toLowerCase()
    );
    if (existing) {
      return NextResponse.json(
        { error: `Feed URL is already tracked as "${existing.name}".` },
        { status: 409 }
      );
    }

    const check = await validateFeedUrl(parsed.data.url);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }

    const source = createSource({
      name: parsed.data.name,
      url: parsed.data.url,
      category: parsed.data.category,
      color: parsed.data.color,
      type: parsed.data.url.includes("arxiv.org") ? "arxiv" : "rss",
    });

    const ingestResult = await ingestSingleSource(source);
    const refreshedSource = listSources().find((s) => s.id === source.id) ?? source;

    return NextResponse.json(
      { source: refreshedSource, ingest: ingestResult, feedTitle: check.title },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/sources error:", err);
    return NextResponse.json({ error: "Failed to add RSS source" }, { status: 500 });
  }
}
