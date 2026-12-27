import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ingestSources } from "@/lib/ingest";

export const dynamic = "force-dynamic";

const bodySchema = z
  .object({
    sourceId: z.string().min(1).max(100).optional(),
  })
  .optional();

export async function POST(req: NextRequest) {
  try {
    let sourceId: string | undefined;
    try {
      const text = await req.text();
      if (text) {
        const parsed = bodySchema.safeParse(JSON.parse(text));
        if (parsed.success && parsed.data?.sourceId) {
          sourceId = parsed.data.sourceId;
        }
      }
    } catch {
      // Allow empty POST bodies
    }

    const summary = await ingestSources(sourceId);
    return NextResponse.json(summary);
  } catch (err) {
    console.error("POST /api/ingest error:", err);
    return NextResponse.json({ error: "Ingestion failed" }, { status: 500 });
  }
}
