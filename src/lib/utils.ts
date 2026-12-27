import type { ArticleRecord, DigestRecord } from "./types";

export function formatRelativeTime(isoDate: string): string {
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ts).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function formatFullDate(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDigestDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function articleToMarkdown(article: ArticleRecord): string {
  const lines = [
    `### [${article.title}](${article.url})`,
    `*${article.sourceName} · ${article.category} · ${formatFullDate(article.publishedAt)}*`,
    "",
    article.summary,
  ];
  if (article.keyPoints.length > 0) {
    lines.push("", ...article.keyPoints.map((kp) => `- ${kp}`));
  }
  return lines.join("\n");
}

export function digestToMarkdown(digest: DigestRecord): string {
  const lines = [
    `# Pulse News Daily Digest — ${formatDigestDate(digest.date)}`,
    "",
    `## ${digest.headline}`,
    "",
    digest.overview,
    "",
    `**Top Themes:** ${digest.topTopics.map((t) => `${t.topic} (${t.count})`).join(", ")}`,
    "",
    "---",
    "",
    ...digest.articles.map((a, i) => `${i + 1}. **[${a.title}](${a.url})**\n   - *${a.sourceName} · ${a.category} · Trending ${a.trendingScore}*\n   - ${a.summary}\n`),
    "---",
    `*Generated via Pulse News (${digest.mode === "extractive" ? "Smart Local" : digest.mode})*`,
  ];
  return lines.join("\n");
}

export function bookmarksToMarkdown(articles: ArticleRecord[]): string {
  const lines = [
    "# Pulse News — Saved Reading List",
    "",
    `*Exported ${new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })} · ${articles.length} saved stories*`,
    "",
    ...articles.map((a) => `${articleToMarkdown(a)}\n\n---`),
  ];
  return lines.join("\n\n");
}

export function downloadTextFile(filename: string, content: string, mime = "text/markdown;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
