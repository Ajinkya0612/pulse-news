import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getArticleById, updateArticleFlags } from "@/lib/db";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  isBookmarked: z.boolean().optional(),
  isRead: z.boolean().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const article = getArticleById(id);
  if (!article) {
    return NextResponse.json({ error: "Article not found" }, { status: 404 });
  }
  return NextResponse.json({ article });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
    }
    const updated = updateArticleFlags(id, parsed.data);
    if (!updated) {
      return NextResponse.json({ error: "Article not found" }, { status: 404 });
    }
    return NextResponse.json({ article: updated });
  } catch (err) {
    console.error("PATCH /api/articles/[id] error:", err);
    return NextResponse.json({ error: "Failed to update article" }, { status: 500 });
  }
}
