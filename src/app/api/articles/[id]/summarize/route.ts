import { NextRequest, NextResponse } from "next/server";
import { extractLocalSummary, summarizeWithLLM } from "@/lib/ai";
import { getArticleById, updateArticleSummary } from "@/lib/db";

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

    const content = article.rawExcerpt || article.summary || article.title;
    const llmResult = await summarizeWithLLM(article.title, content);

    if (llmResult) {
      const updated = updateArticleSummary(
        article.id,
        llmResult.summary,
        llmResult.keyPoints,
        llmResult.mode
      );
      return NextResponse.json({
        article: updated,
        usedLlm: true,
        mode: llmResult.mode,
      });
    }

    const local = extractLocalSummary(article.title, content);
    const updated = updateArticleSummary(
      article.id,
      local.summary,
      local.keyPoints,
      "extractive"
    );
    return NextResponse.json({
      article: updated,
      usedLlm: false,
      mode: "extractive",
    });
  } catch (err) {
    console.error("POST /api/articles/[id]/summarize error:", err);
    return NextResponse.json({ error: "Failed to summarize article" }, { status: 500 });
  }
}
