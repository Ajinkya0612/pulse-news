import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { deleteSource, updateSource } from "@/lib/db";
import { CATEGORIES } from "@/lib/types";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  enabled: z.boolean().optional(),
  name: z.string().trim().min(2).max(60).optional(),
  category: z.enum(CATEGORIES).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid source update payload" }, { status: 400 });
    }
    const updated = updateSource(id, parsed.data);
    if (!updated) {
      return NextResponse.json({ error: "Source not found" }, { status: 404 });
    }
    return NextResponse.json({ source: updated });
  } catch (err) {
    console.error("PATCH /api/sources/[id] error:", err);
    return NextResponse.json({ error: "Failed to update source" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const deleted = deleteSource(id);
    if (!deleted) {
      return NextResponse.json({ error: "Source not found" }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error("DELETE /api/sources/[id] error:", err);
    return NextResponse.json({ error: "Failed to delete source" }, { status: 500 });
  }
}
