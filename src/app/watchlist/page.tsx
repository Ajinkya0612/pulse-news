"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, Loader2, Plus, X } from "lucide-react";
import type { ArticleRecord, WatchlistItem } from "@/lib/types";
import { ArticleCard } from "@/components/ArticleCard";
import { ArticleDrawer } from "@/components/ArticleDrawer";
import { useToast } from "@/components/ToastProvider";

const SUGGESTED_KEYWORDS = ["India", "Cricket", "OpenAI", "ISRO", "Economy", "Bitcoin", "Climate", "Election"];

export default function WatchlistPage() {
  const { pushToast } = useToast();
  const [items, setItems] = useState<WatchlistItem[]>([]);
  const [articles, setArticles] = useState<ArticleRecord[]>([]);
  const [keywordInput, setKeywordInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [activeArticle, setActiveArticle] = useState<ArticleRecord | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [wRes, aRes] = await Promise.all([
        fetch("/api/watchlist"),
        fetch("/api/articles?watchlist=true&sort=latest&limit=60&cluster=false"),
      ]);
      if (wRes.ok) {
        const wData = (await wRes.json()) as { items: WatchlistItem[] };
        setItems(wData.items);
      }
      if (aRes.ok) {
        const aData = (await aRes.json()) as { articles: ArticleRecord[] };
        setArticles(aData.articles);
      }
    } catch {
      pushToast("Could not load followed keywords.", "error");
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function addKeyword(raw: string) {
    const kw = raw.trim();
    if (!kw || adding) return;
    setAdding(true);
    try {
      const res = await fetch("/api/watchlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keyword: kw }),
      });
      const data = (await res.json()) as { items?: WatchlistItem[]; error?: string };
      if (!res.ok) throw new Error(data.error || "Could not save keyword");
      setKeywordInput("");
      pushToast(`Now following "${kw}"`, "success");
      await loadAll();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to add keyword.", "error");
    } finally {
      setAdding(false);
    }
  }

  async function removeKeyword(item: WatchlistItem) {
    try {
      const res = await fetch(`/api/watchlist/${item.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      pushToast(`Removed "${item.keyword}"`, "info");
      await loadAll();
    } catch {
      pushToast("Could not remove keyword.", "error");
    }
  }

  async function handleToggleBookmark(article: ArticleRecord) {
    try {
      const res = await fetch(`/api/articles/${article.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isBookmarked: !article.isBookmarked }),
      });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { article: ArticleRecord };
      setArticles((prev) =>
        prev.map((a) =>
          a.id === article.id ? { ...data.article, matchedKeywords: a.matchedKeywords } : a
        )
      );
      setActiveArticle((prev) =>
        prev?.id === article.id ? { ...data.article, matchedKeywords: prev.matchedKeywords } : prev
      );
    } catch {
      pushToast("Could not update bookmark.", "error");
    }
  }

  const existingLower = new Set(items.map((i) => i.keyword.toLowerCase()));

  return (
    <div className="space-y-7">
      <div className="pb-5 border-b border-[var(--border)] space-y-1.5">
        <p className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[var(--accent)]">
          <Bell className="h-3.5 w-3.5" />
          Keyword Alerts &amp; Watchlist
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--ink)]">
          Following
        </h1>
        <p className="text-sm text-[var(--ink-secondary)]">
          Track people, companies, teams, or events. Matching stories are highlighted across the feed and boost your <strong>For You</strong> ranking.
        </p>
      </div>

      {/* Add Keyword Form */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void addKeyword(keywordInput);
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="text"
            value={keywordInput}
            onChange={(e) => setKeywordInput(e.target.value)}
            placeholder="Follow a keyword (e.g. ISRO, IPL, OpenAI, RBI, Bitcoin)…"
            className="flex-1 h-10 px-3.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
          />
          <button
            type="submit"
            disabled={adding || !keywordInput.trim()}
            className="inline-flex items-center justify-center gap-1.5 h-10 px-5 rounded-xl bg-[var(--accent)] text-white text-sm font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer shrink-0"
          >
            {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Follow Keyword
          </button>
        </form>

        {/* Active Watchlist Pills */}
        {items.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {items.map((item) => (
              <span
                key={item.id}
                className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-800 dark:text-amber-300"
              >
                <Bell className="h-3 w-3" />
                <span>{item.keyword}</span>
                <span className="font-mono text-[10px] opacity-80">{item.matchCount}</span>
                <button
                  type="button"
                  onClick={() => void removeKeyword(item)}
                  aria-label={`Unfollow ${item.keyword}`}
                  className="hover:text-rose-500 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Quick suggestions */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
          <span className="text-[var(--ink-muted)] mr-1">Quick add:</span>
          {SUGGESTED_KEYWORDS.filter((k) => !existingLower.has(k.toLowerCase())).map((kw) => (
            <button
              key={kw}
              type="button"
              onClick={() => void addKeyword(kw)}
              className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-0.5 text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
            >
              + {kw}
            </button>
          ))}
        </div>
      </section>

      {/* Matching Stories */}
      <section className="space-y-4">
        <h2 className="font-serif text-2xl font-semibold text-[var(--ink)]">
          Matching Stories {articles.length > 0 ? `(${articles.length})` : ""}
        </h2>

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-[var(--ink-muted)] py-12">
            <Loader2 className="h-4 w-4 animate-spin" />
            Scanning stories for your keywords…
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] py-14 px-6 text-center space-y-2">
            <Bell className="h-7 w-7 mx-auto text-[var(--ink-muted)]" />
            <p className="font-serif text-xl font-semibold text-[var(--ink)]">
              No keywords followed yet
            </p>
            <p className="text-sm text-[var(--ink-secondary)]">
              Add a keyword above or click a quick suggestion to start tracking stories automatically.
            </p>
          </div>
        ) : articles.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] py-14 px-6 text-center text-sm text-[var(--ink-secondary)]">
            No synced articles match your followed keywords yet. Refresh feeds on the main page to check for new updates.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 animate-fade-up">
            {articles.map((article) => (
              <ArticleCard
                key={article.id}
                article={article}
                onOpen={setActiveArticle}
                onToggleBookmark={handleToggleBookmark}
              />
            ))}
          </div>
        )}
      </section>

      <ArticleDrawer
        article={activeArticle}
        onClose={() => setActiveArticle(null)}
        onUpdate={(updated) => {
          setArticles((prev) =>
            prev.map((a) =>
              a.id === updated.id ? { ...updated, matchedKeywords: a.matchedKeywords } : a
            )
          );
          setActiveArticle((prev) =>
            prev?.id === updated.id ? { ...updated, matchedKeywords: prev.matchedKeywords } : prev
          );
        }}
      />
    </div>
  );
}
