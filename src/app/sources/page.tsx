"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  Rss,
  Trash2,
} from "lucide-react";
import { SUGGESTED_FEEDS } from "@/lib/sources-seed";
import {
  CATEGORIES,
  type Category,
  type IngestSummary,
  type SourceRecord,
} from "@/lib/types";
import { formatRelativeTime } from "@/lib/utils";
import { useToast } from "@/components/ToastProvider";

const COLOR_SWATCHES = [
  "#2563EB",
  "#0A8F3C",
  "#E11D48",
  "#7C3AED",
  "#D97706",
  "#0F766E",
  "#EA580C",
  "#4338CA",
];

export default function SourcesPage() {
  const { pushToast } = useToast();
  const [sources, setSources] = useState<SourceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchingId, setFetchingId] = useState<string | null>(null);
  const [fetchingAll, setFetchingAll] = useState(false);
  const [retryingErrors, setRetryingErrors] = useState(false);

  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [category, setCategory] = useState<Category>("World");
  const [color, setColor] = useState(COLOR_SWATCHES[0]);
  const [adding, setAdding] = useState(false);
  const [addingSuggestedUrl, setAddingSuggestedUrl] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const loadSources = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/sources");
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { sources: SourceRecord[] };
      setSources(data.sources);
    } catch {
      pushToast("Could not load RSS sources.", "error");
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadSources();
  }, [loadSources]);

  async function addFeed(payload: {
    name: string;
    url: string;
    category: Category;
    color: string;
  }) {
    const res = await fetch("/api/sources", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      source?: SourceRecord;
      ingest?: { added: number };
      error?: string;
    };
    if (!res.ok || !data.source) {
      throw new Error(data.error || "Failed to add feed");
    }
    setSources((prev) => [...prev, data.source!]);
    pushToast(
      `Added ${data.source.name} (${data.ingest?.added ?? 0} stories imported)`,
      "success"
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!name.trim() || !url.trim()) {
      setFormError("Please enter both a source name and RSS/Atom feed URL.");
      return;
    }
    setAdding(true);
    try {
      await addFeed({ name: name.trim(), url: url.trim(), category, color });
      setName("");
      setUrl("");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not add RSS feed.");
    } finally {
      setAdding(false);
    }
  }

  async function handleAddSuggested(feed: (typeof SUGGESTED_FEEDS)[number]) {
    setAddingSuggestedUrl(feed.url);
    try {
      await addFeed({
        name: feed.name,
        url: feed.url,
        category: feed.category,
        color: feed.color,
      });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Could not add feed.", "error");
    } finally {
      setAddingSuggestedUrl(null);
    }
  }

  async function handleToggleEnabled(source: SourceRecord) {
    try {
      const res = await fetch(`/api/sources/${source.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !source.enabled }),
      });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { source: SourceRecord };
      setSources((prev) => prev.map((s) => (s.id === source.id ? data.source : s)));
      pushToast(
        `${source.name} ${data.source.enabled ? "enabled" : "paused"}`,
        "info"
      );
    } catch {
      pushToast("Failed to update source.", "error");
    }
  }

  async function handleFetchOne(source: SourceRecord) {
    setFetchingId(source.id);
    try {
      const res = await fetch("/api/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceId: source.id }),
      });
      if (!res.ok) throw new Error();
      const summary = (await res.json()) as IngestSummary;
      const result = summary.results[0];
      await loadSources();
      if (result?.status === "ok") {
        pushToast(`${source.name}: ${result.added} new stories fetched`, "success");
      } else {
        pushToast(`${source.name}: ${result?.error || "Fetch failed"}`, "error");
      }
    } catch {
      pushToast("Failed to refresh source.", "error");
    } finally {
      setFetchingId(null);
    }
  }

  async function handleFetchAll() {
    setFetchingAll(true);
    try {
      const res = await fetch("/api/ingest", { method: "POST" });
      if (!res.ok) throw new Error();
      const summary = (await res.json()) as IngestSummary;
      await loadSources();
      pushToast(
        `Synced ${summary.succeeded}/${summary.succeeded + summary.failed} sources · ${summary.totalAdded} new stories`,
        summary.failed > 0 && summary.succeeded === 0 ? "error" : "success"
      );
    } catch {
      pushToast("Failed to sync sources.", "error");
    } finally {
      setFetchingAll(false);
    }
  }

  async function handleDelete(source: SourceRecord) {
    if (!window.confirm(`Remove "${source.name}" and its ${source.itemCount} stored articles?`)) {
      return;
    }
    try {
      const res = await fetch(`/api/sources/${source.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setSources((prev) => prev.filter((s) => s.id !== source.id));
      pushToast(`Removed ${source.name}`, "info");
    } catch {
      pushToast("Failed to remove source.", "error");
    }
  }

  async function handleRetryErrors() {
    const failed = sources.filter((s) => s.enabled && s.lastStatus === "error");
    if (failed.length === 0) return;
    setRetryingErrors(true);
    try {
      await Promise.all(
        failed.map((s) =>
          fetch("/api/ingest", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sourceId: s.id }),
          })
        )
      );
      await loadSources();
      pushToast(`Retried ${failed.length} errored source(s).`, "info");
    } catch {
      pushToast("Could not retry errored sources.", "error");
    } finally {
      setRetryingErrors(false);
    }
  }

  const trackedUrls = new Set(sources.map((s) => s.url.toLowerCase()));
  const sortedSources = [...sources].sort((a, b) => {
    const rank = (s: SourceRecord) =>
      s.enabled && s.lastStatus === "error" ? 0 : s.lastStatus === "error" ? 1 : 2;
    const diff = rank(a) - rank(b);
    if (diff !== 0) return diff;
    if (a.isCustom !== b.isCustom) return a.isCustom ? 1 : -1;
    return a.name.localeCompare(b.name);
  });
  const erroredSources = sortedSources.filter((s) => s.enabled && s.lastStatus === "error");
  const healthyCount = sources.filter((s) => s.lastStatus === "ok").length;
  const errorCount = erroredSources.length;
  const totalStories = sources.reduce((sum, s) => sum + s.itemCount, 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[var(--border)]">
        <div className="space-y-1.5">
          <p className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[var(--accent)]">
            <Rss className="h-3.5 w-3.5" />
            Feed Manager
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--ink)]">
            Sources &amp; Custom RSS
          </h1>
        </div>

        <button
          type="button"
          onClick={() => void handleFetchAll()}
          disabled={fetchingAll}
          className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[var(--ink)] text-[var(--bg)] text-sm font-medium hover:opacity-90 disabled:opacity-60 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`h-4 w-4 ${fetchingAll ? "animate-spin" : ""}`} />
          {fetchingAll ? "Syncing All…" : "Sync All Sources"}
        </button>
      </div>

      {/* Error Alert Banner (pins failed sources right at top) */}
      {errorCount > 0 && (
        <section className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-sm">
            <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold text-rose-800 dark:text-rose-200">
                {errorCount} source{errorCount > 1 ? "s" : ""} reported errors (pinned to top)
              </p>
              <p className="text-xs text-rose-700/90 dark:text-rose-300/90">
                {erroredSources.map((s) => s.name).join(", ")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleRetryErrors()}
            disabled={retryingErrors}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-rose-600 text-white text-xs font-medium hover:bg-rose-700 disabled:opacity-60 shrink-0 cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${retryingErrors ? "animate-spin" : ""}`} />
            {retryingErrors ? "Retrying…" : `Retry Failed (${errorCount})`}
          </button>
        </section>
      )}

      {/* Health Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Total Sources", value: sources.length },
          { label: "Healthy", value: healthyCount, accent: "text-emerald-600 dark:text-emerald-400" },
          { label: "Errors", value: errorCount, accent: errorCount > 0 ? "text-rose-600 dark:text-rose-400" : "" },
          { label: "Stories Stored", value: totalStories },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"
          >
            <p className="text-xs font-mono uppercase tracking-wider text-[var(--ink-muted)]">
              {stat.label}
            </p>
            <p className={`mt-1 font-serif text-3xl font-semibold ${stat.accent || "text-[var(--ink)]"}`}>
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {/* Add Custom Feed Form */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
        <div>
          <h2 className="font-serif text-xl font-semibold text-[var(--ink)]">
            Add Custom RSS or Atom Feed
          </h2>
          <p className="text-sm text-[var(--ink-secondary)]">
            Paste any public RSS/Atom URL. Pulse News validates the feed and imports the latest items immediately.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3 space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">Source Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Simon Willison"
              className="w-full h-10 px-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="md:col-span-4 space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">Feed URL</label>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/feed.xml"
              className="w-full h-10 px-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--ink)] font-mono focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="md:col-span-3 space-y-1">
            <label className="text-xs font-medium text-[var(--ink-secondary)]">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as Category)}
              className="w-full h-10 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={adding}
              className="w-full inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg bg-[var(--accent)] text-white text-sm font-medium whitespace-nowrap hover:opacity-90 disabled:opacity-60 cursor-pointer"
            >
              {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              {adding ? "Validating…" : "Add Feed"}
            </button>
          </div>

          <div className="md:col-span-12 flex items-center gap-2 pt-1">
            <span className="text-xs text-[var(--ink-muted)] mr-1">Badge color:</span>
            {COLOR_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setColor(hex)}
                aria-label={`Select color ${hex}`}
                className={`h-5 w-5 rounded-full cursor-pointer transition-transform ${
                  color === hex ? "ring-2 ring-offset-2 ring-[var(--ink)] scale-110" : ""
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
        </form>

        {formError && (
          <p className="flex items-center gap-2 text-xs text-rose-600 dark:text-rose-400">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            {formError}
          </p>
        )}
      </section>

      {/* Active Sources List */}
      <section className="space-y-3">
        <h2 className="font-serif text-2xl font-semibold text-[var(--ink)]">
          Tracked Sources
        </h2>

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-[var(--ink-muted)] py-8">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading sources…
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
            {sortedSources.map((source) => (
              <div
                key={source.id}
                className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  !source.enabled
                    ? "opacity-60"
                    : source.lastStatus === "error"
                      ? "bg-rose-500/[0.06]"
                      : ""
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: source.color }}
                    />
                    <span className="font-semibold text-sm text-[var(--ink)]">
                      {source.name}
                    </span>
                    <span className="rounded bg-[var(--surface-muted)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                      {source.category}
                    </span>
                    {source.isCustom && (
                      <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-mono text-[var(--accent)]">
                        Custom
                      </span>
                    )}
                    {source.lastStatus === "ok" && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3 w-3" />
                        OK
                      </span>
                    )}
                    {source.lastStatus === "error" && (
                      <span
                        title={source.lastError || "Fetch error"}
                        className="inline-flex items-center gap-1 text-[11px] font-mono text-rose-600 dark:text-rose-400"
                      >
                        <AlertCircle className="h-3 w-3" />
                        Error
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-mono text-[var(--ink-muted)] truncate max-w-xl">
                    {source.url}
                  </p>
                  <p className="text-xs text-[var(--ink-muted)]">
                    {source.itemCount} stories ·{" "}
                    {source.lastFetchedAt
                      ? `Last synced ${formatRelativeTime(source.lastFetchedAt)}`
                      : "Not synced yet"}
                    {source.lastStatus === "error" && source.lastError
                      ? ` · ${source.lastError}`
                      : ""}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleToggleEnabled(source)}
                    className={`h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                      source.enabled
                        ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-[var(--border)] bg-[var(--bg)] text-[var(--ink-muted)]"
                    }`}
                  >
                    {source.enabled ? "Active" : "Paused"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleFetchOne(source)}
                    disabled={fetchingId === source.id}
                    title="Fetch now"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--surface-muted)] disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${fetchingId === source.id ? "animate-spin" : ""}`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(source)}
                    title="Remove source"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--ink-muted)] hover:text-rose-600 hover:border-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Suggested AI Feeds */}
      <section className="space-y-3">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-[var(--ink)]">
            Suggested Feeds
          </h2>
          <p className="text-sm text-[var(--ink-secondary)]">
            One-click add extra world, science, business, and AI feeds.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {SUGGESTED_FEEDS.map((feed) => {
            const added = trackedUrls.has(feed.url.toLowerCase());
            const busy = addingSuggestedUrl === feed.url;
            return (
              <div
                key={feed.url}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-semibold text-sm text-[var(--ink)]">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: feed.color }}
                      />
                      {feed.name}
                    </span>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[var(--surface-muted)] text-[var(--ink-secondary)]">
                      {feed.category}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                    {feed.description}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={added || busy}
                  onClick={() => void handleAddSuggested(feed)}
                  className={`inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                    added
                      ? "bg-[var(--surface-muted)] text-[var(--ink-muted)] cursor-default"
                      : "border border-[var(--border)] bg-[var(--bg)] text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                  }`}
                >
                  {busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : added ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  {added ? "Added" : busy ? "Adding…" : "Add Source"}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
