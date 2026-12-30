import { NextRequest, NextResponse } from "next/server";
import { extractLocalSummary, summarizeWithLLM } from "@/lib/ai";
import { getArticleById, updateArticleSummary } from "@/lib/db";
import { extractArticleText } from "@/lib/scraper";

export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const article = getArticleById(id);
    if (!article) {
      return NextResponse.json({ error: "Article not found" }, { status: 404 });
    }

    // On-demand lightweight article extraction when RSS only provided a short snippet.
    // Respects paywalls, 403s, and CAPTCHAs by cleanly falling back to the RSS excerpt.
    let content = article.rawExcerpt || article.summary || article.title;
    let extractedSource: "jsonld" | "article" | "meta" | null = null;
    let updatedExcerpt: string | undefined;

    if ((article.rawExcerpt || "").trim().length < 500) {
      const extracted = await extractArticleText(article.url);
      if (extracted && extracted.text.length > (article.rawExcerpt || "").length + 40) {
        content = extracted.text;
        updatedExcerpt = extracted.text;
        extractedSource = extracted.source;
      }
    }

    const llmResult = await summarizeWithLLM(article.title, content);

    if (llmResult) {
      const updated = updateArticleSummary(
        article.id,
        llmResult.summary,
        llmResult.keyPoints,
        llmResult.mode,
        updatedExcerpt
      );
      return NextResponse.json({
        article: updated,
        usedLlm: true,
        mode: llmResult.mode,
        scraped: Boolean(extractedSource),
        extractedSource,
      });
    }

    const local = extractLocalSummary(article.title, content);
    const updated = updateArticleSummary(
      article.id,
      local.summary,
      local.keyPoints,
      "extractive",
      updatedExcerpt
    );
    return NextResponse.json({
      article: updated,
      usedLlm: false,
      mode: "extractive",
      scraped: Boolean(extractedSource),
      extractedSource,
    });
  } catch (err) {
    console.error("POST /api/articles/[id]/summarize error:", err);
    return NextResponse.json({ error: "Failed to summarize article" }, { status: 500 });
  }
}
