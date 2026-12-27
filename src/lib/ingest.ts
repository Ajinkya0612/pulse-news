import Parser from "rss-parser";
import {
  computeTrendingScore,
  extractLocalSummary,
  extractTopics,
  inferCategory,
  stripHtml,
} from "./ai";
import {
  getRecentTopicFrequencyMap,
  getSourceById,
  listSources,
  recordSourceFetchStatus,
  upsertArticle,
} from "./db";
import type { Category, IngestSourceResult, IngestSummary, SourceRecord } from "./types";

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const PUBLISHER_FALLBACK_QUERY: Record<string, { q: string; gl: string }> = {
  "toi-top": { q: "site:timesofindia.indiatimes.com", gl: "IN" },
  "toi-india": { q: "site:timesofindia.indiatimes.com india", gl: "IN" },
  "toi-business": { q: "site:timesofindia.indiatimes.com business", gl: "IN" },
  "toi-sports": { q: "site:timesofindia.indiatimes.com sports", gl: "IN" },
  "toi-tech": { q: "site:timesofindia.indiatimes.com technology", gl: "IN" },
  "toi-entertainment": { q: "site:timesofindia.indiatimes.com entertainment", gl: "IN" },
  espn: { q: "site:espn.com sports", gl: "US" },
  espncricinfo: { q: "site:espncricinfo.com cricket", gl: "IN" },
};

function getGoogleNewsFallbackUrl(source: SourceRecord): string | null {
  const mapped = PUBLISHER_FALLBACK_QUERY[source.id];
  if (mapped) {
    return `https://news.google.com/rss/search?q=${encodeURIComponent(mapped.q)}&hl=en-${mapped.gl}&gl=${mapped.gl}&ceid=${mapped.gl}:en`;
  }
  try {
    const host = new URL(source.url).hostname.replace(/^www\./, "");
    if (host && !host.includes("news.google.com") && !host.includes("arxiv.org")) {
      const catTerm = source.category.toLowerCase();
      const gl = host.includes("indiatimes.com") || host.includes("thehindu.com") ? "IN" : "US";
      const q = `site:${host} ${catTerm}`;
      return `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-${gl}&gl=${gl}&ceid=${gl}:en`;
    }
  } catch {
    // ignore
  }
  return null;
}

function cleanXml(raw: string): string {
  return raw.replace(/^\uFEFF/, "").trim();
}

const parser = new Parser({
  timeout: 12000,
  customFields: {
    item: [
      ["media:content", "mediaContent"],
      ["media:thumbnail", "mediaThumbnail"],
      ["content:encoded", "contentEncoded"],
    ],
  },
  headers: {
    "User-Agent": USER_AGENT,
    Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
  },
});

export function isSafePublicUrl(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    /^169\.254\./.test(host)
  ) {
    return false;
  }
  return true;
}

function normalizeUrl(raw: string): string {
  try {
    const u = new URL(raw.trim());
    // Strip common tracking query params
    for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "ref"]) {
      u.searchParams.delete(key);
    }
    return u.toString();
  } catch {
    return raw.trim();
  }
}

function extractImageFromItem(item: Record<string, unknown>): string | null {
  const enclosure = item.enclosure as { url?: string; type?: string } | undefined;
  if (enclosure?.url && (!enclosure.type || enclosure.type.startsWith("image/"))) {
    if (isSafePublicUrl(enclosure.url)) return enclosure.url;
  }

  const mediaContent = item.mediaContent as { $?: { url?: string; medium?: string } } | Array<{ $?: { url?: string } }> | undefined;
  if (Array.isArray(mediaContent) && mediaContent[0]?.$?.url && isSafePublicUrl(mediaContent[0].$.url)) {
    return mediaContent[0].$.url;
  }
  if (!Array.isArray(mediaContent) && mediaContent?.$?.url && isSafePublicUrl(mediaContent.$.url)) {
    return mediaContent.$.url;
  }

  const mediaThumbnail = item.mediaThumbnail as { $?: { url?: string } } | undefined;
  if (mediaThumbnail?.$?.url && isSafePublicUrl(mediaThumbnail.$.url)) {
    return mediaThumbnail.$.url;
  }

  const html = String(item.contentEncoded ?? item.content ?? item.description ?? "");
  const match = html.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
  if (match?.[1] && isSafePublicUrl(match[1]) && !match[1].includes("pixel") && !match[1].includes("tracking")) {
    return match[1];
  }

  return null;
}

function sanitizePublishedDate(rawDate: string | undefined): string {
  if (!rawDate) return new Date().toISOString();
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return new Date().toISOString();
  // Clamp future dates slightly so broken feeds don't dominate forever
  const now = Date.now();
  if (parsed.getTime() > now + 36e5) {
    return new Date(now).toISOString();
  }
  return parsed.toISOString();
}

async function fetchHackerNewsSource(
  source: SourceRecord,
  topicFreq: Map<string, number>
): Promise<{ added: number; updated: number }> {
  const res = await fetch(source.url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(12000),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from Hacker News API`);
  }
  const data = (await res.json()) as {
    hits?: Array<{
      objectID: string;
      title?: string;
      url?: string;
      story_text?: string;
      author?: string;
      points?: number;
      num_comments?: number;
      created_at?: string;
    }>;
  };
  const hits = data.hits ?? [];
  let added = 0;
  let updated = 0;

  for (const hit of hits.slice(0, 30)) {
    const title = stripHtml(hit.title);
    if (!title) continue;
    const hnUrl = `https://news.ycombinator.com/item?id=${hit.objectID}`;
    const url = normalizeUrl(hit.url || hnUrl);
    if (!isSafePublicUrl(url)) continue;

    const rawText = stripHtml(hit.story_text || "");
    const { summary, keyPoints, readingTimeMin } = extractLocalSummary(
      title,
      rawText || `${title} — trending discussion on Hacker News with ${hit.points ?? 0} points and ${hit.num_comments ?? 0} comments.`
    );
    const topics = extractTopics(title, rawText);
    const category: Category = inferCategory(title, rawText, topics, source.category, source.id);
    const publishedAt = sanitizePublishedDate(hit.created_at);
    const topicHeat = topics.reduce((sum, t) => sum + (topicFreq.get(t) ?? 0), 0);
    const hnPoints = Number(hit.points ?? 0);
    const hnComments = Number(hit.num_comments ?? 0);
    const trendingScore = computeTrendingScore({
      publishedAt,
      hnPoints,
      hnComments,
      topicFrequency: topicHeat,
      hasImage: false,
      sourceType: "hn",
    });

    const outcome = upsertArticle({
      sourceId: source.id,
      title,
      url,
      author: hit.author || null,
      imageUrl: null,
      rawExcerpt: rawText.slice(0, 1200),
      summary,
      summaryMode: "extractive",
      keyPoints,
      topics,
      category,
      publishedAt,
      readingTimeMin,
      hnPoints,
      hnComments,
      hnUrl,
      trendingScore,
    });
    if (outcome === "added") added++;
    else updated++;
  }

  return { added, updated };
}

async function fetchRssSource(
  source: SourceRecord,
  topicFreq: Map<string, number>
): Promise<{ added: number; updated: number }> {
  const fetchHeaders = {
    "User-Agent": USER_AGENT,
    Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
  };

  let res = await fetch(source.url, {
    headers: fetchHeaders,
    signal: AbortSignal.timeout(12000),
    cache: "no-store",
  });

  let feed: Awaited<ReturnType<typeof parser.parseString>> | null = null;
  if (res.ok) {
    const xml = cleanXml(await res.text());
    try {
      feed = await parser.parseString(xml);
    } catch {
      // Some publishers return HTTP 200 with an HTML bot-check/consent page instead of XML.
      feed = null;
    }
  }

  // Fallback to Google News RSS scoped to this publisher when blocked (403/406/429)
  // or when the direct response wasn't valid XML.
  if (!feed) {
    const fallbackUrl =
      res.status === 403 || res.status === 406 || res.status === 429 || res.ok
        ? getGoogleNewsFallbackUrl(source)
        : null;
    if (fallbackUrl) {
      const fbRes = await fetch(fallbackUrl, {
        headers: fetchHeaders,
        signal: AbortSignal.timeout(12000),
        cache: "no-store",
      });
      if (fbRes.ok) {
        const fbXml = cleanXml(await fbRes.text());
        feed = await parser.parseString(fbXml);
      } else {
        throw new Error(`HTTP ${res.ok ? "invalid XML" : res.status} (fallback HTTP ${fbRes.status})`);
      }
    } else if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching feed`);
    } else {
      throw new Error("Unable to parse XML.");
    }
  }

  const items = (feed.items ?? []).slice(0, 18);

  let added = 0;
  let updated = 0;

  for (const item of items) {
    const rawItem = item as unknown as Record<string, unknown>;
    const title = stripHtml(item.title);
    const rawLink = item.link || (typeof rawItem.id === "string" ? rawItem.id : "");
    if (!title || !rawLink) continue;

    const url = normalizeUrl(rawLink);
    if (!isSafePublicUrl(url)) continue;

    const rawBody = String(
      rawItem.contentEncoded ?? item.content ?? item.contentSnippet ?? item.summary ?? rawItem.description ?? ""
    );
    const rawExcerpt = stripHtml(rawBody).slice(0, 1400);
    const { summary, keyPoints, readingTimeMin } = extractLocalSummary(title, rawExcerpt);
    const topics = extractTopics(title, rawExcerpt);
    const category = inferCategory(title, rawExcerpt, topics, source.category, source.id);
    const imageUrl = extractImageFromItem(rawItem);
    const publishedAt = sanitizePublishedDate(item.isoDate || item.pubDate);
    const topicHeat = topics.reduce((sum, t) => sum + (topicFreq.get(t) ?? 0), 0);
    const trendingScore = computeTrendingScore({
      publishedAt,
      hnPoints: 0,
      hnComments: 0,
      topicFrequency: topicHeat,
      hasImage: Boolean(imageUrl),
      sourceType: source.type,
    });

    const author =
      stripHtml(
        typeof item.creator === "string"
          ? item.creator
          : typeof rawItem.author === "string"
            ? rawItem.author
            : ""
      ) || null;

    const outcome = upsertArticle({
      sourceId: source.id,
      title,
      url,
      author,
      imageUrl,
      rawExcerpt,
      summary,
      summaryMode: "extractive",
      keyPoints,
      topics,
      category,
      publishedAt,
      readingTimeMin,
      hnPoints: 0,
      hnComments: 0,
      hnUrl: null,
      trendingScore,
    });
    if (outcome === "added") added++;
    else updated++;
  }

  return { added, updated };
}

export async function validateFeedUrl(url: string): Promise<{ ok: true; title?: string } | { ok: false; error: string }> {
  if (!isSafePublicUrl(url)) {
    return { ok: false, error: "URL must be a public http(s) feed address." };
  }
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
      },
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });
    if (!res.ok) {
      return { ok: false, error: `Feed returned HTTP ${res.status}.` };
    }
    const text = await res.text();
    const feed = await parser.parseString(text);
    return { ok: true, title: feed.title ? stripHtml(feed.title) : undefined };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to parse RSS/Atom feed.",
    };
  }
}

export async function ingestSingleSource(source: SourceRecord): Promise<IngestSourceResult> {
  const topicFreq = getRecentTopicFrequencyMap(48);
  try {
    const stats =
      source.type === "hn"
        ? await fetchHackerNewsSource(source, topicFreq)
        : await fetchRssSource(source, topicFreq);
    recordSourceFetchStatus(source.id, "ok", null);
    return {
      sourceId: source.id,
      sourceName: source.name,
      status: "ok",
      added: stats.added,
      updated: stats.updated,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown fetch error";
    recordSourceFetchStatus(source.id, "error", msg.slice(0, 240));
    return {
      sourceId: source.id,
      sourceName: source.name,
      status: "error",
      added: 0,
      updated: 0,
      error: msg.slice(0, 240),
    };
  }
}

export async function ingestSources(sourceId?: string): Promise<IngestSummary> {
  const targets = sourceId
    ? (() => {
        const s = getSourceById(sourceId);
        return s ? [s] : [];
      })()
    : listSources().filter((s) => s.enabled);

  const results: IngestSourceResult[] = [];
  const concurrency = 8;
  for (let i = 0; i < targets.length; i += concurrency) {
    const batch = targets.slice(i, i + concurrency);
    const settled = await Promise.all(batch.map((source) => ingestSingleSource(source)));
    results.push(...settled);
  }

  return {
    totalAdded: results.reduce((sum, r) => sum + r.added, 0),
    totalUpdated: results.reduce((sum, r) => sum + r.updated, 0),
    succeeded: results.filter((r) => r.status === "ok").length,
    failed: results.filter((r) => r.status === "error").length,
    results,
    ranAt: new Date().toISOString(),
  };
}
