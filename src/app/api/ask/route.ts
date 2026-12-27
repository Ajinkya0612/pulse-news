import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { answerNewsQuestion } from "@/lib/ai";
import { searchRelevantArticles } from "@/lib/db";
import type { AskCitation } from "@/lib/types";

export const dynamic = "force-dynamic";

const askSchema = z.object({
  question: z.string().trim().min(2).max(300),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = askSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Please enter a question (2-300 characters)." }, { status: 400 });
    }

    const matches = searchRelevantArticles(parsed.data.question, 8);
    const { answer, mode } = await answerNewsQuestion(parsed.data.question, matches);

    const citations: AskCitation[] = matches.map((a, idx) => ({
      index: idx + 1,
      id: a.id,
      title: a.title,
      sourceName: a.sourceName,
      category: a.category,
      url: a.url,
      publishedAt: a.publishedAt,
    }));

    return NextResponse.json({ answer, mode, citations });
  } catch (err) {
    console.error("POST /api/ask error:", err);
    return NextResponse.json({ error: "Could not answer your question right now." }, { status: 500 });
  }
}
