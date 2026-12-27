import type { ArticleRecord, RelatedArticleStub } from "./types";

const CLUSTER_STOPWORDS = new Set([
  "the", "and", "for", "that", "this", "with", "from", "have", "are", "was",
  "were", "will", "been", "being", "their", "about", "into", "more", "than",
  "also", "some", "when", "what", "which", "while", "where", "they", "them",
  "then", "there", "these", "those", "could", "would", "should", "over", "under",
  "after", "before", "between", "through", "just", "like", "make", "only", "very",
  "most", "both", "each", "other", "our", "out", "new", "one", "two", "first",
  "its", "not", "but", "all", "has", "had", "how", "who", "you", "via", "says",
  "said", "report", "reports", "live", "updates", "watch", "video", "photo",
  "news", "today", "amid", "back", "year", "years", "week", "day", "days",
]);

function significantTokens(title: string): Set<string> {
  const words = title
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !CLUSTER_STOPWORDS.has(w));
  return new Set(words);
}

function jaccardAndOverlap(a: Set<string>, b: Set<string>): { jaccard: number; overlap: number; shared: number } {
  if (a.size === 0 || b.size === 0) return { jaccard: 0, overlap: 0, shared: 0 };
  let shared = 0;
  for (const token of a) {
    if (b.has(token)) shared++;
  }
  const union = a.size + b.size - shared;
  const minSize = Math.min(a.size, b.size);
  return {
    jaccard: union > 0 ? shared / union : 0,
    overlap: minSize > 0 ? shared / minSize : 0,
    shared,
  };
}

/**
 * Groups near-duplicate / same-event stories across outlets so the feed shows
 * one representative card with a "Covered by N sources" badge and full outlet list.
 */
export function clusterArticles(articles: ArticleRecord[]): ArticleRecord[] {
  if (articles.length <= 1) return articles;

  const tokenized = articles.map((article) => ({
    article,
    tokens: significantTokens(article.title),
  }));

  const clusters: Array<{
    lead: ArticleRecord;
    leadTokens: Set<string>;
    members: ArticleRecord[];
    seenSources: Set<string>;
  }> = [];

  for (const item of tokenized) {
    let matched: (typeof clusters)[number] | null = null;
    for (const cluster of clusters) {
      // Only cluster stories published within 72h of each other
      const dt = Math.abs(
        new Date(item.article.publishedAt).getTime() - new Date(cluster.lead.publishedAt).getTime()
      );
      if (dt > 72 * 36e5) continue;

      const { jaccard, overlap, shared } = jaccardAndOverlap(item.tokens, cluster.leadTokens);
      const isSameEvent =
        (shared >= 4 && jaccard >= 0.38) ||
        (shared >= 3 && overlap >= 0.62 && jaccard >= 0.32);

      if (isSameEvent) {
        matched = cluster;
        break;
      }
    }

    if (matched) {
      if (!matched.seenSources.has(item.article.sourceId) || matched.members.length < 6) {
        matched.members.push(item.article);
        matched.seenSources.add(item.article.sourceId);
      }
    } else {
      clusters.push({
        lead: item.article,
        leadTokens: item.tokens,
        members: [item.article],
        seenSources: new Set([item.article.sourceId]),
      });
    }
  }

  return clusters.map((cluster) => {
    const uniqueSources = new Set(cluster.members.map((m) => m.sourceId)).size;
    const relatedArticles: RelatedArticleStub[] = cluster.members
      .filter((m) => m.id !== cluster.lead.id)
      .slice(0, 5)
      .map((m) => ({
        id: m.id,
        title: m.title,
        sourceName: m.sourceName,
        sourceColor: m.sourceColor,
        url: m.url,
        publishedAt: m.publishedAt,
      }));

    return {
      ...cluster.lead,
      coverageCount: Math.max(1, uniqueSources),
      relatedArticles,
    };
  });
}
