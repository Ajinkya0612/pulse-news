"use client";

import { useState } from "react";
import {
  Bell,
  Bookmark,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Flame,
  Layers,
  MapPin,
  MessageSquare,
  Sparkles,
} from "lucide-react";
import { formatDistanceKm } from "@/lib/geo";
import type { ArticleRecord } from "@/lib/types";
import { formatRelativeTime, getHostname } from "@/lib/utils";
import { AngleBadge } from "./AngleBadge";
import { SourceAvatar } from "./SourceAvatar";

interface ArticleCardProps {
  article: ArticleRecord;
  variant?: "hero" | "standard" | "compact";
  onOpen: (article: ArticleRecord) => void;
  onToggleBookmark: (article: ArticleRecord) => void;
  onTopicClick?: (topic: string) => void;
}

export function ArticleCard({
  article,
  variant = "standard",
  onOpen,
  onToggleBookmark,
  onTopicClick,
}: ArticleCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const showImage = Boolean(article.imageUrl && !imgFailed);
  const hostname = getHostname(article.url);
  const uniqueKeyPoints = article.keyPoints.filter(
    (kp) => !article.summary.includes(kp.slice(0, 50))
  );
  const coverageCount = article.coverageCount ?? 1;

  async function handleShare(e: React.MouseEvent) {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(article.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  if (variant === "compact") {
    return (
      <article
        onClick={() => onOpen(article)}
        className={`group cursor-pointer flex items-start sm:items-center justify-between gap-4 px-4 py-3.5 hover:bg-[var(--surface-muted)]/50 transition-colors ${
          article.isRead ? "opacity-75" : ""
        }`}
      >
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <SourceAvatar
              name={article.sourceName}
              url={article.url}
              color={article.sourceColor}
              size={14}
            />
            <span className="font-medium text-[var(--ink-secondary)]">
              {article.sourceName}
            </span>
            <span className="font-mono text-[var(--ink-muted)]">
              {formatRelativeTime(article.publishedAt)}
            </span>
            <span className="rounded bg-[var(--surface-muted)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
              {article.category}
            </span>
            <AngleBadge angle={article.angle} />
            {article.distanceKm !== undefined && (
              <span className="inline-flex items-center gap-1 rounded bg-teal-500/15 px-1.5 py-0.5 text-[10px] font-mono text-teal-700 dark:text-teal-300">
                <MapPin className="h-2.5 w-2.5" />
                {formatDistanceKm(article.distanceKm)}
                {article.locationLabel ? ` · ${article.locationLabel}` : ""}
              </span>
            )}
            {coverageCount > 1 && (
              <span className="inline-flex items-center gap-1 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-mono text-[var(--accent)]">
                <Layers className="h-2.5 w-2.5" />
                {coverageCount} outlets
              </span>
            )}
            {article.matchedKeywords && article.matchedKeywords.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-mono text-amber-700 dark:text-amber-300">
                <Bell className="h-2.5 w-2.5" />
                {article.matchedKeywords[0]}
              </span>
            )}
          </div>
          <h3 className="font-serif text-lg font-semibold leading-snug text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors line-clamp-2">
            {article.title}
          </h3>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleShare}
            title="Copy link"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleBookmark(article);
            }}
            title={article.isBookmarked ? "Remove bookmark" : "Bookmark"}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-md cursor-pointer ${
              article.isBookmarked
                ? "text-[var(--accent)] bg-[var(--accent-soft)]"
                : "text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" fill={article.isBookmarked ? "currentColor" : "none"} />
          </button>
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            title="Open original"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </article>
    );
  }

  if (variant === "hero") {
    return (
      <article
        onClick={() => onOpen(article)}
        className="group cursor-pointer rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden transition-all duration-200 hover:border-[var(--border-strong)] hover:shadow-md grid grid-cols-1 lg:grid-cols-12"
      >
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--trending-soft)] text-[var(--trending)] px-2.5 py-0.5 font-mono font-medium">
                <Flame className="h-3 w-3" />
                Top Story · {article.trendingScore}
              </span>
              <AngleBadge angle={article.angle} />
              {article.distanceKm !== undefined && (
                <span className="inline-flex items-center gap-1 rounded-full bg-teal-500/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-teal-700 dark:text-teal-300">
                  <MapPin className="h-3 w-3" />
                  {formatDistanceKm(article.distanceKm)}
                  {article.locationLabel ? ` · ${article.locationLabel}` : ""}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-secondary)]">
                <SourceAvatar
                  name={article.sourceName}
                  url={article.url}
                  color={article.sourceColor}
                  size={15}
                />
                {article.sourceName}
              </span>
              <span className="text-[var(--ink-muted)] font-mono">
                {formatRelativeTime(article.publishedAt)}
              </span>
              <span className="rounded-md bg-[var(--surface-muted)] px-2 py-0.5 text-[var(--ink-secondary)] font-medium">
                {article.category}
              </span>
              {coverageCount > 1 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--accent)]">
                  <Layers className="h-3 w-3" />
                  Covered by {coverageCount} sources
                </span>
              )}
            </div>

            <h2 className="font-serif text-2xl sm:text-4xl font-semibold leading-[1.14] tracking-tight text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors">
              {article.title}
            </h2>

            <p className="text-[var(--ink-secondary)] text-base leading-relaxed max-w-2xl">
              {article.summary}
            </p>

            {uniqueKeyPoints.length > 0 && (
              <ul className="space-y-1.5 pt-1 text-sm text-[var(--ink-secondary)]">
                {uniqueKeyPoints.slice(0, 2).map((point, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <Sparkles className="h-3.5 w-3.5 text-[var(--accent)] mt-1 shrink-0" />
                    <span className="leading-snug">{point}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--border)]">
            <div className="flex flex-wrap items-center gap-1.5">
              {article.matchedKeywords && article.matchedKeywords.length > 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-mono px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300">
                  <Bell className="h-3 w-3" />
                  {article.matchedKeywords[0]}
                </span>
              )}
              {article.topics.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onTopicClick?.(topic);
                  }}
                  className="text-xs font-mono px-2 py-0.5 rounded-md border border-[var(--border)] text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                >
                  #{topic}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {article.hnPoints > 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-mono text-[var(--ink-muted)] mr-1">
                  <MessageSquare className="h-3.5 w-3.5" />
                  {article.hnPoints} pts · {article.hnComments}
                </span>
              )}
              <button
                type="button"
                onClick={handleShare}
                title="Copy article link"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleBookmark(article);
                }}
                title={article.isBookmarked ? "Remove bookmark" : "Save bookmark"}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                  article.isBookmarked
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--surface-muted)]"
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" fill={article.isBookmarked ? "currentColor" : "none"} />
              </button>
              <a
                href={article.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[var(--ink)] text-[var(--bg)] text-xs font-medium hover:opacity-90 transition-opacity"
              >
                Read
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[220px] lg:min-h-full bg-[var(--surface-muted)] border-t lg:border-t-0 lg:border-l border-[var(--border)] overflow-hidden">
          {showImage ? (
            <img
              src={article.imageUrl!}
              alt={article.title}
              onError={() => setImgFailed(true)}
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <div
              className="h-full w-full p-8 flex flex-col justify-between"
              style={{
                background: `radial-gradient(circle at 85% 20%, ${article.sourceColor}26, transparent 55%), linear-gradient(135deg, var(--surface-muted), var(--bg))`,
              }}
            >
              <span
                className="inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-xs font-mono font-medium text-white"
                style={{ backgroundColor: article.sourceColor }}
              >
                {article.sourceName}
              </span>
              <div>
                <p className="font-mono text-xs uppercase tracking-widest text-[var(--ink-muted)] mb-2">
                  {hostname || article.category}
                </p>
                <p className="font-serif text-3xl text-[var(--ink)]/20 leading-none font-semibold">
                  {article.topics[0] ?? article.category}
                </p>
              </div>
            </div>
          )}
        </div>
      </article>
    );
  }

  return (
    <article
      onClick={() => onOpen(article)}
      className={`group cursor-pointer rounded-xl border border-[var(--border)] bg-[var(--surface)] flex flex-col justify-between overflow-hidden transition-all duration-200 hover:border-[var(--border-strong)] hover:shadow-md ${
        article.isRead ? "opacity-80" : ""
      } ${article.matchedKeywords?.length ? "ring-1 ring-amber-500/35" : ""}`}
    >
      <div>
        {showImage ? (
          <div className="relative h-40 w-full bg-[var(--surface-muted)] overflow-hidden border-b border-[var(--border)]">
            <img
              src={article.imageUrl!}
              alt={article.title}
              onError={() => setImgFailed(true)}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
            <span className="absolute top-2.5 left-2.5 rounded-md bg-black/65 backdrop-blur-sm px-2 py-0.5 text-[11px] font-medium text-white">
              {article.category}
            </span>
            {coverageCount > 1 && (
              <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-2 py-0.5 text-[10px] font-mono font-medium text-white shadow">
                <Layers className="h-2.5 w-2.5" />
                {coverageCount} sources
              </span>
            )}
          </div>
        ) : (
          <div
            className="h-1.5 w-full"
            style={{ backgroundColor: article.sourceColor }}
          />
        )}

        <div className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ink-secondary)] truncate">
              <SourceAvatar
                name={article.sourceName}
                url={article.url}
                color={article.sourceColor}
                size={14}
              />
              <span className="truncate">{article.sourceName}</span>
            </span>
            <span className="font-mono text-[var(--ink-muted)] shrink-0">
              {formatRelativeTime(article.publishedAt)}
            </span>
          </div>

          <h3 className="font-serif text-[1.2rem] font-semibold leading-snug tracking-tight text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors line-clamp-3">
            {article.title}
          </h3>

          <p className="text-sm text-[var(--ink-secondary)] leading-relaxed line-clamp-3">
            {article.summary}
          </p>
        </div>
      </div>

      <div className="px-5 pb-4 pt-3 mt-auto space-y-3 border-t border-[var(--border)]/70">
        <div className="flex flex-wrap items-center gap-1.5">
          {!showImage && (
            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[var(--surface-muted)] text-[var(--ink-secondary)]">
              {article.category}
            </span>
          )}
          <AngleBadge angle={article.angle} />
          {article.distanceKm !== undefined && (
            <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-700 dark:text-teal-300">
              <MapPin className="h-2.5 w-2.5" />
              {formatDistanceKm(article.distanceKm)}
              {article.locationLabel ? ` · ${article.locationLabel}` : ""}
            </span>
          )}
          {!showImage && coverageCount > 1 && (
            <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)]">
              <Layers className="h-2.5 w-2.5" />
              {coverageCount} sources
            </span>
          )}
          {article.matchedKeywords && article.matchedKeywords.length > 0 && (
            <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
              <Bell className="h-2.5 w-2.5" />
              {article.matchedKeywords[0]}
            </span>
          )}
          {article.topics.slice(0, 2).map((topic) => (
            <button
              key={topic}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onTopicClick?.(topic);
              }}
              className="text-[11px] font-mono px-1.5 py-0.5 rounded border border-[var(--border)] text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
            >
              #{topic}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
          <div className="flex items-center gap-3 font-mono">
            <span className="inline-flex items-center gap-1" title="Trending score">
              <Flame className="h-3 w-3 text-[var(--trending)]" />
              {article.personalScore ?? article.trendingScore}
            </span>
            <span className="inline-flex items-center gap-1" title="Estimated read time">
              <Clock className="h-3 w-3" />
              {article.readingTimeMin}m
            </span>
            {article.hnPoints > 0 && (
              <span className="inline-flex items-center gap-1" title="Hacker News points">
                <MessageSquare className="h-3 w-3" />
                {article.hnPoints}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            {article.summaryMode !== "extractive" && (
              <span
                title={`Summarized with ${article.summaryMode}`}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--accent)]"
              >
                <Sparkles className="h-3.5 w-3.5" />
              </span>
            )}
            <button
              type="button"
              onClick={handleShare}
              title="Copy link"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] transition-colors cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleBookmark(article);
              }}
              title={article.isBookmarked ? "Remove bookmark" : "Bookmark story"}
              className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors cursor-pointer ${
                article.isBookmarked
                  ? "text-[var(--accent)] bg-[var(--accent-soft)]"
                  : "hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" fill={article.isBookmarked ? "currentColor" : "none"} />
            </button>
            <a
              href={article.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              title="Open original article"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-[var(--surface-muted)] hover:text-[var(--ink)] transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>
    </article>
  );
}
