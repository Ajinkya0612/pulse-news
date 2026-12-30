import { stripHtml } from "./ai";
import { isSafePublicUrl } from "./ingest";

export interface ExtractedArticleText {
  text: string;
  source: "jsonld" | "article" | "meta";
}

function findArticleBodyInJsonLd(node: unknown): string | null {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findArticleBodyInJsonLd(item);
      if (found) return found;
    }
    return null;
  }
  const obj = node as Record<string, unknown>;
  if (typeof obj.articleBody === "string" && obj.articleBody.trim().length > 120) {
    return obj.articleBody.trim();
  }
  if (obj["@graph"]) {
    return findArticleBodyInJsonLd(obj["@graph"]);
  }
  return null;
}

function extractParagraphs(html: string): string {
  const withoutNoise = html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[^>]*>[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<nav[^>]*>[\s\S]*?<\/nav>/gi, " ")
    .replace(/<header[^>]*>[\s\S]*?<\/header>/gi, " ")
    .replace(/<footer[^>]*>[\s\S]*?<\/footer>/gi, " ")
    .replace(/<aside[^>]*>[\s\S]*?<\/aside>/gi, " ")
    .replace(/<form[^>]*>[\s\S]*?<\/form>/gi, " ");

  const articleMatch = withoutNoise.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
  const mainMatch = !articleMatch ? withoutNoise.match(/<main[^>]*>([\s\S]*?)<\/main>/i) : null;
  const scope = articleMatch?.[1] ?? mainMatch?.[1] ?? withoutNoise;

  const paragraphs: string[] = [];
  const pRegex = /<p[^>]*>([\s\S]*?)<\/p>/gi;
  let match: RegExpExecArray | null;
  while ((match = pRegex.exec(scope)) !== null) {
    const clean = stripHtml(match[1]);
    if (
      clean.length >= 45 &&
      !/^(sign up|subscribe|copyright|all rights reserved|advertisement|read more|follow us|cookies?)/i.test(
        clean
      )
    ) {
      paragraphs.push(clean);
    }
    if (paragraphs.join(" ").length >= 3400) break;
  }
  return paragraphs.join(" ").slice(0, 3500).trim();
}

function extractMetaDescription(html: string): string | null {
  const patterns = [
    /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["']/i,
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i,
  ];
  for (const rx of patterns) {
    const m = html.match(rx);
    if (m?.[1]) {
      const clean = stripHtml(m[1]);
      if (clean.length >= 60) return clean;
    }
  }
  return null;
}

/**
 * Safely fetches public HTML for a single article on user demand and extracts
 * clean readable text (JSON-LD articleBody -> <article>/<p> -> og:description).
 * Respects blocks/paywalls/CAPTCHAs by returning null on non-200 or challenge pages.
 */
export async function extractArticleText(rawUrl: string): Promise<ExtractedArticleText | null> {
  if (!isSafePublicUrl(rawUrl)) return null;

  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    // Skip Google News redirect wrapper pages (they don't contain direct article HTML)
    if (host.includes("news.google.com")) return null;

    const res = await fetch(rawUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });

    if (!res.ok) return null;
    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
      return null;
    }

    const html = (await res.text()).slice(0, 600_000);
    if (!html || /cf-browser-verification|captcha|just a moment\.\.\./i.test(html.slice(0, 5000))) {
      return null;
    }

    // 1. Prefer structured JSON-LD articleBody
    const ldRegex = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
    let ldMatch: RegExpExecArray | null;
    while ((ldMatch = ldRegex.exec(html)) !== null) {
      try {
        const parsed = JSON.parse(ldMatch[1].trim());
        const body = findArticleBodyInJsonLd(parsed);
        if (body) {
          const clean = stripHtml(body).slice(0, 3500);
          if (clean.length >= 140) {
            return { text: clean, source: "jsonld" };
          }
        }
      } catch {
        // Ignore malformed JSON-LD blocks
      }
    }

    // 2. Clean <article>/<main>/<p> extraction
    const bodyText = extractParagraphs(html);
    if (bodyText.length >= 180) {
      return { text: bodyText, source: "article" };
    }

    // 3. OpenGraph / meta description fallback
    const meta = extractMetaDescription(html);
    if (meta) {
      return { text: meta, source: "meta" };
    }

    return null;
  } catch {
    return null;
  }
}
