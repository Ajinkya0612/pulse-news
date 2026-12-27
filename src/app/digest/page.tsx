"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  Calendar,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  Flame,
  Languages,
  Loader2,
  Printer,
  RefreshCw,
  Send,
  Share2,
  Sparkles,
} from "lucide-react";
import type { ArticleRecord, DeliverySettings, DigestRecord } from "@/lib/types";
import {
  digestToMarkdown,
  downloadTextFile,
  formatDigestDate,
  formatRelativeTime,
} from "@/lib/utils";
import { ArticleDrawer } from "@/components/ArticleDrawer";
import { AudioBriefingButton } from "@/components/AudioBriefingButton";
import { useLanguage } from "@/components/LanguageProvider";
import { useToast } from "@/components/ToastProvider";

export default function DigestPage() {
  const { pushToast } = useToast();
  const { lang, langInfo, translateTexts } = useLanguage();
  const [digest, setDigest] = useState<DigestRecord | null>(null);
  const [trDigest, setTrDigest] = useState<{
    headline: string;
    overview: string;
    articles: Record<string, { title: string; summary: string }>;
  } | null>(null);
  const [translating, setTranslating] = useState(false);
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [activeArticle, setActiveArticle] = useState<ArticleRecord | null>(null);
  const [deliveryOpen, setDeliveryOpen] = useState(false);
  const [delivery, setDelivery] = useState<DeliverySettings | null>(null);
  const [savingDelivery, setSavingDelivery] = useState(false);
  const [sendingDelivery, setSendingDelivery] = useState(false);

  const loadDigest = useCallback(
    async (date?: string) => {
      setLoading(true);
      try {
        const qs = date ? `?date=${encodeURIComponent(date)}` : "";
        const res = await fetch(`/api/digest${qs}`);
        if (!res.ok) throw new Error();
        const data = (await res.json()) as {
          digest: DigestRecord | null;
          availableDates: string[];
        };
        setDigest(data.digest);
        setAvailableDates(data.availableDates);
        if (data.digest) setSelectedDate(data.digest.date);
      } catch {
        pushToast("Could not load daily digest.", "error");
      } finally {
        setLoading(false);
      }
    },
    [pushToast]
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialDate = params.get("date") ?? undefined;
    void loadDigest(initialDate);
    fetch("/api/digest/deliver")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { settings?: DeliverySettings } | null) => {
        if (data?.settings) setDelivery(data.settings);
      })
      .catch(() => {});
  }, [loadDigest]);

  async function handleSaveDelivery() {
    if (!delivery) return;
    setSavingDelivery(true);
    try {
      const res = await fetch("/api/digest/deliver", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          discordWebhookUrl: delivery.discordWebhookUrl,
          telegramBotToken: delivery.telegramBotToken,
          telegramChatId: delivery.telegramChatId,
          emailTo: delivery.emailTo,
          resendApiKey: delivery.resendApiKey,
          customWebhookUrl: delivery.customWebhookUrl,
          scheduleTime: delivery.scheduleTime,
        }),
      });
      const data = (await res.json()) as { settings?: DeliverySettings; error?: string };
      if (!res.ok) throw new Error(data.error || "Could not save settings");
      if (data.settings) setDelivery(data.settings);
      pushToast("Delivery settings saved.", "success");
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to save settings.", "error");
    } finally {
      setSavingDelivery(false);
    }
  }

  async function handleSendNow() {
    setSendingDelivery(true);
    try {
      await handleSaveDelivery();
      const res = await fetch("/api/digest/deliver", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: selectedDate || undefined }),
      });
      const data = (await res.json()) as {
        statusText?: string;
        settings?: DeliverySettings;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Delivery failed");
      if (data.settings) setDelivery(data.settings);
      pushToast(data.statusText || "Digest delivered!", "success");
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Digest delivery failed.", "error");
    } finally {
      setSendingDelivery(false);
    }
  }

  async function handleRegenerate() {
    setRegenerating(true);
    try {
      const res = await fetch("/api/digest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: selectedDate || undefined }),
      });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as {
        digest: DigestRecord | null;
        availableDates: string[];
      };
      setDigest(data.digest);
      setAvailableDates(data.availableDates);
      pushToast("Daily briefing regenerated.", "success");
    } catch {
      pushToast("Failed to regenerate briefing.", "error");
    } finally {
      setRegenerating(false);
    }
  }

  async function handleCopyMarkdown() {
    if (!digest) return;
    try {
      await navigator.clipboard.writeText(digestToMarkdown(digest));
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 1800);
      pushToast("Markdown digest copied!", "success");
    } catch {
      pushToast("Clipboard unavailable.", "error");
    }
  }

  async function handleShareLink() {
    if (!digest) return;
    const shareUrl = `${window.location.origin}/digest?date=${digest.date}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
      pushToast("Digest link copied to clipboard.", "success");
    } catch {
      pushToast("Clipboard unavailable.", "error");
    }
  }

  function handleExportJson() {
    if (!digest) return;
    downloadTextFile(
      `ai-pulse-digest-${digest.date}.json`,
      JSON.stringify(digest, null, 2),
      "application/json;charset=utf-8"
    );
  }

  function handleArticleUpdate(updated: ArticleRecord) {
    setDigest((prev) =>
      prev
        ? {
            ...prev,
            articles: prev.articles.map((a) => (a.id === updated.id ? updated : a)),
          }
        : prev
    );
    setActiveArticle((prev) => (prev?.id === updated.id ? updated : prev));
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
      handleArticleUpdate(data.article);
      pushToast(data.article.isBookmarked ? "Bookmarked" : "Bookmark removed", "success");
    } catch {
      pushToast("Failed to update bookmark.", "error");
    }
  }

  useEffect(() => {
    if (!digest || lang === "en") {
      setTrDigest(null);
      setTranslating(false);
      return;
    }
    let active = true;
    setTranslating(true);
    const batch = [
      digest.headline,
      digest.overview,
      ...digest.articles.flatMap((a) => [a.title, a.summary]),
    ];
    void translateTexts(batch, lang)
      .then((out) => {
        if (!active) return;
        const map: Record<string, { title: string; summary: string }> = {};
        digest.articles.forEach((a, i) => {
          map[a.id] = {
            title: out[2 + i * 2] ?? a.title,
            summary: out[2 + i * 2 + 1] ?? a.summary,
          };
        });
        setTrDigest({
          headline: out[0] ?? digest.headline,
          overview: out[1] ?? digest.overview,
          articles: map,
        });
      })
      .finally(() => {
        if (active) setTranslating(false);
      });
    return () => {
      active = false;
    };
  }, [digest, lang, translateTexts]);

  const maxCatCount = digest?.categoryBreakdown[0]?.count ?? 1;
  const shownHeadline = trDigest?.headline ?? digest?.headline ?? "";
  const shownOverview = trDigest?.overview ?? digest?.overview ?? "";

  return (
    <div className="space-y-8">
      <div className="no-print flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[var(--border)]">
        <div className="space-y-1.5">
          <p className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[var(--accent)]">
            <Sparkles className="h-3.5 w-3.5" />
            Executive Daily Briefing
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--ink)]">
            Daily News Digest
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {availableDates.length > 0 && (
            <div className="relative inline-flex items-center">
              <Calendar className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--ink-muted)]" />
              <select
                value={selectedDate}
                onChange={(e) => {
                  setSelectedDate(e.target.value);
                  void loadDigest(e.target.value);
                }}
                aria-label="Select digest date"
                className="h-9 pl-8 pr-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-mono text-[var(--ink)] focus:outline-none focus:border-[var(--accent)] cursor-pointer"
              >
                {availableDates.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          )}

          {digest && (
            <AudioBriefingButton
              label="Listen Briefing"
              speechLocale={lang !== "en" ? langInfo.speechLocale : "en-US"}
              text={`${shownHeadline}. ${shownOverview}. ${digest.articles
                .slice(0, 6)
                .map((a, i) => {
                  const t = trDigest?.articles[a.id]?.title ?? a.title;
                  return `${i + 1}: ${t}, ${a.sourceName}.`;
                })
                .join(" ")}`}
            />
          )}

          <button
            type="button"
            onClick={() => setDeliveryOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium cursor-pointer ${
              deliveryOpen
                ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-muted)]"
            }`}
          >
            <Send className="h-3.5 w-3.5" />
            Deliver
          </button>

          <button
            type="button"
            onClick={handleRegenerate}
            disabled={regenerating || !digest}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? "animate-spin" : ""}`} />
            Regenerate
          </button>

          <button
            type="button"
            onClick={handleShareLink}
            disabled={!digest}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)] disabled:opacity-50 cursor-pointer"
          >
            {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Share2 className="h-3.5 w-3.5" />}
            Share
          </button>

          <button
            type="button"
            onClick={handleCopyMarkdown}
            disabled={!digest}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)] disabled:opacity-50 cursor-pointer"
          >
            {copiedMd ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            Copy MD
          </button>

          <button
            type="button"
            onClick={() =>
              digest &&
              downloadTextFile(`ai-pulse-digest-${digest.date}.md`, digestToMarkdown(digest))
            }
            disabled={!digest}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[var(--ink)] text-[var(--bg)] text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export .md
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            disabled={!digest}
            title="Export JSON"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:text-[var(--ink)] disabled:opacity-50 cursor-pointer"
          >
            <FileJson className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            disabled={!digest}
            title="Print digest"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:text-[var(--ink)] disabled:opacity-50 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {deliveryOpen && delivery && (
        <section className="no-print rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4 animate-fade-up">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[var(--ink)]">
                Morning Digest Delivery
              </h2>
              <p className="text-xs text-[var(--ink-secondary)]">
                Send this digest to Discord, Telegram, Email (Resend), or any webhook. Automate daily by calling{" "}
                <code className="font-mono bg-[var(--surface-muted)] px-1 py-0.5 rounded">POST /api/digest/deliver</code>.
              </p>
            </div>
            {delivery.lastDeliveryStatus && (
              <span className="text-[11px] font-mono text-[var(--ink-muted)]">
                Last: {delivery.lastDeliveryStatus}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-medium text-[var(--ink-secondary)]">Discord Webhook URL</span>
              <input
                type="url"
                value={delivery.discordWebhookUrl}
                onChange={(e) => setDelivery({ ...delivery, discordWebhookUrl: e.target.value })}
                placeholder="https://discord.com/api/webhooks/..."
                className="w-full h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] font-mono text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
              />
            </label>

            <label className="space-y-1">
              <span className="font-medium text-[var(--ink-secondary)]">Custom JSON Webhook URL</span>
              <input
                type="url"
                value={delivery.customWebhookUrl}
                onChange={(e) => setDelivery({ ...delivery, customWebhookUrl: e.target.value })}
                placeholder="https://hooks.example.com/digest"
                className="w-full h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] font-mono text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
              />
            </label>

            <label className="space-y-1">
              <span className="font-medium text-[var(--ink-secondary)]">Telegram Bot Token</span>
              <input
                type="password"
                value={delivery.telegramBotToken}
                onChange={(e) => setDelivery({ ...delivery, telegramBotToken: e.target.value })}
                placeholder="123456:ABC-DEF..."
                className="w-full h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] font-mono text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
              />
            </label>

            <label className="space-y-1">
              <span className="font-medium text-[var(--ink-secondary)]">Telegram Chat ID</span>
              <input
                type="text"
                value={delivery.telegramChatId}
                onChange={(e) => setDelivery({ ...delivery, telegramChatId: e.target.value })}
                placeholder="@channel or numeric chat ID"
                className="w-full h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] font-mono text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
              />
            </label>

            <label className="space-y-1">
              <span className="font-medium text-[var(--ink-secondary)]">Email Recipient (via Resend)</span>
              <input
                type="email"
                value={delivery.emailTo}
                onChange={(e) => setDelivery({ ...delivery, emailTo: e.target.value })}
                placeholder="you@example.com"
                className="w-full h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
              />
            </label>

            <label className="space-y-1">
              <span className="font-medium text-[var(--ink-secondary)]">Resend API Key</span>
              <input
                type="password"
                value={delivery.resendApiKey}
                onChange={(e) => setDelivery({ ...delivery, resendApiKey: e.target.value })}
                placeholder="re_..."
                className="w-full h-9 px-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] font-mono text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => void handleSaveDelivery()}
              disabled={savingDelivery}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)] disabled:opacity-50 cursor-pointer"
            >
              {savingDelivery && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save Settings
            </button>
            <button
              type="button"
              onClick={() => void handleSendNow()}
              disabled={sendingDelivery || !digest}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[var(--accent)] text-white text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {sendingDelivery ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Send Digest Now
            </button>
          </div>
        </section>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-24 text-sm text-[var(--ink-muted)] gap-2">
          <Loader2 className="h-4 w-4 animate-spin" />
          Compiling your AI briefing…
        </div>
      ) : !digest ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] py-16 px-6 text-center space-y-4">
          <h2 className="font-serif text-2xl font-semibold text-[var(--ink)]">
            No digest generated yet
          </h2>
          <p className="text-sm text-[var(--ink-secondary)] max-w-md mx-auto">
            Refresh your feeds on the main page first so Pulse News can compile today&apos;s top stories.
          </p>
          <Link
            href="/"
            className="inline-flex items-center h-9 px-4 rounded-lg bg-[var(--ink)] text-[var(--bg)] text-sm font-medium hover:opacity-90"
          >
            Go to Feed
          </Link>
        </div>
      ) : (
        <div className="space-y-8 animate-fade-up" dir={langInfo.rtl ? "rtl" : "ltr"}>
          {lang !== "en" && (
            <div className="no-print inline-flex items-center gap-2 text-xs text-[var(--accent)] bg-[var(--accent-soft)]/70 rounded-lg px-3.5 py-2">
              <Languages className="h-3.5 w-3.5" />
              {translating
                ? `Translating briefing to ${langInfo.nativeName}…`
                : `Translated to ${langInfo.nativeName} (${langInfo.label})`}
            </div>
          )}
          {/* Editorial Lead Card */}
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-10 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[var(--ink-muted)]">
              <span>{formatDigestDate(digest.date)}</span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] px-2.5 py-0.5">
                <Sparkles className="h-3 w-3" />
                {digest.mode === "extractive"
                  ? "Smart Local Synthesis"
                  : `${digest.mode.toUpperCase()} Synthesis`}
              </span>
            </div>

            <h2 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight leading-tight text-[var(--ink)]">
              {shownHeadline}
            </h2>

            <p className="text-base sm:text-lg leading-relaxed text-[var(--ink-secondary)] max-w-3xl">
              {shownOverview}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-5 border-t border-[var(--border)]">
              <div className="space-y-2.5">
                <h3 className="text-xs font-mono uppercase tracking-wider text-[var(--ink-muted)]">
                  Dominant Themes
                </h3>
                <div className="flex flex-wrap gap-2">
                  {digest.topTopics.map((t) => (
                    <span
                      key={t.topic}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-xs font-medium text-[var(--ink)]"
                    >
                      <span>#{t.topic}</span>
                      <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                        {t.count}
                      </span>
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-mono uppercase tracking-wider text-[var(--ink-muted)]">
                  Coverage Breakdown
                </h3>
                <div className="space-y-2">
                  {digest.categoryBreakdown.map((item) => (
                    <div key={item.category} className="flex items-center gap-3 text-xs">
                      <span className="w-24 text-[var(--ink-secondary)] truncate">
                        {item.category}
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-[var(--surface-muted)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--accent)]"
                          style={{
                            width: `${Math.max(8, (item.count / maxCatCount) * 100)}%`,
                          }}
                        />
                      </div>
                      <span className="font-mono w-6 text-right text-[var(--ink-muted)]">
                        {item.count}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Ranked Top Stories */}
          <section className="space-y-4">
            <h3 className="font-serif text-2xl font-semibold text-[var(--ink)]">
              Top {digest.articles.length} Stories to Know
            </h3>

            <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
              {digest.articles.map((article, idx) => (
                <article
                  key={article.id}
                  onClick={() => setActiveArticle(article)}
                  className="p-5 sm:p-6 hover:bg-[var(--surface-muted)]/40 transition-colors cursor-pointer flex gap-4 sm:gap-5"
                >
                  <span className="font-serif text-2xl sm:text-3xl font-semibold text-[var(--ink-muted)]/50 w-8 shrink-0 leading-none pt-0.5 tabular-nums">
                    {String(idx + 1).padStart(2, "0")}
                  </span>

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-secondary)]">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: article.sourceColor }}
                        />
                        {article.sourceName}
                      </span>
                      <span className="text-[var(--ink-muted)]">·</span>
                      <span className="text-[var(--ink-muted)] font-mono">
                        {formatRelativeTime(article.publishedAt)}
                      </span>
                      <span className="rounded bg-[var(--surface-muted)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)]">
                        {article.category}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[var(--trending)]">
                        <Flame className="h-3 w-3" />
                        {article.trendingScore}
                      </span>
                    </div>

                    <h4 className="font-serif text-xl font-semibold text-[var(--ink)] leading-snug hover:text-[var(--accent)] transition-colors">
                      {trDigest?.articles[article.id]?.title ?? article.title}
                    </h4>

                    <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                      {trDigest?.articles[article.id]?.summary ?? article.summary}
                    </p>
                  </div>

                  <div className="no-print flex flex-col items-end justify-start gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleToggleBookmark(article);
                      }}
                      title="Bookmark"
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border cursor-pointer ${
                        article.isBookmarked
                          ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                          : "border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                      }`}
                    >
                      <Bookmark
                        className="h-3.5 w-3.5"
                        fill={article.isBookmarked ? "currentColor" : "none"}
                      />
                    </button>
                    <a
                      href={article.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      title="Open original"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      <ArticleDrawer
        article={activeArticle}
        onClose={() => setActiveArticle(null)}
        onUpdate={handleArticleUpdate}
      />
    </div>
  );
}
