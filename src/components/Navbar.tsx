"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Bookmark, Languages, MessageSquareText, Newspaper, Rss, Sparkles } from "lucide-react";
import { LANGUAGE_GROUPS, LANGUAGES } from "@/lib/languages";
import { AskNewsDrawer } from "./AskNewsDrawer";
import { useLanguage } from "./LanguageProvider";
import { ThemeToggle } from "./ThemeToggle";

const NAV_ITEMS = [
  { href: "/", label: "Feed", icon: Newspaper },
  { href: "/digest", label: "Digest", icon: Sparkles },
  { href: "/watchlist", label: "Following", icon: Bell },
  { href: "/bookmarks", label: "Bookmarks", icon: Bookmark },
  { href: "/sources", label: "Sources", icon: Rss },
];

export function Navbar() {
  const pathname = usePathname();
  const [askOpen, setAskOpen] = useState(false);
  const { lang, setLang } = useLanguage();

  return (
    <>
      <header className="no-print sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 group shrink-0">
            <span className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--ink)] text-[var(--bg)] shadow-sm">
              <span className="font-serif text-lg font-semibold leading-none tracking-tight">P</span>
              <span
                className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-[var(--bg)]"
                title="Live news aggregation active"
              />
            </span>
            <div className="flex flex-col leading-none">
              <span className="font-serif text-xl font-semibold tracking-tight text-[var(--ink)]">
                Pulse News
              </span>
              <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[var(--ink-muted)] mt-0.5 hidden sm:block">
                Global &amp; AI News
              </span>
            </div>
          </Link>

          <nav className="flex items-center gap-1 overflow-x-auto scrollbar-none py-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                    active
                      ? "bg-[var(--surface-muted)] text-[var(--ink)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink)] hover:bg-[var(--surface-muted)]/60"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden lg:inline">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <div className="relative inline-flex items-center" title="Translate news language">
              <Languages className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--ink-muted)]" />
              <select
                value={lang}
                onChange={(e) => setLang(e.target.value)}
                aria-label="Translate news language"
                className="h-9 pl-7 pr-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--ink)] focus:outline-none focus:border-[var(--accent)] cursor-pointer max-w-[115px] sm:max-w-[135px]"
              >
                <option value="en">English</option>
                {LANGUAGE_GROUPS.map((group) => (
                  <optgroup key={group} label={group}>
                    {LANGUAGES.filter((l) => l.group === group).map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.nativeName} ({l.code.toUpperCase()})
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => setAskOpen(true)}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[var(--accent)]/30 bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer"
              title="Ask questions grounded in today's news"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Ask News</span>
            </button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <AskNewsDrawer open={askOpen} onClose={() => setAskOpen(false)} />
    </>
  );
}
