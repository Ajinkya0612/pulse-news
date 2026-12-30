import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { DEFAULT_SOURCES } from "./sources-seed";
import type {
  AppStatus,
  ArticleRecord,
  Category,
  CategoryCount,
  DeliverySettings,
  DigestRecord,
  Edition,
  SortOption,
  SourceRecord,
  SourceType,
  SummaryMode,
  TimeRange,
  TopicCount,
  WatchlistItem,
} from "./types";
import { getActiveAiMode, inferReadingAngle } from "./ai";
import { clusterArticles } from "./cluster";
import { getCountryByCode } from "./countries";
import { detectArticleLocation, haversineKm } from "./geo";

const DATA_DIR = process.env.DATA_DIR?.trim() || path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "ai-pulse.db");

declare global {
  var __aiPulseDb: DatabaseSync | undefined;
}

function initSchema(db: DatabaseSync) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS sources (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      url TEXT NOT NULL UNIQUE,
      type TEXT NOT NULL DEFAULT 'rss',
      category TEXT NOT NULL DEFAULT 'Products',
      color TEXT NOT NULL DEFAULT '#2563EB',
      enabled INTEGER NOT NULL DEFAULT 1,
      is_custom INTEGER NOT NULL DEFAULT 0,
      last_fetched_at TEXT,
      last_status TEXT,
      last_error TEXT,
      item_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS articles (
      id TEXT PRIMARY KEY,
      source_id TEXT NOT NULL,
      title TEXT NOT NULL,
      url TEXT NOT NULL UNIQUE,
      author TEXT,
      image_url TEXT,
      raw_excerpt TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL,
      summary_mode TEXT NOT NULL DEFAULT 'extractive',
      key_points TEXT NOT NULL DEFAULT '[]',
      topics TEXT NOT NULL DEFAULT '[]',
      category TEXT NOT NULL,
      published_at TEXT NOT NULL,
      fetched_at TEXT NOT NULL,
      reading_time_min INTEGER NOT NULL DEFAULT 2,
      hn_points INTEGER NOT NULL DEFAULT 0,
      hn_comments INTEGER NOT NULL DEFAULT 0,
      hn_url TEXT,
      trending_score REAL NOT NULL DEFAULT 0,
      is_bookmarked INTEGER NOT NULL DEFAULT 0,
      bookmarked_at TEXT,
      is_read INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (source_id) REFERENCES sources(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_articles_published ON articles(published_at DESC);
    CREATE INDEX IF NOT EXISTS idx_articles_trending ON articles(trending_score DESC);
    CREATE INDEX IF NOT EXISTS idx_articles_source ON articles(source_id);
    CREATE INDEX IF NOT EXISTS idx_articles_category ON articles(category);
    CREATE INDEX IF NOT EXISTS idx_articles_bookmarked ON articles(is_bookmarked);

    CREATE TABLE IF NOT EXISTS digests (
      date TEXT PRIMARY KEY,
      headline TEXT NOT NULL,
      overview TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT 'extractive',
      top_topics TEXT NOT NULL DEFAULT '[]',
      article_ids TEXT NOT NULL DEFAULT '[]',
      generated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS watchlist (
      id TEXT PRIMARY KEY,
      keyword TEXT NOT NULL UNIQUE COLLATE NOCASE,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_signals (
      kind TEXT NOT NULL,
      value TEXT NOT NULL,
      weight REAL NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (kind, value)
    );

    CREATE TABLE IF NOT EXISTS delivery_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      discord_webhook_url TEXT NOT NULL DEFAULT '',
      telegram_bot_token TEXT NOT NULL DEFAULT '',
      telegram_chat_id TEXT NOT NULL DEFAULT '',
      email_to TEXT NOT NULL DEFAULT '',
      resend_api_key TEXT NOT NULL DEFAULT '',
      custom_webhook_url TEXT NOT NULL DEFAULT '',
      schedule_time TEXT NOT NULL DEFAULT '08:00',
      last_delivered_at TEXT,
      last_delivery_status TEXT,
      updated_at TEXT
    );
  `);

  // Ensure all default sources exist (idempotent) and update built-in categories
  const insert = db.prepare(`
    INSERT OR IGNORE INTO sources (id, name, url, type, category, color, enabled, is_custom, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?)
  `);
  const updateCat = db.prepare(`
    UPDATE sources SET name = ?, category = ?, color = ? WHERE id = ? AND is_custom = 0
  `);
  const now = new Date().toISOString();
  for (const s of DEFAULT_SOURCES) {
    insert.run(s.id, s.name, s.url, s.type, s.category, s.color, now);
    updateCat.run(s.name, s.category, s.color, s.id);
  }

  // Migrate any legacy AI-only article categories cleanly
  const migrations: Array<[string, string]> = [
    ["Models", "AI"],
    ["Products", "Tech"],
    ["Open Source", "Tech"],
    ["Startups", "Business"],
    ["Policy", "Politics"],
    ["Community", "Tech"],
    ["Research", "Science"],
  ];
  const migrateStmt = db.prepare("UPDATE articles SET category = ? WHERE category = ?");
  for (const [oldCat, newCat] of migrations) {
    migrateStmt.run(newCat, oldCat);
  }
}

export function getDb(): DatabaseSync {
  if (!globalThis.__aiPulseDb) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const db = new DatabaseSync(DB_PATH);
    initSchema(db);
    globalThis.__aiPulseDb = db;
  }
  return globalThis.__aiPulseDb;
}

export function hashArticleUrl(url: string): string {
  return crypto.createHash("sha256").update(url.trim().toLowerCase()).digest("hex").slice(0, 20);
}

function safeParseArray<T>(raw: unknown, fallback: T[] = []): T[] {
  if (typeof raw !== "string") return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

function mapSource(row: Record<string, unknown>): SourceRecord {
  return {
    id: String(row.id),
    name: String(row.name),
    url: String(row.url),
    type: (row.type as SourceType) || "rss",
    category: (row.category as Category) || "Products",
    color: String(row.color || "#2563EB"),
    enabled: Number(row.enabled) === 1,
    isCustom: Number(row.is_custom) === 1,
    lastFetchedAt: row.last_fetched_at ? String(row.last_fetched_at) : null,
    lastStatus: row.last_status === "ok" || row.last_status === "error" ? row.last_status : null,
    lastError: row.last_error ? String(row.last_error) : null,
    itemCount: Number(row.article_count ?? row.item_count ?? 0),
    createdAt: String(row.created_at),
  };
}

function mapArticle(row: Record<string, unknown>): ArticleRecord {
  const title = String(row.title);
  const rawExcerpt = String(row.raw_excerpt ?? "");
  const publishedAt = String(row.published_at);
  const sourceType = (row.source_type as SourceType) || "rss";
  return {
    id: String(row.id),
    sourceId: String(row.source_id),
    sourceName: String(row.source_name ?? "Unknown"),
    sourceColor: String(row.source_color ?? "#2563EB"),
    sourceType,
    title,
    url: String(row.url),
    author: row.author ? String(row.author) : null,
    imageUrl: row.image_url ? String(row.image_url) : null,
    rawExcerpt,
    summary: String(row.summary ?? ""),
    summaryMode: (row.summary_mode as SummaryMode) || "extractive",
    keyPoints: safeParseArray<string>(row.key_points),
    topics: safeParseArray<string>(row.topics),
    category: (row.category as Category) || "World",
    publishedAt,
    fetchedAt: String(row.fetched_at),
    readingTimeMin: Number(row.reading_time_min ?? 2),
    hnPoints: Number(row.hn_points ?? 0),
    hnComments: Number(row.hn_comments ?? 0),
    hnUrl: row.hn_url ? String(row.hn_url) : null,
    trendingScore: Number(row.trending_score ?? 0),
    isBookmarked: Number(row.is_bookmarked) === 1,
    bookmarkedAt: row.bookmarked_at ? String(row.bookmarked_at) : null,
    isRead: Number(row.is_read) === 1,
    angle: inferReadingAngle(title, rawExcerpt, publishedAt, sourceType),
  };
}

export function listSources(): SourceRecord[] {
  const db = getDb();
  const rows = db
    .prepare(`
      SELECT s.*, COUNT(a.id) AS article_count
      FROM sources s
      LEFT JOIN articles a ON a.source_id = s.id
      GROUP BY s.id
      ORDER BY
        CASE
          WHEN s.enabled = 1 AND s.last_status = 'error' THEN 0
          WHEN s.last_status = 'error' THEN 1
          ELSE 2
        END ASC,
        s.is_custom ASC,
        s.name ASC
    `)
    .all();
  return rows.map(mapSource);
}

export function getSourceById(id: string): SourceRecord | null {
  const db = getDb();
  const row = db
    .prepare(`
      SELECT s.*, COUNT(a.id) AS article_count
      FROM sources s
      LEFT JOIN articles a ON a.source_id = s.id
      WHERE s.id = ?
      GROUP BY s.id
    `)
    .get(id);
  return row ? mapSource(row) : null;
}

export function createSource(input: {
  name: string;
  url: string;
  category: Category;
  color: string;
  type?: SourceType;
}): SourceRecord {
  const db = getDb();
  const slugBase = input.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 28);
  const id = `${slugBase || "feed"}-${crypto.randomBytes(3).toString("hex")}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO sources (id, name, url, type, category, color, enabled, is_custom, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, 1, ?)
  `).run(id, input.name.trim(), input.url.trim(), input.type ?? "rss", input.category, input.color, now);
  return getSourceById(id)!;
}

export function updateSource(
  id: string,
  patch: { enabled?: boolean; name?: string; category?: Category; color?: string }
): SourceRecord | null {
  const existing = getSourceById(id);
  if (!existing) return null;
  const db = getDb();
  db.prepare(`
    UPDATE sources
    SET enabled = ?, name = ?, category = ?, color = ?
    WHERE id = ?
  `).run(
    patch.enabled === undefined ? (existing.enabled ? 1 : 0) : patch.enabled ? 1 : 0,
    patch.name !== undefined ? patch.name.trim() : existing.name,
    patch.category ?? existing.category,
    patch.color ?? existing.color,
    id
  );
  return getSourceById(id);
}

export function deleteSource(id: string): boolean {
  const db = getDb();
  const result = db.prepare("DELETE FROM sources WHERE id = ?").run(id);
  return Number(result.changes) > 0;
}

export function recordSourceFetchStatus(
  id: string,
  status: "ok" | "error",
  error: string | null
) {
  const db = getDb();
  const now = new Date().toISOString();
  const countRow = db
    .prepare("SELECT COUNT(*) AS count FROM articles WHERE source_id = ?")
    .get(id) as { count: number } | undefined;
  db.prepare(`
    UPDATE sources
    SET last_fetched_at = ?, last_status = ?, last_error = ?, item_count = ?
    WHERE id = ?
  `).run(now, status, error, Number(countRow?.count ?? 0), id);
}

export function upsertArticle(input: {
  sourceId: string;
  title: string;
  url: string;
  author: string | null;
  imageUrl: string | null;
  rawExcerpt: string;
  summary: string;
  summaryMode: SummaryMode;
  keyPoints: string[];
  topics: string[];
  category: Category;
  publishedAt: string;
  readingTimeMin: number;
  hnPoints: number;
  hnComments: number;
  hnUrl: string | null;
  trendingScore: number;
}): "added" | "updated" {
  const db = getDb();
  const id = hashArticleUrl(input.url);
  const existing = db
    .prepare("SELECT id, image_url, hn_points, hn_comments, summary_mode FROM articles WHERE id = ? OR url = ?")
    .get(id, input.url);
  const now = new Date().toISOString();

  if (existing) {
    const bestImage = input.imageUrl || (existing.image_url ? String(existing.image_url) : null);
    const bestPoints = Math.max(input.hnPoints, Number(existing.hn_points ?? 0));
    const bestComments = Math.max(input.hnComments, Number(existing.hn_comments ?? 0));
    const keepSummary = existing.summary_mode !== "extractive";

    if (keepSummary) {
      db.prepare(`
        UPDATE articles
        SET image_url = ?, hn_points = ?, hn_comments = ?, hn_url = COALESCE(?, hn_url), trending_score = ?
        WHERE id = ?
      `).run(bestImage, bestPoints, bestComments, input.hnUrl, input.trendingScore, String(existing.id));
    } else {
      db.prepare(`
        UPDATE articles
        SET image_url = ?, hn_points = ?, hn_comments = ?, hn_url = COALESCE(?, hn_url), trending_score = ?, fetched_at = ?
        WHERE id = ?
      `).run(bestImage, bestPoints, bestComments, input.hnUrl, input.trendingScore, now, String(existing.id));
    }
    return "updated";
  }

  db.prepare(`
    INSERT INTO articles (
      id, source_id, title, url, author, image_url, raw_excerpt, summary, summary_mode,
      key_points, topics, category, published_at, fetched_at, reading_time_min,
      hn_points, hn_comments, hn_url, trending_score
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.sourceId,
    input.title,
    input.url,
    input.author,
    input.imageUrl,
    input.rawExcerpt,
    input.summary,
    input.summaryMode,
    JSON.stringify(input.keyPoints),
    JSON.stringify(input.topics),
    input.category,
    input.publishedAt,
    now,
    input.readingTimeMin,
    input.hnPoints,
    input.hnComments,
    input.hnUrl,
    input.trendingScore
  );
  return "added";
}

function getRangeCutoff(range: TimeRange | undefined): string | null {
  if (!range || range === "all") return null;
  const ms = range === "24h" ? 24 * 36e5 : range === "7d" ? 7 * 24 * 36e5 : 30 * 24 * 36e5;
  return new Date(Date.now() - ms).toISOString();
}

const INDIA_SOURCE_IDS = [
  "toi-top",
  "toi-india",
  "toi-business",
  "toi-sports",
  "toi-tech",
  "toi-entertainment",
  "the-hindu",
  "espncricinfo",
];

function annotateWatchlist(articles: ArticleRecord[], keywords: string[]): ArticleRecord[] {
  if (keywords.length === 0) return articles;
  const lowered = keywords.map((k) => ({ raw: k, low: k.toLowerCase() }));
  return articles.map((a) => {
    const haystack = `${a.title} ${a.summary} ${a.topics.join(" ")}`.toLowerCase();
    const matched = lowered.filter((k) => haystack.includes(k.low)).map((k) => k.raw);
    return matched.length > 0 ? { ...a, matchedKeywords: matched } : a;
  });
}

export function queryArticles(params: {
  q?: string;
  category?: string;
  sourceId?: string;
  topic?: string;
  sort?: SortOption;
  bookmarked?: boolean;
  read?: "read" | "unread";
  range?: TimeRange;
  edition?: Edition;
  country?: string;
  cluster?: boolean;
  watchlistOnly?: boolean;
  lat?: number;
  lon?: number;
  city?: string;
  limit?: number;
  offset?: number;
}): {
  articles: ArticleRecord[];
  total: number;
  trendingTopics: TopicCount[];
  categoryCounts: CategoryCount[];
} {
  const db = getDb();
  const where: string[] = [];
  const args: Array<string | number> = [];

  if (params.q && params.q.trim()) {
    const pattern = `%${params.q.trim()}%`;
    where.push("(a.title LIKE ? OR a.summary LIKE ? OR a.topics LIKE ? OR s.name LIKE ?)");
    args.push(pattern, pattern, pattern, pattern);
  }
  if (params.category && params.category !== "All") {
    where.push("a.category = ?");
    args.push(params.category);
  }
  if (params.sourceId && params.sourceId !== "all") {
    where.push("a.source_id = ?");
    args.push(params.sourceId);
  }
  if (params.topic && params.topic.trim()) {
    where.push("a.topics LIKE ?");
    args.push(`%"${params.topic.trim()}"%`);
  }
  if (params.bookmarked) {
    where.push("a.is_bookmarked = 1");
  }
  if (params.read === "read") {
    where.push("a.is_read = 1");
  } else if (params.read === "unread") {
    where.push("a.is_read = 0");
  }
  const cutoff = getRangeCutoff(params.range);
  if (cutoff) {
    where.push("a.published_at >= ?");
    args.push(cutoff);
  }
  if (params.country && params.country !== "ALL") {
    const entry = getCountryByCode(params.country);
    if (entry) {
      const sid = `country-${entry.code.toLowerCase()}`;
      const p = `%${entry.name}%`;
      where.push("(a.source_id = ? OR a.title LIKE ? OR a.summary LIKE ? OR a.topics LIKE ?)");
      args.push(sid, p, p, p);
    }
  } else if (params.edition === "india") {
    const placeholders = INDIA_SOURCE_IDS.map(() => "?").join(",");
    where.push(`(a.source_id IN (${placeholders}) OR a.category = 'India' OR a.topics LIKE '%"India"%')`);
    args.push(...INDIA_SOURCE_IDS);
  } else if (params.edition === "global") {
    where.push("a.category != 'India'");
  }

  const watchlistKeywords = getWatchlistKeywords();
  if (params.watchlistOnly) {
    if (watchlistKeywords.length === 0) {
      return { articles: [], total: 0, trendingTopics: [], categoryCounts: [] };
    }
    const kwClauses = watchlistKeywords.map(() => "(a.title LIKE ? OR a.summary LIKE ? OR a.topics LIKE ?)");
    where.push(`(${kwClauses.join(" OR ")})`);
    for (const kw of watchlistKeywords) {
      const p = `%${kw}%`;
      args.push(p, p, p);
    }
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const sort: SortOption = params.sort ?? "trending";
  const orderBy =
    sort === "latest"
      ? "a.published_at DESC"
      : sort === "discussed"
        ? "(a.hn_points + a.hn_comments * 2) DESC, a.trending_score DESC"
        : "a.trending_score DESC, a.published_at DESC";

  const limit = Math.max(1, Math.min(100, params.limit ?? 30));
  const offset = Math.max(0, params.offset ?? 0);

  const countRow = db
    .prepare(`SELECT COUNT(*) AS count FROM articles a JOIN sources s ON s.id = a.source_id ${whereSql}`)
    .get(...args) as { count: number } | undefined;

  const shouldPersonalize = sort === "foryou";
  const shouldSortByDistance = sort === "nearme" && Number.isFinite(params.lat) && Number.isFinite(params.lon);
  const hasUserCoords = Number.isFinite(params.lat) && Number.isFinite(params.lon);
  const shouldCluster = Boolean(params.cluster && !params.bookmarked && !params.q);
  const fetchLimit = shouldSortByDistance
    ? 500
    : shouldPersonalize
      ? 220
      : shouldCluster
        ? Math.min(220, offset + limit + 60)
        : limit;
  const fetchOffset = shouldSortByDistance || shouldPersonalize || shouldCluster ? 0 : offset;

  const rows = db
    .prepare(`
      SELECT a.*, s.name AS source_name, s.color AS source_color, s.type AS source_type
      FROM articles a
      JOIN sources s ON s.id = a.source_id
      ${whereSql}
      ORDER BY ${orderBy}
      LIMIT ? OFFSET ?
    `)
    .all(...args, fetchLimit, fetchOffset);

  let mapped = annotateWatchlist(rows.map(mapArticle), watchlistKeywords);

  if (hasUserCoords) {
    const userLat = Number(params.lat);
    const userLon = Number(params.lon);
    const userCity = params.city ? { name: params.city, lat: userLat, lon: userLon } : undefined;
    mapped = mapped.map((a) => {
      const loc = detectArticleLocation(a.title, a.summary, a.sourceId, userCity);
      const distanceKm = haversineKm(userLat, userLon, loc.lat, loc.lon);
      return {
        ...a,
        locationLabel: loc.name,
        distanceKm,
      };
    });
  }

  if (shouldSortByDistance) {
    mapped = mapped.sort((a, b) => {
      const da = a.distanceKm ?? 99999;
      const db = b.distanceKm ?? 99999;
      // Bucket slightly so stories inside the same city/radius sort by recency/trending
      const bucketA = da <= 25 ? 0 : Math.floor(da / 50) * 50;
      const bucketB = db <= 25 ? 0 : Math.floor(db / 50) * 50;
      if (bucketA !== bucketB) return bucketA - bucketB;
      return b.trendingScore - a.trendingScore;
    });
  } else if (shouldPersonalize) {
    const signalMap = getSignalWeights();
    mapped = mapped
      .map((a) => {
        let boost = (signalMap.get(`category:${a.category}`) ?? 0) * 4.5;
        for (const t of a.topics) {
          boost += (signalMap.get(`topic:${t}`) ?? 0) * 3.0;
        }
        if (a.matchedKeywords?.length) {
          boost += a.matchedKeywords.length * 18;
        }
        if (!a.isRead) boost += 4;
        const personalScore = Math.round((a.trendingScore + Math.min(boost, 65)) * 10) / 10;
        return { ...a, personalScore };
      })
      .sort((a, b) => (b.personalScore ?? b.trendingScore) - (a.personalScore ?? a.trendingScore));
  }

  let total = Number(countRow?.count ?? 0);
  if (shouldCluster && !shouldSortByDistance) {
    mapped = clusterArticles(mapped);
    total = Math.max(mapped.length, total - Math.max(0, rows.length - mapped.length));
  }

  if (shouldSortByDistance || shouldPersonalize || shouldCluster) {
    mapped = mapped.slice(offset, offset + limit);
  }

  const recentCutoff = cutoff ?? new Date(Date.now() - 7 * 24 * 36e5).toISOString();
  const topicRows = db
    .prepare("SELECT topics FROM articles WHERE published_at >= ?")
    .all(recentCutoff);
  const topicMap = new Map<string, number>();
  for (const r of topicRows) {
    for (const t of safeParseArray<string>(r.topics)) {
      if (!t || t === "Headlines") continue;
      topicMap.set(t, (topicMap.get(t) ?? 0) + 1);
    }
  }
  const trendingTopics = Array.from(topicMap.entries())
    .map(([topic, count]) => ({ topic, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 16);

  const catRows = db
    .prepare("SELECT category, COUNT(*) AS count FROM articles GROUP BY category ORDER BY count DESC")
    .all();
  const categoryCounts = catRows.map((r) => ({
    category: String(r.category),
    count: Number(r.count),
  }));

  return {
    articles: mapped,
    total,
    trendingTopics,
    categoryCounts,
  };
}

export function getArticleById(id: string): ArticleRecord | null {
  const db = getDb();
  const row = db
    .prepare(`
      SELECT a.*, s.name AS source_name, s.color AS source_color, s.type AS source_type
      FROM articles a
      JOIN sources s ON s.id = a.source_id
      WHERE a.id = ?
    `)
    .get(id);
  return row ? mapArticle(row) : null;
}

export function updateArticleFlags(
  id: string,
  patch: { isBookmarked?: boolean; isRead?: boolean }
): ArticleRecord | null {
  const existing = getArticleById(id);
  if (!existing) return null;
  const db = getDb();
  const nextBookmarked = patch.isBookmarked === undefined ? existing.isBookmarked : patch.isBookmarked;
  const nextRead = patch.isRead === undefined ? existing.isRead : patch.isRead;
  const bookmarkedAt = nextBookmarked
    ? existing.bookmarkedAt ?? new Date().toISOString()
    : null;

  db.prepare(`
    UPDATE articles
    SET is_bookmarked = ?, bookmarked_at = ?, is_read = ?
    WHERE id = ?
  `).run(nextBookmarked ? 1 : 0, bookmarkedAt, nextRead ? 1 : 0, id);

  // Record personalization signals for "For You" ranking
  if (patch.isBookmarked === true && !existing.isBookmarked) {
    bumpSignal("category", existing.category, 3.0);
    for (const t of existing.topics) bumpSignal("topic", t, 2.5);
  } else if (patch.isRead === true && !existing.isRead) {
    bumpSignal("category", existing.category, 1.0);
    for (const t of existing.topics) bumpSignal("topic", t, 0.8);
  }

  return getArticleById(id);
}

export function updateArticleSummary(
  id: string,
  summary: string,
  keyPoints: string[],
  mode: SummaryMode,
  rawExcerpt?: string
): ArticleRecord | null {
  const db = getDb();
  if (rawExcerpt && rawExcerpt.trim()) {
    db.prepare(`
      UPDATE articles
      SET summary = ?, key_points = ?, summary_mode = ?, raw_excerpt = ?
      WHERE id = ?
    `).run(summary, JSON.stringify(keyPoints), mode, rawExcerpt.trim().slice(0, 3500), id);
  } else {
    db.prepare(`
      UPDATE articles
      SET summary = ?, key_points = ?, summary_mode = ?
      WHERE id = ?
    `).run(summary, JSON.stringify(keyPoints), mode, id);
  }
  return getArticleById(id);
}

export function getRecentTopicFrequencyMap(hours = 48): Map<string, number> {
  const db = getDb();
  const cutoff = new Date(Date.now() - hours * 36e5).toISOString();
  const rows = db.prepare("SELECT topics FROM articles WHERE published_at >= ?").all(cutoff);
  const map = new Map<string, number>();
  for (const row of rows) {
    for (const topic of safeParseArray<string>(row.topics)) {
      map.set(topic, (map.get(topic) ?? 0) + 1);
    }
  }
  return map;
}

export function getArticlesForDate(dateStr: string): ArticleRecord[] {
  const db = getDb();
  const start = `${dateStr}T00:00:00.000Z`;
  const end = `${dateStr}T23:59:59.999Z`;
  let rows = db
    .prepare(`
      SELECT a.*, s.name AS source_name, s.color AS source_color, s.type AS source_type
      FROM articles a
      JOIN sources s ON s.id = a.source_id
      WHERE a.published_at >= ? AND a.published_at <= ?
      ORDER BY a.trending_score DESC, a.published_at DESC
      LIMIT 150
    `)
    .all(start, end);

  if (rows.length < 15 && dateStr === new Date().toISOString().slice(0, 10)) {
    const cutoff = new Date(Date.now() - 7 * 24 * 36e5).toISOString();
    rows = db
      .prepare(`
        SELECT a.*, s.name AS source_name, s.color AS source_color, s.type AS source_type
        FROM articles a
        JOIN sources s ON s.id = a.source_id
        WHERE a.published_at >= ?
        ORDER BY a.trending_score DESC, a.published_at DESC
        LIMIT 150
      `)
      .all(cutoff);
  }
  if (rows.length < 10 && dateStr === new Date().toISOString().slice(0, 10)) {
    rows = db
      .prepare(`
        SELECT a.*, s.name AS source_name, s.color AS source_color, s.type AS source_type
        FROM articles a
        JOIN sources s ON s.id = a.source_id
        ORDER BY a.trending_score DESC, a.published_at DESC
        LIMIT 150
      `)
      .all();
  }
  return rows.map(mapArticle);
}

export function getAvailableDigestDates(): string[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT DISTINCT substr(published_at, 1, 10) AS day FROM articles ORDER BY day DESC LIMIT 14")
    .all();
  return rows.map((r) => String(r.day)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
}

export function getSavedDigest(dateStr: string): DigestRecord | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM digests WHERE date = ?").get(dateStr);
  if (!row) return null;
  const articleIds = safeParseArray<string>(row.article_ids);
  const articles = articleIds
    .map((id) => getArticleById(id))
    .filter((a): a is ArticleRecord => a !== null);

  if (articles.length === 0) return null;

  const catMap = new Map<string, number>();
  for (const a of articles) {
    catMap.set(a.category, (catMap.get(a.category) ?? 0) + 1);
  }

  return {
    date: String(row.date),
    headline: String(row.headline),
    overview: String(row.overview),
    mode: (row.mode as SummaryMode) || "extractive",
    topTopics: safeParseArray<TopicCount>(row.top_topics),
    articles,
    categoryBreakdown: Array.from(catMap.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count),
    generatedAt: String(row.generated_at),
  };
}

export function saveDigest(digest: {
  date: string;
  headline: string;
  overview: string;
  mode: SummaryMode;
  topTopics: TopicCount[];
  articleIds: string[];
}): void {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO digests (date, headline, overview, mode, top_topics, article_ids, generated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(date) DO UPDATE SET
      headline = excluded.headline,
      overview = excluded.overview,
      mode = excluded.mode,
      top_topics = excluded.top_topics,
      article_ids = excluded.article_ids,
      generated_at = excluded.generated_at
  `).run(
    digest.date,
    digest.headline,
    digest.overview,
    digest.mode,
    JSON.stringify(digest.topTopics),
    JSON.stringify(digest.articleIds),
    now
  );
}

export function getAppStatus(): AppStatus {
  const db = getDb();
  const totalArticles = Number(
    (db.prepare("SELECT COUNT(*) AS count FROM articles").get() as { count: number } | undefined)?.count ?? 0
  );
  const totalBookmarked = Number(
    (db.prepare("SELECT COUNT(*) AS count FROM articles WHERE is_bookmarked = 1").get() as { count: number } | undefined)
      ?.count ?? 0
  );
  const sources = listSources();
  const enabledSources = sources.filter((s) => s.enabled).length;
  const healthySources = sources.filter((s) => s.lastStatus === "ok").length;
  const errorSources = sources.filter((s) => s.enabled && s.lastStatus === "error").length;
  const lastRow = db
    .prepare("SELECT MAX(last_fetched_at) AS last FROM sources")
    .get() as { last: string | null } | undefined;

  const watchlistItems = listWatchlist();
  const watchlistMatches = watchlistItems.reduce((sum, w) => sum + w.matchCount, 0);
  const signalCount = Number(
    (db.prepare("SELECT COUNT(*) AS count FROM user_signals").get() as { count: number } | undefined)?.count ?? 0
  );

  const ai = getActiveAiMode();
  return {
    totalArticles,
    totalBookmarked,
    totalSources: sources.length,
    enabledSources,
    healthySources,
    errorSources,
    lastFetchedAt: lastRow?.last ? String(lastRow.last) : null,
    aiMode: ai.mode,
    aiLabel: ai.label,
    watchlistCount: watchlistItems.length,
    watchlistMatches,
    signalCount,
  };
}

// --- Personalization signals ---

export function bumpSignal(kind: "category" | "topic", value: string, delta = 1) {
  if (!value || value === "Headlines") return;
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO user_signals (kind, value, weight, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(kind, value) DO UPDATE SET
      weight = MIN(40, user_signals.weight + excluded.weight),
      updated_at = excluded.updated_at
  `).run(kind, value, delta, now);
}

export function getSignalWeights(): Map<string, number> {
  const db = getDb();
  const rows = db.prepare("SELECT kind, value, weight FROM user_signals").all();
  const map = new Map<string, number>();
  for (const r of rows) {
    map.set(`${String(r.kind)}:${String(r.value)}`, Number(r.weight));
  }
  return map;
}

// --- Watchlist / Keyword Alerts ---

export function getWatchlistKeywords(): string[] {
  const db = getDb();
  const rows = db.prepare("SELECT keyword FROM watchlist ORDER BY created_at DESC").all();
  return rows.map((r) => String(r.keyword));
}

export function listWatchlist(): WatchlistItem[] {
  const db = getDb();
  const rows = db.prepare("SELECT id, keyword, created_at FROM watchlist ORDER BY created_at DESC").all();
  return rows.map((r) => {
    const keyword = String(r.keyword);
    const pattern = `%${keyword}%`;
    const matchRow = db
      .prepare("SELECT COUNT(*) AS count FROM articles WHERE title LIKE ? OR summary LIKE ? OR topics LIKE ?")
      .get(pattern, pattern, pattern) as { count: number } | undefined;
    return {
      id: String(r.id),
      keyword,
      matchCount: Number(matchRow?.count ?? 0),
      createdAt: String(r.created_at),
    };
  });
}

export function addWatchlistKeyword(keyword: string): WatchlistItem {
  const db = getDb();
  const clean = keyword.trim().slice(0, 40);
  const id = crypto.createHash("sha256").update(clean.toLowerCase()).digest("hex").slice(0, 12);
  const now = new Date().toISOString();
  db.prepare("INSERT OR IGNORE INTO watchlist (id, keyword, created_at) VALUES (?, ?, ?)").run(id, clean, now);
  bumpSignal("topic", clean, 4.0);
  return listWatchlist().find((w) => w.keyword.toLowerCase() === clean.toLowerCase())!;
}

export function deleteWatchlistKeyword(id: string): boolean {
  const db = getDb();
  const result = db.prepare("DELETE FROM watchlist WHERE id = ?").run(id);
  return Number(result.changes) > 0;
}

// --- Breaking News Ticker ---

export function getBreakingNews(limit = 10): ArticleRecord[] {
  const db = getDb();
  const rows = db
    .prepare(`
      SELECT a.*, s.name AS source_name, s.color AS source_color, s.type AS source_type
      FROM articles a
      JOIN sources s ON s.id = a.source_id
      ORDER BY a.published_at DESC
      LIMIT ?
    `)
    .all(limit);
  return rows.map(mapArticle);
}

// --- Ask the News Search ---

export function searchRelevantArticles(question: string, limit = 8): ArticleRecord[] {
  const db = getDb();
  const stop = new Set([
    "what", "when", "where", "which", "who", "whom", "whose", "why", "how",
    "happened", "today", "news", "about", "tell", "give", "summarize", "summary",
    "latest", "recent", "this", "week", "the", "and", "for", "with", "from", "are",
    "was", "were", "has", "have", "any", "some", "can", "you", "show", "update", "updates",
  ]);
  const tokens = question
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !stop.has(t));

  if (tokens.length === 0) {
    return getBreakingNews(limit);
  }

  const rows = db
    .prepare(`
      SELECT a.*, s.name AS source_name, s.color AS source_color, s.type AS source_type
      FROM articles a
      JOIN sources s ON s.id = a.source_id
      ORDER BY a.published_at DESC
      LIMIT 400
    `)
    .all();

  const scored = rows
    .map((r) => {
      const article = mapArticle(r);
      const titleLow = article.title.toLowerCase();
      const bodyLow = `${article.summary} ${article.topics.join(" ")} ${article.category} ${article.sourceName}`.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (titleLow.includes(tok)) score += 5;
        if (bodyLow.includes(tok)) score += 2;
      }
      if (score > 0) {
        score += Math.min(2, article.trendingScore / 80);
      }
      return { article, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return scored.map((s) => s.article);
}

// --- Digest Delivery Settings ---

export function getDeliverySettings(): DeliverySettings {
  const db = getDb();
  const row = db.prepare("SELECT * FROM delivery_settings WHERE id = 1").get();
  if (!row) {
    return {
      discordWebhookUrl: process.env.DISCORD_WEBHOOK_URL?.trim() ?? "",
      telegramBotToken: process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "",
      telegramChatId: process.env.TELEGRAM_CHAT_ID?.trim() ?? "",
      emailTo: process.env.DIGEST_EMAIL_TO?.trim() ?? "",
      resendApiKey: process.env.RESEND_API_KEY?.trim() ?? "",
      customWebhookUrl: "",
      scheduleTime: "08:00",
      lastDeliveredAt: null,
      lastDeliveryStatus: null,
      updatedAt: null,
    };
  }
  return {
    discordWebhookUrl: String(row.discord_webhook_url ?? ""),
    telegramBotToken: String(row.telegram_bot_token ?? ""),
    telegramChatId: String(row.telegram_chat_id ?? ""),
    emailTo: String(row.email_to ?? ""),
    resendApiKey: String(row.resend_api_key ?? ""),
    customWebhookUrl: String(row.custom_webhook_url ?? ""),
    scheduleTime: String(row.schedule_time ?? "08:00"),
    lastDeliveredAt: row.last_delivered_at ? String(row.last_delivered_at) : null,
    lastDeliveryStatus: row.last_delivery_status ? String(row.last_delivery_status) : null,
    updatedAt: row.updated_at ? String(row.updated_at) : null,
  };
}

export function saveDeliverySettings(patch: Partial<DeliverySettings>): DeliverySettings {
  const current = getDeliverySettings();
  const next = { ...current, ...patch };
  const now = new Date().toISOString();
  const db = getDb();
  db.prepare(`
    INSERT INTO delivery_settings (
      id, discord_webhook_url, telegram_bot_token, telegram_chat_id,
      email_to, resend_api_key, custom_webhook_url, schedule_time,
      last_delivered_at, last_delivery_status, updated_at
    ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      discord_webhook_url = excluded.discord_webhook_url,
      telegram_bot_token = excluded.telegram_bot_token,
      telegram_chat_id = excluded.telegram_chat_id,
      email_to = excluded.email_to,
      resend_api_key = excluded.resend_api_key,
      custom_webhook_url = excluded.custom_webhook_url,
      schedule_time = excluded.schedule_time,
      last_delivered_at = excluded.last_delivered_at,
      last_delivery_status = excluded.last_delivery_status,
      updated_at = excluded.updated_at
  `).run(
    next.discordWebhookUrl.trim(),
    next.telegramBotToken.trim(),
    next.telegramChatId.trim(),
    next.emailTo.trim(),
    next.resendApiKey.trim(),
    next.customWebhookUrl.trim(),
    next.scheduleTime || "08:00",
    next.lastDeliveredAt,
    next.lastDeliveryStatus,
    now
  );
  return getDeliverySettings();
}
