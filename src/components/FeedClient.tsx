"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Clock,
  Flame,
  Globe,
  Languages,
  LayoutGrid,
  List,
  Loader2,
  MapPin,
  MessageSquare,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
  UserCheck,
  X,
} from "lucide-react";
import {
  CATEGORIES,
  type AppStatus,
  type ArticleRecord,
  type CategoryCount,
  type Edition,
  type IngestSummary,
  type SortOption,
  type SourceRecord,
  type TimeRange,
  type TopicCount,
  type UserLocation,
} from "@/lib/types";
import { COUNTRY_REGIONS, getCountryByCode, WORLD_COUNTRIES } from "@/lib/countries";
import { formatRelativeTime } from "@/lib/utils";
import { ArticleCard } from "./ArticleCard";
import { ArticleDrawer } from "./ArticleDrawer";
import { BreakingTicker } from "./BreakingTicker";
import { useLanguage } from "./LanguageProvider";
import { LocationBar } from "./LocationBar";
import { QuickWidgetsStrip } from "./QuickWidgetsStrip";
import { useToast } from "./ToastProvider";

const TIME_RANGES: Array<{ value: TimeRange; label: string }> = [
  { value: "24h", label: "24h" },
  { value: "7d", label: "7d" },
  { value: "30d", label: "30d" },
  { value: "all", label: "All" },
];

const SORT_OPTIONS: Array<{ value: SortOption; label: string; icon: typeof Flame }> = [
  { value: "trending", label: "Trending", icon: Flame },
  { value: "nearme", label: "Near Me", icon: MapPin },
  { value: "foryou", label: "For You", icon: UserCheck },
  { value: "latest", label: "Latest", icon: Clock },
  { value: "discussed", label: "Discussed", icon: MessageSquare },
];

const EDITIONS: Array<{ value: Edition; label: string }> = [
  { value: "all", label: "All" },
  { value: "india", label: "India" },
  { value: "global", label: "Global" },
];

const AUTO_REFRESH_OPTIONS = [
  { value: 0, label: "Off" },
  { value: 15, label: "15m" },
  { value: 30, label: "30m" },
  { value: 60, label: "60m" },
];

export function FeedClient() {
  const { pushToast } = useToast();
  const { lang, langInfo, setLang, translateTexts } = useLanguage();
  const [articles, setArticles] = useState<ArticleRecord[]>([]);
  const [translatedMap, setTranslatedMap] = useState<Record<string, { title: string; summary: string }>>({});
  const [translatingFeed, setTranslatingFeed] = useState(false);
  const [total, setTotal] = useState(0);
  const [trendingTopics, setTrendingTopics] = useState<TopicCount[]>([]);
  const [categoryCounts, setCategoryCounts] = useState<CategoryCount[]>([]);
  const [sources, setSources] = useState<SourceRecord[]>([]);
  const [status, setStatus] = useState<AppStatus | null>(null);

  const [category, setCategory] = useState<string>("All");
  const [sourceId, setSourceId] = useState<string>("all");
  const [topic, setTopic] = useState<string>("");
  const [sort, setSort] = useState<SortOption>("trending");
  const [range, setRange] = useState<TimeRange>("7d");
  const [edition, setEdition] = useState<Edition>("all");
  const [country, setCountry] = useState<string>("ALL");
  const [fetchingCountry, setFetchingCountry] = useState(false);
  const [viewMode, setViewMode] = useState<"grid" | "compact">("grid");
  const [autoRefreshMin, setAutoRefreshMin] = useState<number>(0);
  const [userLocation, setUserLocation] = useState<UserLocation | null>(null);
  const [showLocationBar, setShowLocationBar] = useState(false);
  const [fetchingLocal, setFetchingLocal] = useState(false);

  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [autoBootstrapped, setAutoBootstrapped] = useState(false);
  const [activeArticle, setActiveArticle] = useState<ArticleRecord | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);

  // Restore saved preferences
  useEffect(() => {
    try {
      const savedView = localStorage.getItem("pulse-view-mode");
      if (savedView === "grid" || savedView === "compact") setViewMode(savedView);
      const savedEdition = localStorage.getItem("pulse-edition");
      if (savedEdition === "all" || savedEdition === "india" || savedEdition === "global") {
        setEdition(savedEdition);
      }
      const savedAuto = Number(localStorage.getItem("pulse-auto-refresh") ?? "0");
      if ([0, 15, 30, 60].includes(savedAuto)) setAutoRefreshMin(savedAuto);
      const savedLoc = localStorage.getItem("pulse-user-location");
      if (savedLoc) {
        const parsed = JSON.parse(savedLoc) as UserLocation;
        if (parsed?.city && Number.isFinite(parsed.lat) && Number.isFinite(parsed.lon)) {
          setUserLocation(parsed);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setSearchQuery(searchInput.trim()), 280);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA" &&
        document.activeElement?.tagName !== "SELECT"
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const loadMeta = useCallback(async () => {
    try {
      const [sourcesRes, statusRes] = await Promise.all([
        fetch("/api/sources"),
        fetch("/api/status"),
      ]);
      if (sourcesRes.ok) {
        const sData = (await sourcesRes.json()) as { sources: SourceRecord[] };
        setSources(sData.sources);
      }
      if (statusRes.ok) {
        const stData = (await statusRes.json()) as AppStatus;
        setStatus(stData);
      }
    } catch {
      // ignore
    }
  }, []);

  const loadArticles = useCallback(
    async (offset = 0, append = false) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      try {
        const qs = new URLSearchParams({
          sort,
          range,
          edition,
          cluster: "true",
          limit: "30",
          offset: String(offset),
        });
        if (category !== "All") qs.set("category", category);
        if (sourceId !== "all") qs.set("sourceId", sourceId);
        if (topic) qs.set("topic", topic);
        if (country !== "ALL") qs.set("country", country);
        if (searchQuery) qs.set("q", searchQuery);
        if (userLocation) {
          qs.set("lat", String(userLocation.lat));
          qs.set("lon", String(userLocation.lon));
          qs.set("city", userLocation.city);
        }

        const res = await fetch(`/api/articles?${qs.toString()}`);
        if (!res.ok) throw new Error("Failed to load");
        const data = (await res.json()) as {
          articles: ArticleRecord[];
          total: number;
          trendingTopics: TopicCount[];
          categoryCounts: CategoryCount[];
        };

        setArticles((prev) => (append ? [...prev, ...data.articles] : data.articles));
        setTotal(data.total);
        setTrendingTopics(data.trendingTopics);
        setCategoryCounts(data.categoryCounts);
        return data.total;
      } catch {
        pushToast("Unable to load articles right now.", "error");
        return -1;
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [category, sourceId, topic, country, sort, range, edition, searchQuery, userLocation, pushToast]
  );

  const handleRefreshFeeds = useCallback(
    async (silent = false) => {
      if (refreshing) return;
      setRefreshing(true);
      try {
        const res = await fetch("/api/ingest", { method: "POST" });
        if (!res.ok) throw new Error("Refresh failed");
        const summary = (await res.json()) as IngestSummary;
        await Promise.all([loadMeta(), loadArticles(0, false)]);
        if (!silent || summary.totalAdded > 0) {
          pushToast(
            `Fetched ${summary.succeeded}/${summary.succeeded + summary.failed} sources · ${summary.totalAdded} new stories`,
            summary.failed > 0 && summary.succeeded === 0 ? "error" : "success"
          );
        }
      } catch {
        if (!silent) {
          pushToast("Feed refresh failed. Check your internet connection.", "error");
        }
      } finally {
        setRefreshing(false);
      }
    },
    [refreshing, loadMeta, loadArticles, pushToast]
  );

  // Auto-refresh scheduler
  useEffect(() => {
    if (autoRefreshMin <= 0) return;
    const interval = setInterval(() => {
      void handleRefreshFeeds(true);
    }, autoRefreshMin * 60 * 1000);
    return () => clearInterval(interval);
  }, [autoRefreshMin, handleRefreshFeeds]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    let active = true;
    (async () => {
      const count = await loadArticles(0, false);
      if (
        active &&
        count === 0 &&
        !autoBootstrapped &&
        category === "All" &&
        sourceId === "all" &&
        !topic &&
        !searchQuery
      ) {
        setAutoBootstrapped(true);
        const statusRes = await fetch("/api/status");
        if (statusRes.ok) {
          const st = (await statusRes.json()) as AppStatus;
          if (st.totalArticles === 0) {
            void handleRefreshFeeds(true);
          } else if (range !== "all") {
            setRange("all");
          }
        }
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, sourceId, topic, country, sort, range, edition, searchQuery, userLocation]);

  async function handleToggleBookmark(article: ArticleRecord) {
    try {
      const res = await fetch(`/api/articles/${article.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isBookmarked: !article.isBookmarked }),
      });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { article: ArticleRecord };
      handleArticleUpdate(data.article);
      pushToast(
        data.article.isBookmarked ? "Saved to bookmarks" : "Removed from bookmarks",
        "success"
      );
    } catch {
      pushToast("Failed to update bookmark.", "error");
    }
  }

  function handleArticleUpdate(updated: ArticleRecord) {
    setArticles((prev) =>
      prev.map((a) =>
        a.id === updated.id
          ? {
              ...updated,
              coverageCount: a.coverageCount,
              relatedArticles: a.relatedArticles,
              matchedKeywords: a.matchedKeywords,
              personalScore: a.personalScore,
            }
          : a
      )
    );
    setActiveArticle((prev) =>
      prev?.id === updated.id
        ? {
            ...updated,
            coverageCount: prev.coverageCount,
            relatedArticles: prev.relatedArticles,
            matchedKeywords: prev.matchedKeywords,
          }
        : prev
    );
  }

  function handleOpenArticle(article: ArticleRecord) {
    setActiveArticle(article);
    if (!article.isRead) {
      void fetch(`/api/articles/${article.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isRead: true }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { article: ArticleRecord } | null) => {
          if (data?.article) {
            handleArticleUpdate(data.article);
          }
        })
        .catch(() => {});
    }
  }

  function clearAllFilters() {
    setCategory("All");
    setSourceId("all");
    setTopic("");
    setCountry("ALL");
    setSearchInput("");
    setSearchQuery("");
    setEdition("all");
    setRange("all");
  }

  async function handleSelectCountry(code: string) {
    setCountry(code);
    if (code === "ALL") return;
    const entry = getCountryByCode(code);
    if (!entry) return;
    setFetchingCountry(true);
    try {
      const res = await fetch("/api/location/country-news", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { ingest?: { added?: number } };
      await Promise.all([loadMeta(), loadArticles(0, false)]);
      pushToast(
        `${entry.flag} Loaded ${entry.name} (${data.ingest?.added ?? 0} new stories)`,
        "success"
      );
    } catch {
      pushToast(`Could not fetch latest news for ${entry.name}.`, "error");
    } finally {
      setFetchingCountry(false);
    }
  }

  function updateEdition(next: Edition) {
    setEdition(next);
    try {
      localStorage.setItem("pulse-edition", next);
    } catch {
      // ignore
    }
  }

  function updateViewMode(next: "grid" | "compact") {
    setViewMode(next);
    try {
      localStorage.setItem("pulse-view-mode", next);
    } catch {
      // ignore
    }
  }

  function updateAutoRefresh(minutes: number) {
    setAutoRefreshMin(minutes);
    try {
      localStorage.setItem("pulse-auto-refresh", String(minutes));
    } catch {
      // ignore
    }
    pushToast(
      minutes > 0 ? `Auto-refresh enabled every ${minutes} min` : "Auto-refresh turned off",
      "info"
    );
  }

  const fetchLocalHeadlines = useCallback(
    async (loc: UserLocation) => {
      setFetchingLocal(true);
      try {
        const res = await fetch("/api/location/local-news", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            city: loc.city,
            countryCode: loc.countryCode || "IN",
          }),
        });
        if (!res.ok) throw new Error();
        const data = (await res.json()) as { ingest?: { added?: number } };
        await Promise.all([loadMeta(), loadArticles(0, false)]);
        pushToast(
          `Imported ${data.ingest?.added ?? 0} local headlines for ${loc.city}`,
          "success"
        );
      } catch {
        pushToast(`Could not fetch local news for ${loc.city}.`, "error");
      } finally {
        setFetchingLocal(false);
      }
    },
    [loadMeta, loadArticles, pushToast]
  );

  function handleSelectLocation(loc: UserLocation, fetchLocal = false) {
    setUserLocation(loc);
    setSort("nearme");
    try {
      localStorage.setItem("pulse-user-location", JSON.stringify(loc));
    } catch {
      // ignore
    }
    if (fetchLocal) {
      void fetchLocalHeadlines(loc);
    }
  }

  useEffect(() => {
    if (lang === "en" || articles.length === 0) {
      setTranslatedMap({});
      setTranslatingFeed(false);
      return;
    }
    let active = true;
    setTranslatingFeed(true);
    const texts: string[] = [];
    for (const a of articles) {
      texts.push(a.title, a.summary);
    }
    void translateTexts(texts, lang)
      .then((out) => {
        if (!active) return;
        const next: Record<string, { title: string; summary: string }> = {};
        articles.forEach((a, i) => {
          next[a.id] = {
            title: out[i * 2] ?? a.title,
            summary: out[i * 2 + 1] ?? a.summary,
          };
        });
        setTranslatedMap(next);
      })
      .finally(() => {
        if (active) setTranslatingFeed(false);
      });
    return () => {
      active = false;
    };
  }, [lang, articles, translateTexts]);

  const displayedArticles =
    lang === "en"
      ? articles
      : articles.map((a) => {
          const hit = translatedMap[a.id];
          return hit ? { ...a, title: hit.title, summary: hit.summary } : a;
        });

  const hasFilters =
    category !== "All" ||
    sourceId !== "all" ||
    Boolean(topic) ||
    country !== "ALL" ||
    Boolean(searchQuery) ||
    edition !== "all";
  const showHero =
    !hasFilters &&
    (sort === "trending" || sort === "nearme") &&
    viewMode === "grid" &&
    displayedArticles.length > 0;
  const heroArticle = showHero ? displayedArticles[0] : null;
  const gridArticles = showHero ? displayedArticles.slice(1) : displayedArticles;

  const categoryCountMap = new Map(categoryCounts.map((c) => [c.category, c.count]));

  return (
    <div className="space-y-5">
      {/* Live Breaking Ticker */}
      <div className="-mx-4 sm:-mx-6 lg:-mx-8 -mt-6 mb-2">
        <BreakingTicker onSelectArticle={handleOpenArticle} />
      </div>

      {/* Quick Widgets Strip (Weather, FX, BTC) */}
      <QuickWidgetsStrip
        userLocation={userLocation}
        onOpenLocation={() => setShowLocationBar((v) => !v)}
      />

      {/* Location Picker Bar (Near Me / Distance Ranking) */}
      {(showLocationBar || sort === "nearme") && (
        <LocationBar
          location={userLocation}
          onSelectLocation={handleSelectLocation}
          onFetchLocal={fetchLocalHeadlines}
          fetchingLocal={fetchingLocal}
          onClose={() => {
            setShowLocationBar(false);
            if (sort === "nearme" && !userLocation) setSort("trending");
          }}
        />
      )}

      {/* Masthead Status & Search Row */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[var(--border)]">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[var(--ink-muted)]">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] px-2.5 py-0.5 font-medium">
              <Sparkles className="h-3 w-3" />
              {status?.aiLabel ?? "Smart Local"} Mode
            </span>
            {status && (
              <>
                <span>·</span>
                <span>{status.totalArticles} stories tracked</span>
                <span>·</span>
                <span>
                  {status.healthySources}/{status.enabledSources} feeds live
                </span>
                {status.lastFetchedAt && (
                  <>
                    <span>·</span>
                    <span>Updated {formatRelativeTime(status.lastFetchedAt)}</span>
                  </>
                )}
              </>
            )}
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--ink)]">
            Top Headlines &amp; Live News
          </h1>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--ink-muted)]" />
            <input
              ref={searchRef}
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search world, sports, AI… (/)"
              className="w-full h-10 pl-9 pr-8 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent)] transition-colors"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="relative shrink-0" title="Auto-refresh feeds">
            <select
              value={autoRefreshMin}
              onChange={(e) => updateAutoRefresh(Number(e.target.value))}
              aria-label="Auto-refresh interval"
              className="h-10 px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-mono text-[var(--ink-secondary)] focus:outline-none focus:border-[var(--accent)] cursor-pointer"
            >
              {AUTO_REFRESH_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  Auto: {opt.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => void handleRefreshFeeds(false)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[var(--ink)] text-[var(--bg)] text-sm font-medium hover:opacity-90 disabled:opacity-60 transition-opacity shrink-0 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">{refreshing ? "Fetching…" : "Refresh"}</span>
          </button>
        </div>
      </section>

      {/* Trending Topics Ribbon */}
      {trendingTopics.length > 0 && (
        <section className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-1">
          <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[var(--ink-muted)] shrink-0 mr-1">
            <TrendingUp className="h-3.5 w-3.5 text-[var(--trending)]" />
            Trending
          </span>
          {topic && (
            <button
              type="button"
              onClick={() => setTopic("")}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)] text-white px-3 py-1 text-xs font-medium shrink-0 cursor-pointer"
            >
              #{topic}
              <X className="h-3 w-3" />
            </button>
          )}
          {trendingTopics
            .filter((t) => t.topic !== topic)
            .map((item) => (
              <button
                key={item.topic}
                type="button"
                onClick={() => setTopic(item.topic)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors shrink-0 cursor-pointer"
              >
                <span>{item.topic}</span>
                <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                  {item.count}
                </span>
              </button>
            ))}
        </section>
      )}

      {/* Categories */}
      <section className="flex flex-wrap items-center gap-1.5">
        {(["All", ...CATEGORIES] as const).map((cat) => {
          const active = category === cat;
          const count = cat === "All" ? status?.totalArticles : categoryCountMap.get(cat);
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? "bg-[var(--ink)] text-[var(--bg)]"
                  : "bg-[var(--surface)] border border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)]"
              }`}
            >
              <span>{cat}</span>
              {typeof count === "number" && count > 0 && (
                <span
                  className={`font-mono text-[10px] ${
                    active ? "text-[var(--bg)]/70" : "text-[var(--ink-muted)]"
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </section>

      {/* Controls Toolbar: Edition, Source, Time Range, Sort, View Mode */}
      <section className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
            <span className="pl-2 pr-1 text-[var(--ink-muted)]">
              <Globe className="h-3.5 w-3.5" />
            </span>
            {EDITIONS.map((ed) => (
              <button
                key={ed.value}
                type="button"
                onClick={() => updateEdition(ed.value)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  edition === ed.value
                    ? "bg-[var(--surface-muted)] text-[var(--ink)]"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                }`}
              >
                {ed.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <select
              value={country}
              onChange={(e) => void handleSelectCountry(e.target.value)}
              disabled={fetchingCountry}
              aria-label="Filter by country"
              className="h-8 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--ink-secondary)] focus:outline-none focus:border-[var(--accent)] cursor-pointer max-w-[175px] disabled:opacity-60"
            >
              <option value="ALL">🌍 All Countries (36)</option>
              {COUNTRY_REGIONS.map((region) => (
                <optgroup key={region} label={region}>
                  {WORLD_COUNTRIES.filter((c) => c.region === region).map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.flag} {c.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          <div className="relative">
            <select
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
              aria-label="Filter by source"
              className="h-8 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--ink-secondary)] focus:outline-none focus:border-[var(--accent)] cursor-pointer max-w-[210px] truncate"
            >
              <option value="all">All sources</option>
              {sources.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.itemCount})
                </option>
              ))}
            </select>
          </div>

          <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
            {TIME_RANGES.map((r) => (
              <button
                key={r.value}
                type="button"
                onClick={() => setRange(r.value)}
                className={`px-2 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  range === r.value
                    ? "bg-[var(--surface-muted)] text-[var(--ink)]"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
            {SORT_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = sort === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setSort(opt.value);
                    if (opt.value === "nearme" && !userLocation) {
                      setShowLocationBar(true);
                    }
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? opt.value === "nearme"
                        ? "bg-teal-600 text-white"
                        : "bg-[var(--surface-muted)] text-[var(--ink)]"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  <Icon className="h-3 w-3" />
                  <span className="hidden sm:inline">{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
            <button
              type="button"
              onClick={() => updateViewMode("grid")}
              title="Card grid view"
              aria-label="Card grid view"
              className={`inline-flex h-7 w-7 items-center justify-center rounded-md cursor-pointer ${
                viewMode === "grid"
                  ? "bg-[var(--surface-muted)] text-[var(--ink)]"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => updateViewMode("compact")}
              title="Compact headline list"
              aria-label="Compact headline list"
              className={`inline-flex h-7 w-7 items-center justify-center rounded-md cursor-pointer ${
                viewMode === "compact"
                  ? "bg-[var(--surface-muted)] text-[var(--ink)]"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {lang !== "en" && (
        <div className="flex items-center justify-between text-xs bg-[var(--accent-soft)]/70 text-[var(--accent)] rounded-lg px-3.5 py-2">
          <span className="inline-flex items-center gap-2">
            <Languages className="h-3.5 w-3.5 shrink-0" />
            {translatingFeed
              ? `Translating visible headlines to ${langInfo.nativeName} (${langInfo.label})…`
              : `Translated to ${langInfo.nativeName} (${langInfo.label})`}
          </span>
          <button
            type="button"
            onClick={() => setLang("en")}
            className="font-medium hover:underline cursor-pointer"
          >
            Back to English
          </button>
        </div>
      )}

      {sort === "foryou" && (
        <div className="text-xs text-[var(--accent)] bg-[var(--accent-soft)]/70 rounded-lg px-3.5 py-2 flex items-center gap-2">
          <UserCheck className="h-3.5 w-3.5 shrink-0" />
          <span>
            Personalized ranking based on{" "}
            <strong>{status?.signalCount ?? 0}</strong> reading &amp; bookmark signals
            {status?.watchlistCount ? ` and ${status.watchlistCount} followed keywords` : ""}.
          </span>
        </div>
      )}

      {/* Active filter hint */}
      {hasFilters && (
        <div className="flex items-center justify-between text-xs text-[var(--ink-muted)] bg-[var(--surface-muted)]/60 rounded-lg px-3.5 py-2">
          <span>
            Showing <strong className="text-[var(--ink)]">{total}</strong> matching stories
            {country !== "ALL"
              ? ` · ${getCountryByCode(country)?.flag ?? ""} ${getCountryByCode(country)?.name ?? country}`
              : edition !== "all"
                ? ` · ${edition.toUpperCase()} Edition`
                : ""}
            {topic ? ` for #${topic}` : ""}
            {searchQuery ? ` matching "${searchQuery}"` : ""}
          </span>
          <button
            type="button"
            onClick={clearAllFilters}
            className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
          >
            Clear filters
          </button>
        </div>
      )}

      {/* Content */}
      {loading || (refreshing && articles.length === 0) ? (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 space-y-4">
            <div className="flex items-center gap-2 text-xs font-mono text-[var(--accent)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {refreshing
                ? "Fetching live news from BBC, Times of India, Al Jazeera, ESPN, Politico, OpenAI & more…"
                : "Loading live newsroom…"}
            </div>
            <div className="h-8 w-3/4 rounded-lg bg-[var(--surface-muted)] animate-pulse" />
            <div className="h-4 w-full rounded bg-[var(--surface-muted)] animate-pulse" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-64 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3 animate-pulse"
              >
                <div className="h-3 w-28 rounded bg-[var(--surface-muted)]" />
                <div className="h-5 w-full rounded bg-[var(--surface-muted)]" />
                <div className="h-3 w-full rounded bg-[var(--surface-muted)]" />
              </div>
            ))}
          </div>
        </div>
      ) : articles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] py-16 px-6 text-center space-y-4">
          <h2 className="font-serif text-2xl font-semibold text-[var(--ink)]">
            No stories match these filters yet
          </h2>
          <p className="text-sm text-[var(--ink-secondary)] max-w-md mx-auto">
            Try switching editions, expanding the time range, or refreshing your live RSS feeds.
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            {hasFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="h-9 px-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)] cursor-pointer"
              >
                Reset Filters
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleRefreshFeeds(false)}
              className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[var(--ink)] text-[var(--bg)] text-sm font-medium hover:opacity-90 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Fetch Live Feeds
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6 animate-fade-up" dir={langInfo.rtl ? "rtl" : "ltr"}>
          {heroArticle && (
            <ArticleCard
              article={heroArticle}
              variant="hero"
              onOpen={handleOpenArticle}
              onToggleBookmark={handleToggleBookmark}
              onTopicClick={(t) => setTopic(t)}
            />
          )}

          {gridArticles.length > 0 &&
            (viewMode === "compact" ? (
              <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
                {gridArticles.map((article) => (
                  <ArticleCard
                    key={article.id}
                    article={article}
                    variant="compact"
                    onOpen={handleOpenArticle}
                    onToggleBookmark={handleToggleBookmark}
                    onTopicClick={(t) => setTopic(t)}
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {gridArticles.map((article) => (
                  <ArticleCard
                    key={article.id}
                    article={article}
                    onOpen={handleOpenArticle}
                    onToggleBookmark={handleToggleBookmark}
                    onTopicClick={(t) => setTopic(t)}
                  />
                ))}
              </div>
            ))}

          {articles.length < total && (
            <div className="flex justify-center pt-4">
              <button
                type="button"
                onClick={() => void loadArticles(articles.length, true)}
                disabled={loadingMore}
                className="inline-flex items-center gap-2 h-10 px-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm font-medium text-[var(--ink)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-muted)] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {loadingMore && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  Load more stories ({total - articles.length} remaining)
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      <ArticleDrawer
        article={activeArticle}
        onClose={() => setActiveArticle(null)}
        onUpdate={handleArticleUpdate}
        onTopicClick={(t) => setTopic(t)}
      />
    </div>
  );
}
