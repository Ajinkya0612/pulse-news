import { NextRequest, NextResponse } from "next/server";
import { generateDigestOverview } from "@/lib/ai";
import {
  getArticlesForDate,
  getAvailableDigestDates,
  getSavedDigest,
  saveDigest,
} from "@/lib/db";
import type { DigestRecord, TopicCount } from "@/lib/types";

export const dynamic = "force-dynamic";

async function buildDigest(dateStr: string, forceRefresh: boolean): Promise<DigestRecord | null> {
  if (!forceRefresh) {
    const cached = getSavedDigest(dateStr);
    if (cached) return cached;
  }

  const articles = getArticlesForDate(dateStr);
  if (articles.length === 0) return null;

  // Diversify the briefing across categories & sources (round-robin) so one
  // prolific outlet never monopolizes the daily digest.
  const byCat = new Map<string, typeof articles>();
  for (const a of articles) {
    const bucket = byCat.get(a.category) ?? [];
    bucket.push(a);
    byCat.set(a.category, bucket);
  }
  const selected: typeof articles = [];
  const usedIds = new Set<string>();
  const usedPerSource = new Map<string, number>();
  const categoryOrder = Array.from(byCat.keys());

  for (let round = 0; round < 3 && selected.length < 15; round++) {
    for (const cat of categoryOrder) {
      if (selected.length >= 15) break;
      const bucket = byCat.get(cat) ?? [];
      const candidate = bucket.find(
        (item) => !usedIds.has(item.id) && (usedPerSource.get(item.sourceId) ?? 0) < 2
      );
      if (candidate) {
        selected.push(candidate);
        usedIds.add(candidate.id);
        usedPerSource.set(candidate.sourceId, (usedPerSource.get(candidate.sourceId) ?? 0) + 1);
      }
    }
  }
  if (selected.length < 15) {
    for (const a of articles) {
      if (selected.length >= 15) break;
      if (!usedIds.has(a.id)) {
        selected.push(a);
        usedIds.add(a.id);
      }
    }
  }

  const digestCatMap = new Map<string, number>();
  const digestTopicMap = new Map<string, number>();
  for (const a of selected) {
    digestCatMap.set(a.category, (digestCatMap.get(a.category) ?? 0) + 1);
    for (const t of a.topics) {
      if (t === "Headlines") continue;
      digestTopicMap.set(t, (digestTopicMap.get(t) ?? 0) + 1);
    }
  }

  const topTopics: TopicCount[] = Array.from(digestTopicMap.entries())
    .map(([topic, count]) => ({ topic, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const { headline, overview, mode } = await generateDigestOverview(dateStr, selected, topTopics);

  saveDigest({
    date: dateStr,
    headline,
    overview,
    mode,
    topTopics,
    articleIds: selected.map((a) => a.id),
  });

  return {
    date: dateStr,
    headline,
    overview,
    mode,
    topTopics,
    articles: selected,
    categoryBreakdown: Array.from(digestCatMap.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count),
    generatedAt: new Date().toISOString(),
  };
}

function resolveDate(raw: string | null): string {
  if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  return new Date().toISOString().slice(0, 10);
}

export async function GET(req: NextRequest) {
  try {
    const dateStr = resolveDate(req.nextUrl.searchParams.get("date"));
    const availableDates = getAvailableDigestDates();
    let digest = await buildDigest(dateStr, false);
    if (!digest && !req.nextUrl.searchParams.get("date") && availableDates[0]) {
      digest = await buildDigest(availableDates[0], false);
    }
    return NextResponse.json({ digest, availableDates });
  } catch (err) {
    console.error("GET /api/digest error:", err);
    return NextResponse.json({ error: "Failed to load daily digest" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    let dateRaw: string | null = null;
    try {
      const body = (await req.json()) as { date?: string };
      if (typeof body?.date === "string") dateRaw = body.date;
    } catch {
      // Allow empty body
    }
    const availableDates = getAvailableDigestDates();
    const dateStr = resolveDate(dateRaw ?? availableDates[0] ?? null);
    const digest = await buildDigest(dateStr, true);
    return NextResponse.json({ digest, availableDates });
  } catch (err) {
    console.error("POST /api/digest error:", err);
    return NextResponse.json({ error: "Failed to regenerate digest" }, { status: 500 });
  }
}
