"use client";

import { useEffect, useState } from "react";
import { Radio, X } from "lucide-react";
import type { ArticleRecord } from "@/lib/types";
import { formatRelativeTime } from "@/lib/utils";

interface BreakingTickerProps {
  onSelectArticle?: (article: ArticleRecord) => void;
}

export function BreakingTicker({ onSelectArticle }: BreakingTickerProps) {
  const [items, setItems] = useState<ArticleRecord[]>([]);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem("pulse-hide-ticker") === "1") {
        setHidden(true);
        return;
      }
    } catch {
      // ignore
    }
    fetch("/api/breaking")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { items?: ArticleRecord[] } | null) => {
        if (data?.items) setItems(data.items.slice(0, 8));
      })
      .catch(() => {});
  }, []);

  if (hidden || items.length === 0) return null;

  function dismiss() {
    setHidden(true);
    try {
      localStorage.setItem("pulse-hide-ticker", "1");
    } catch {
      // ignore
    }
  }

  const duplicated = [...items, ...items];

  return (
    <div className="no-print border-b border-[var(--border)] bg-[var(--surface)]/80 overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-9 flex items-center gap-3">
        <span className="inline-flex items-center gap-1.5 rounded bg-rose-600 px-2 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-wider text-white shrink-0">
          <Radio className="h-3 w-3 animate-pulse" />
          Live
        </span>

        <div className="flex-1 overflow-hidden relative group">
          <div className="flex items-center gap-8 whitespace-nowrap animate-ticker group-hover:[animation-play-state:paused]">
            {duplicated.map((item, idx) => (
              <button
                key={`${item.id}-${idx}`}
                type="button"
                onClick={() => {
                  if (onSelectArticle) {
                    onSelectArticle(item);
                  } else {
                    window.open(item.url, "_blank", "noopener,noreferrer");
                  }
                }}
                className="inline-flex items-center gap-2 text-xs text-[var(--ink-secondary)] hover:text-[var(--accent)] transition-colors cursor-pointer"
              >
                <span className="font-mono text-[10px] uppercase text-[var(--ink-muted)]">
                  {item.category}
                </span>
                <span className="font-medium text-[var(--ink)]">{item.title}</span>
                <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                  {formatRelativeTime(item.publishedAt)}
                </span>
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={dismiss}
          title="Hide breaking ticker"
          aria-label="Hide breaking ticker"
          className="text-[var(--ink-muted)] hover:text-[var(--ink)] shrink-0 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
