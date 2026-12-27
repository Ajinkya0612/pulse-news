"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bookmark, Download, FileJson, Loader2, Search, X } from "lucide-react";
import type { ArticleRecord } from "@/lib/types";
import { bookmarksToMarkdown, downloadTextFile } from "@/lib/utils";
import { ArticleCard } from "@/components/ArticleCard";
import { ArticleDrawer } from "@/components/ArticleDrawer";
import { useToast } from "@/components/ToastProvider";

export default function BookmarksPage() {
  const { pushToast } = useToast();
  const [articles, setArticles] = useState<ArticleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterRead, setFilterRead] = useState<"all" | "unread" | "read">("all");
  const [search, setSearch] = useState("");
  const [activeArticle, setActiveArticle] = useState<ArticleRecord | null>(null);

  const loadBookmarks = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        bookmarked: "true",
        sort: "latest",
        limit: "100",
      });
      if (filterRead !== "all") qs.set("read", filterRead);
      if (search.trim()) qs.set("q", search.trim());
      const res = await fetch(`/api/articles?${qs.toString()}`);
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { articles: ArticleRecord[] };
      setArticles(data.articles);
    } catch {
      pushToast("Failed to load bookmarks.", "error");
    } finally {
      setLoading(false);
    }
  }, [filterRead, search, pushToast]);

  useEffect(() => {
    const t = setTimeout(() => void loadBookmarks(), 180);
    return () => clearTimeout(t);
  }, [loadBookmarks]);

  async function handleToggleBookmark(article: ArticleRecord) {
    try {
      const res = await fetch(`/api/articles/${article.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isBookmarked: !article.isBookmarked }),
      });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { article: ArticleRecord };
      if (!data.article.isBookmarked) {
        setArticles((prev) => prev.filter((a) => a.id !== article.id));
        if (activeArticle?.id === article.id) setActiveArticle(null);
        pushToast("Removed from bookmarks.", "info");
      } else {
        setArticles((prev) => prev.map((a) => (a.id === article.id ? data.article : a)));
      }
    } catch {
      pushToast("Could not update bookmark.", "error");
    }
  }

  function handleUpdate(updated: ArticleRecord) {
    if (!updated.isBookmarked) {
      setArticles((prev) => prev.filter((a) => a.id !== updated.id));
      setActiveArticle(null);
      return;
    }
    setArticles((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    setActiveArticle((prev) => (prev?.id === updated.id ? updated : prev));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[var(--border)]">
        <div className="space-y-1.5">
          <p className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[var(--accent)]">
            <Bookmark className="h-3.5 w-3.5" />
            Reading List
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--ink)]">
            Saved Bookmarks
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={articles.length === 0}
            onClick={() =>
              downloadTextFile("ai-pulse-bookmarks.md", bookmarksToMarkdown(articles))
            }
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[var(--ink)] text-[var(--bg)] text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export .md
          </button>
          <button
            type="button"
            disabled={articles.length === 0}
            onClick={() =>
              downloadTextFile(
                "ai-pulse-bookmarks.json",
                JSON.stringify(articles, null, 2),
                "application/json;charset=utf-8"
              )
            }
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)] disabled:opacity-50 cursor-pointer"
          >
            <FileJson className="h-3.5 w-3.5" />
            JSON
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--ink-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter saved stories…"
            className="w-full h-9 pl-9 pr-8 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--accent)]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5 self-start">
          {(["all", "unread", "read"] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setFilterRead(status)}
              className={`px-3 py-1 rounded-md text-xs font-medium capitalize transition-colors cursor-pointer ${
                filterRead === status
                  ? "bg-[var(--surface-muted)] text-[var(--ink)]"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm text-[var(--ink-muted)] gap-2">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading bookmarks…
        </div>
      ) : articles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] py-16 px-6 text-center space-y-4">
          <Bookmark className="h-8 w-8 mx-auto text-[var(--ink-muted)]" />
          <h2 className="font-serif text-2xl font-semibold text-[var(--ink)]">
            Your reading list is empty
          </h2>
          <p className="text-sm text-[var(--ink-secondary)] max-w-md mx-auto">
            Click the bookmark icon on any story in the feed or daily digest to save it here for later reading and export.
          </p>
          <Link
            href="/"
            className="inline-flex items-center h-9 px-4 rounded-lg bg-[var(--ink)] text-[var(--bg)] text-sm font-medium hover:opacity-90"
          >
            Browse Stories
          </Link>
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

      <ArticleDrawer
        article={activeArticle}
        onClose={() => setActiveArticle(null)}
        onUpdate={handleUpdate}
      />
    </div>
  );
}
