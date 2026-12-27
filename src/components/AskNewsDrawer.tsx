"use client";

import { useState } from "react";
import {
  ExternalLink,
  Loader2,
  MessageSquareText,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import type { AskResponse } from "@/lib/types";
import { formatRelativeTime } from "@/lib/utils";

const QUICK_PROMPTS = [
  "What happened in cricket and sports today?",
  "Summarize the latest India news",
  "Any big politics or world headlines?",
  "What is trending in AI and tech?",
];

interface AskNewsDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function AskNewsDrawer({ open, onClose }: AskNewsDrawerProps) {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<Array<{ q: string; res: AskResponse }>>([]);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function ask(rawQ: string) {
    const q = rawQ.trim();
    if (!q || loading) return;
    setLoading(true);
    setError(null);
    setQuestion("");
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const data = (await res.json()) as AskResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to get answer");
      setHistory((prev) => [...prev, { q, res: data }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not answer right now.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <aside className="animate-drawer-in relative z-10 w-full max-w-lg h-full bg-[var(--surface)] border-l border-[var(--border)] shadow-2xl flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border)]">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-serif text-lg font-semibold leading-none text-[var(--ink)]">
                Ask the News
              </h2>
              <p className="text-[11px] font-mono text-[var(--ink-muted)] mt-0.5">
                Grounded in your live newsroom database
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Ask the News"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {history.length === 0 && !loading && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-4 text-sm text-[var(--ink-secondary)] leading-relaxed">
                Ask about any topic — sports scores, Indian politics, global markets, or AI launches. Answers cite stories directly from your synced feeds.
              </div>
              <div className="space-y-2">
                <p className="text-[11px] font-mono uppercase tracking-wider text-[var(--ink-muted)]">
                  Try asking
                </p>
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void ask(prompt)}
                    className="w-full text-left flex items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                  >
                    <MessageSquareText className="h-3.5 w-3.5 text-[var(--ink-muted)] shrink-0" />
                    <span>{prompt}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {history.map((turn, idx) => (
            <div key={idx} className="space-y-3">
              <div className="ml-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-[var(--ink)] text-[var(--bg)] px-4 py-2.5 text-sm">
                {turn.q}
              </div>

              <div className="rounded-2xl rounded-tl-sm border border-[var(--border)] bg-[var(--bg)] p-4 space-y-3">
                <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[var(--accent)]">
                  <span className="inline-flex items-center gap-1">
                    <Sparkles className="h-3 w-3" />
                    {turn.res.mode === "extractive"
                      ? "Smart Local Synthesis"
                      : `${turn.res.mode} Synthesis`}
                  </span>
                  <span>{turn.res.citations.length} sources</span>
                </div>
                <p className="text-sm leading-relaxed text-[var(--ink)] whitespace-pre-line">
                  {turn.res.answer}
                </p>

                {turn.res.citations.length > 0 && (
                  <div className="pt-2 border-t border-[var(--border)] space-y-1.5">
                    <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--ink-muted)]">
                      Citations
                    </p>
                    <div className="space-y-1">
                      {turn.res.citations.slice(0, 5).map((c) => (
                        <a
                          key={c.id}
                          href={c.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-start justify-between gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-[var(--surface-muted)] transition-colors"
                        >
                          <span className="text-[var(--ink-secondary)] line-clamp-1">
                            <span className="font-mono text-[var(--accent)] mr-1">[{c.index}]</span>
                            {c.title}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--ink-muted)] shrink-0">
                            {formatRelativeTime(c.publishedAt)}
                            <ExternalLink className="h-2.5 w-2.5" />
                          </span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-sm text-[var(--ink-muted)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
              Searching headlines and synthesizing answer…
            </div>
          )}

          {error && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void ask(question);
          }}
          className="p-4 border-t border-[var(--border)] bg-[var(--bg)] flex items-center gap-2"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about today's news…"
            className="flex-1 h-10 px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
          />
          <button
            type="submit"
            disabled={!question.trim() || loading}
            aria-label="Send question"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent)] text-white hover:opacity-90 disabled:opacity-50 cursor-pointer shrink-0"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </aside>
    </div>
  );
}
