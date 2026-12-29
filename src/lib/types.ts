export const CATEGORIES = [
  "World",
  "India",
  "Politics",
  "Business",
  "Sports",
  "Tech",
  "AI",
  "Science",
  "Entertainment",
  "Health",
] as const;

export type Category = (typeof CATEGORIES)[number];

export type SourceType = "rss" | "hn" | "arxiv";

export type SummaryMode = "extractive" | "gemini" | "openai";

export type SortOption = "trending" | "latest" | "discussed" | "foryou" | "nearme";

export type TimeRange = "24h" | "7d" | "30d" | "all";

export type Edition = "all" | "india" | "global";

export type ReadingAngle =
  | "Breaking"
  | "Analysis"
  | "Opinion"
  | "Research"
  | "Announcement"
  | "Report";

export interface SourceRecord {
  id: string;
  name: string;
  url: string;
  type: SourceType;
  category: Category;
  color: string;
  enabled: boolean;
  isCustom: boolean;
  lastFetchedAt: string | null;
  lastStatus: "ok" | "error" | null;
  lastError: string | null;
  itemCount: number;
  createdAt: string;
}

export interface RelatedArticleStub {
  id: string;
  title: string;
  sourceName: string;
  sourceColor: string;
  url: string;
  publishedAt: string;
}

export interface ArticleRecord {
  id: string;
  sourceId: string;
  sourceName: string;
  sourceColor: string;
  sourceType: SourceType;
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
  fetchedAt: string;
  readingTimeMin: number;
  hnPoints: number;
  hnComments: number;
  hnUrl: string | null;
  trendingScore: number;
  isBookmarked: boolean;
  bookmarkedAt: string | null;
  isRead: boolean;
  angle: ReadingAngle;
  coverageCount?: number;
  relatedArticles?: RelatedArticleStub[];
  matchedKeywords?: string[];
  personalScore?: number;
  locationLabel?: string;
  distanceKm?: number;
}

export interface UserLocation {
  city: string;
  region?: string;
  country: string;
  countryCode: string;
  lat: number;
  lon: number;
  source?: "gps" | "ip" | "manual";
}

export interface TopicCount {
  topic: string;
  count: number;
}

export interface CategoryCount {
  category: string;
  count: number;
}

export interface DigestRecord {
  date: string;
  headline: string;
  overview: string;
  mode: SummaryMode;
  topTopics: TopicCount[];
  articles: ArticleRecord[];
  categoryBreakdown: CategoryCount[];
  generatedAt: string;
}

export interface IngestSourceResult {
  sourceId: string;
  sourceName: string;
  status: "ok" | "error";
  added: number;
  updated: number;
  error?: string;
}

export interface IngestSummary {
  totalAdded: number;
  totalUpdated: number;
  succeeded: number;
  failed: number;
  results: IngestSourceResult[];
  ranAt: string;
}

export interface AppStatus {
  totalArticles: number;
  totalBookmarked: number;
  totalSources: number;
  enabledSources: number;
  healthySources: number;
  errorSources: number;
  lastFetchedAt: string | null;
  aiMode: SummaryMode;
  aiLabel: string;
  watchlistCount: number;
  watchlistMatches: number;
  signalCount: number;
}

export interface WatchlistItem {
  id: string;
  keyword: string;
  matchCount: number;
  createdAt: string;
}

export interface DeliverySettings {
  discordWebhookUrl: string;
  telegramBotToken: string;
  telegramChatId: string;
  emailTo: string;
  resendApiKey: string;
  customWebhookUrl: string;
  scheduleTime: string;
  lastDeliveredAt: string | null;
  lastDeliveryStatus: string | null;
  updatedAt: string | null;
}

export interface WidgetData {
  city: string;
  weather: {
    tempC: number;
    condition: string;
    windKmh: number;
  } | null;
  fx: {
    usdInr: number | null;
    eurInr: number | null;
    gbpInr: number | null;
  } | null;
  btcUsd: number | null;
  metals: {
    goldUsdOz: number | null;
    goldInr10g: number | null;
    silverUsdOz: number | null;
    silverInr1kg: number | null;
  } | null;
  updatedAt: string;
}

export interface AskCitation {
  index: number;
  id: string;
  title: string;
  sourceName: string;
  category: Category;
  url: string;
  publishedAt: string;
}

export interface AskResponse {
  answer: string;
  mode: SummaryMode;
  citations: AskCitation[];
}
