"use client";

import { useEffect, useState } from "react";
import {
  Bookmark,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Flame,
  Languages,
  Layers,
  Loader2,
  MapPin,
  MessageSquare,
  Sparkles,
  X,
} from "lucide-react";
import { formatDistanceKm } from "@/lib/geo";
import type { ArticleRecord } from "@/lib/types";
import { articleToMarkdown, formatFullDate, formatRelativeTime, getHostname } from "@/lib/utils";
import { AngleBadge } from "./AngleBadge";
import { AudioBriefingButton } from "./AudioBriefingButton";
import { useLanguage } from "./LanguageProvider";
import { SourceAvatar } from "./SourceAvatar";
import { useToast } from "./ToastProvider";

interface ArticleDrawerProps {
  article: ArticleRecord | null;
  onClose: () => void;
  onUpdate: (updated: ArticleRecord) => void;
  onTopicClick?: (topic: string) => void;
}

export function ArticleDrawer({
  article,
  onClose,
  onUpdate,
  onTopicClick,
}: ArticleDrawerProps) {
  const { pushToast } = useToast();
  const { lang, langInfo, translateTexts } = useLanguage();
  const [summarizing, setSummarizing] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [tr, setTr] = useState<{
    title: string;
    summary: string;
    excerpt: string;
    keyPoints: string[];
  } | null>(null);

  useEffect(() => {
    setImgFailed(false);
    setShowOriginal(false);
  }, [article?.id]);

  useEffect(() => {
    if (!article || lang === "en" || showOriginal) {
      setTr(null);
      return;
    }
    let active = true;
    setTranslating(true);
    const kp = article.keyPoints ?? [];
    const batch = [article.title, article.summary, article.rawExcerpt ?? "", ...kp];
    void translateTexts(batch, lang)
      .then((out) => {
        if (!active) return;
        setTr({
          title: out[0] ?? article.title,
          summary: out[1] ?? article.summary,
          excerpt: out[2] ?? article.rawExcerpt ?? "",
          keyPoints: out.slice(3),
        });
      })
      .finally(() => {
        if (active) setTranslating(false);
      });
    return () => {
      active = false;
    };
  }, [article, lang, showOriginal, translateTexts]);

  useEffect(() => {
    if (!article) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [article, onClose]);

  if (!article) return null;

  async function toggleFlag(patch: { isBookmarked?: boolean; isRead?: boolean }) {
    if (!article) return;
    try {
      const res = await fetch(`/api/articles/${article.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { article: ArticleRecord };
      onUpdate(data.article);
      if (patch.isBookmarked !== undefined) {
        pushToast(
          patch.isBookmarked ? "Saved to bookmarks" : "Removed from bookmarks",
          "success"
        );
      }
    } catch {
      pushToast("Could not update story.", "error");
    }
  }

  async function rerunSummary() {
    if (!article || summarizing) return;
    setSummarizing(true);
    try {
      const res = await fetch(`/api/articles/${article.id}/summarize`, {
        method: "POST",
      });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as {
        article: ArticleRecord;
        usedLlm: boolean;
        mode: string;
        scraped?: boolean;
      };
      onUpdate(data.article);
      const sourceNote = data.scraped ? "Fetched fuller article text & " : "";
      pushToast(
        data.usedLlm
          ? `${sourceNote}upgraded summary using ${data.mode.toUpperCase()}.`
          : `${sourceNote}refreshed summary in Smart Local mode (add GEMINI_API_KEY or OPENAI_BASE_URL for LLM summaries).`,
        "info"
      );
    } catch {
      pushToast("Failed to refresh summary.", "error");
    } finally {
      setSummarizing(false);
    }
  }

  async function copyText(text: string, type: "link" | "md") {
    try {
      await navigator.clipboard.writeText(text);
      if (type === "link") {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 1800);
        pushToast("Link copied to clipboard", "success");
      } else {
        setCopiedMd(true);
        setTimeout(() => setCopiedMd(false), 1800);
        pushToast("Markdown citation copied", "success");
      }
    } catch {
      pushToast("Clipboard access unavailable.", "error");
    }
  }

  const displayTitle = tr?.title ?? article.title;
  const displaySummary = tr?.summary ?? article.summary;
  const displayExcerpt = tr?.excerpt ?? article.rawExcerpt;
  const displayKeyPoints = tr?.keyPoints ?? article.keyPoints;
  const isRtl = Boolean(tr && langInfo.rtl && !showOriginal);

  const modeBadge =
    article.summaryMode === "gemini"
      ? "Gemini AI Summary"
      : article.summaryMode === "openai"
        ? "OpenAI Summary"
        : "Smart Local Summary";

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true">
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <aside className="animate-drawer-in relative z-10 w-full max-w-2xl h-full bg-[var(--surface)] border-l border-[var(--border)] shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)] shrink-0">
          <div className="flex items-center gap-2 text-xs">
            <SourceAvatar
              name={article.sourceName}
              url={article.url}
              color={article.sourceColor}
              size={16}
            />
            <span className="font-semibold text-[var(--ink)]">{article.sourceName}</span>
            <AngleBadge angle={article.angle} />
            {article.distanceKm !== undefined && (
              <span className="inline-flex items-center gap-1 rounded bg-teal-500/15 px-1.5 py-0.5 text-[10px] font-mono text-teal-700 dark:text-teal-300">
                <MapPin className="h-2.5 w-2.5" />
                {formatDistanceKm(article.distanceKm)}
                {article.locationLabel ? ` · ${article.locationLabel}` : ""}
              </span>
            )}
            <span className="text-[var(--ink-muted)] hidden sm:inline">·</span>
            <span className="text-[var(--ink-muted)] font-mono hidden sm:inline">
              {getHostname(article.url)}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close briefing"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--surface-muted)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6" dir={isRtl ? "rtl" : "ltr"}>
          {lang !== "en" && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/60 px-3 py-1.5 text-xs">
              <span className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)]">
                <Languages className="h-3.5 w-3.5 text-[var(--accent)]" />
                {translating
                  ? `Translating to ${langInfo.nativeName}…`
                  : showOriginal
                    ? "Showing original English"
                    : `Translated to ${langInfo.nativeName}`}
              </span>
              <button
                type="button"
                onClick={() => setShowOriginal((v) => !v)}
                className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
              >
                {showOriginal ? `Translate to ${langInfo.label}` : "Show original"}
              </button>
            </div>
          )}

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[var(--ink-muted)]">
              <span className="rounded-md bg-[var(--surface-muted)] px-2 py-0.5 text-[var(--ink-secondary)] font-sans font-medium">
                {article.category}
              </span>
              <span>{formatFullDate(article.publishedAt)}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {article.readingTimeMin} min read
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-1 text-[var(--trending)]">
                <Flame className="h-3 w-3" />
                Score {article.trendingScore}
              </span>
            </div>

            <h2 className="font-serif text-2xl sm:text-3xl font-semibold leading-tight tracking-tight text-[var(--ink)]">
              {displayTitle}
            </h2>

            {article.author && (
              <p className="text-sm text-[var(--ink-muted)]">By {article.author}</p>
            )}
          </div>

          {article.imageUrl && !imgFailed && (
            <div className="rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface-muted)] max-h-72">
              <img
                src={article.imageUrl}
                alt={article.title}
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover max-h-72"
              />
            </div>
          )}

          <section className="rounded-xl border border-[var(--accent)]/25 bg-[var(--accent-soft)]/50 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-[var(--accent)]">
                <Sparkles className="h-3.5 w-3.5" />
                {modeBadge}
              </span>
              <div className="flex items-center gap-2">
                <AudioBriefingButton
                  compact
                  label="Listen"
                  speechLocale={tr && !showOriginal ? langInfo.speechLocale : "en-US"}
                  text={`${displayTitle}. ${displaySummary}`}
                />
                <button
                  type="button"
                  onClick={rerunSummary}
                  disabled={summarizing}
                  className="inline-flex items-center gap-1.5 h-8 text-xs font-medium px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:text-[var(--ink)] disabled:opacity-60 cursor-pointer"
                >
                  {summarizing ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Sparkles className="h-3 w-3" />
                  )}
                  {summarizing ? "Summarizing…" : "Re-run"}
                </button>
              </div>
            </div>
            <p className="text-[15px] leading-relaxed text-[var(--ink)]">{displaySummary}</p>
            {displayKeyPoints.filter((kp) => !displaySummary.includes(kp.slice(0, 50))).length > 0 && (
              <div className="pt-2 border-t border-[var(--border)]/60 space-y-1.5">
                <p className="text-[11px] font-mono uppercase tracking-wider text-[var(--ink-muted)]">
                  Key Takeaways
                </p>
                <ul className="space-y-1.5 text-sm text-[var(--ink-secondary)]">
                  {displayKeyPoints
                    .filter((kp) => !displaySummary.includes(kp.slice(0, 50)))
                    .map((kp, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-2 h-1.5 w-1.5 rounded-full bg-[var(--accent)] shrink-0" />
                        <span>{kp}</span>
                      </li>
                    ))}
                </ul>
              </div>
            )}
          </section>

          {displayExcerpt && displayExcerpt.length > displaySummary.length + 40 && (
            <section className="space-y-2">
              <h3 className="text-xs font-mono uppercase tracking-wider text-[var(--ink-muted)]">
                Feed Excerpt
              </h3>
              <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
                {displayExcerpt}
              </p>
            </section>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {article.topics.map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => {
                  onTopicClick?.(topic);
                  onClose();
                }}
                className="text-xs font-mono px-2.5 py-1 rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
              >
                #{topic}
              </button>
            ))}
          </div>

          {article.relatedArticles && article.relatedArticles.length > 0 && (
            <section className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 space-y-2.5">
              <p className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[var(--accent)]">
                <Layers className="h-3.5 w-3.5" />
                Full Coverage · {article.coverageCount ?? article.relatedArticles.length + 1} outlets
              </p>
              <div className="divide-y divide-[var(--border)]">
                {article.relatedArticles.map((rel) => (
                  <a
                    key={rel.id}
                    href={rel.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2.5 flex items-start justify-between gap-3 group"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-xs font-medium text-[var(--ink-secondary)] flex items-center gap-1.5">
                        <SourceAvatar
                          name={rel.sourceName}
                          url={rel.url}
                          color={rel.sourceColor}
                          size={13}
                        />
                        {rel.sourceName}
                        <span className="font-mono text-[var(--ink-muted)]">
                          · {formatRelativeTime(rel.publishedAt)}
                        </span>
                      </p>
                      <p className="text-sm text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors">
                        {rel.title}
                      </p>
                    </div>
                    <ExternalLink className="h-3.5 w-3.5 text-[var(--ink-muted)] mt-1 shrink-0" />
                  </a>
                ))}
              </div>
            </section>
          )}

          {article.hnUrl && (
            <a
              href={article.hnUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/60 px-4 py-3 text-sm hover:border-[var(--border-strong)] transition-colors"
            >
              <span className="inline-flex items-center gap-2 font-medium text-[var(--ink)]">
                <MessageSquare className="h-4 w-4 text-orange-500" />
                Join the Hacker News discussion
              </span>
              <span className="font-mono text-xs text-[var(--ink-muted)]">
                {article.hnPoints} pts · {article.hnComments} comments →
              </span>
            </a>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[var(--border)] bg-[var(--bg)] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => toggleFlag({ isBookmarked: !article.isBookmarked })}
              className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                article.isBookmarked
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:text-[var(--ink)]"
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" fill={article.isBookmarked ? "currentColor" : "none"} />
              {article.isBookmarked ? "Bookmarked" : "Bookmark"}
            </button>
            <button
              type="button"
              onClick={() => toggleFlag({ isRead: !article.isRead })}
              className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                article.isRead
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:text-[var(--ink)]"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {article.isRead ? "Read" : "Mark read"}
            </button>
            <button
              type="button"
              onClick={() => copyText(article.url, "link")}
              title="Copy link"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
            >
              {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => copyText(articleToMarkdown(article), "md")}
              title="Copy Markdown citation"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
            >
              {copiedMd ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <FileText className="h-3.5 w-3.5" />}
            </button>
          </div>

          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[var(--ink)] text-[var(--bg)] text-sm font-medium hover:opacity-90 transition-opacity"
          >
            Open Original
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </aside>
    </div>
  );
}
