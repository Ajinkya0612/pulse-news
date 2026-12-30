import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getOpenAiConfig } from "@/lib/ai";
import { getLanguageByCode } from "@/lib/languages";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  texts: z.array(z.string().max(2500)).min(1).max(60),
  targetLang: z.string().trim().min(2).max(10),
});

const SEP = "\n~~~\n";

declare global {
  var __pulseTranslateCache: Map<string, string> | undefined;
}

function getCache(): Map<string, string> {
  if (!globalThis.__pulseTranslateCache) {
    globalThis.__pulseTranslateCache = new Map();
  }
  return globalThis.__pulseTranslateCache;
}

function cacheKey(lang: string, text: string): string {
  const hash = crypto.createHash("sha1").update(text).digest("hex").slice(0, 16);
  return `${lang}:${hash}`;
}

async function translateJoinedGoogle(joined: string, targetLang: string): Promise<string | null> {
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(
      targetLang
    )}&dt=t&q=${encodeURIComponent(joined)}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Array<Array<[string]>>;
    const out = (data?.[0] ?? [])
      .map((chunk) => (Array.isArray(chunk) ? String(chunk[0] ?? "") : ""))
      .join("")
      .trim();
    return out || null;
  } catch {
    return null;
  }
}

async function translateJoinedMyMemory(joined: string, targetLang: string): Promise<string | null> {
  try {
    const mmLang = targetLang === "zh-CN" ? "zh" : targetLang;
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      joined
    )}&langpair=en|${encodeURIComponent(mmLang)}`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { responseData?: { translatedText?: string } };
    const out = data?.responseData?.translatedText?.trim();
    if (!out || /MYMEMORY WARNING/i.test(out)) return null;
    return out;
  } catch {
    return null;
  }
}

/**
 * Groups multiple strings into ~380-char batches separated by `\n~~~\n`
 * so 30 headlines take only ~5 HTTP calls instead of 60 (prevents 429 rate limits).
 */
async function translateFreeBatched(texts: string[], targetLang: string): Promise<string[]> {
  const results = [...texts];
  const groups: Array<{ indices: number[]; items: string[] }> = [];
  let cur: { indices: number[]; items: string[]; len: number } = { indices: [], items: [], len: 0 };

  texts.forEach((text, idx) => {
    const clean = text.replaceAll("~~~", "—").trim();
    if (!clean) return;
    if (cur.items.length > 0 && cur.len + clean.length + SEP.length > 380) {
      groups.push({ indices: cur.indices, items: cur.items });
      cur = { indices: [], items: [], len: 0 };
    }
    cur.indices.push(idx);
    cur.items.push(clean);
    cur.len += clean.length + SEP.length;
  });
  if (cur.items.length > 0) {
    groups.push({ indices: cur.indices, items: cur.items });
  }

  // Run sequentially in small pairs to avoid hammering Google/MyMemory
  for (let i = 0; i < groups.length; i += 2) {
    const slice = groups.slice(i, i + 2);
    await Promise.all(
      slice.map(async (g) => {
        const joined = g.items.join(SEP);
        const raw =
          (await translateJoinedGoogle(joined, targetLang)) ??
          (await translateJoinedMyMemory(joined, targetLang));
        if (!raw) return;
        const parts = raw.split(/\s*~~~\s*/);
        if (parts.length === g.items.length) {
          g.indices.forEach((origIdx, k) => {
            if (parts[k]?.trim()) results[origIdx] = parts[k].trim();
          });
        } else if (g.items.length === 1) {
          results[g.indices[0]] = raw.trim();
        }
      })
    );
  }

  return results;
}

async function translateBatchWithLLM(
  texts: string[],
  langLabel: string
): Promise<string[] | null> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openAi = getOpenAiConfig();
  if (!geminiKey && !openAi) return null;

  const prompt = `Translate each news string in the JSON array below into natural, journalistic ${langLabel}.
Preserve numbers, URLs, proper nouns, and citations like [1].
Return strictly valid JSON: { "translations": ["...", "..."] } with the exact same array length (${texts.length}).

Input:
${JSON.stringify(texts)}`;

  try {
    let rawJson = "";
    if (geminiKey) {
      const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.1 },
          }),
          signal: AbortSignal.timeout(15000),
        }
      );
      if (!res.ok) return null;
      const data = await res.json();
      rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    } else if (openAi) {
      const send = (withFormat: boolean) =>
        fetch(openAi.url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${openAi.apiKey}`,
          },
          body: JSON.stringify({
            model: openAi.model,
            messages: [{ role: "user", content: prompt }],
            ...(withFormat ? { response_format: { type: "json_object" } } : {}),
            temperature: 0.1,
          }),
          signal: AbortSignal.timeout(15000),
        });
      let res = await send(true);
      if (!res.ok && res.status === 400) res = await send(false);
      if (!res.ok) return null;
      const data = await res.json();
      rawJson = data?.choices?.[0]?.message?.content ?? "";
    }

    if (!rawJson) return null;
    const cleaned = rawJson.replace(/^```(?:json)?\s*|\s*```$/gi, "").trim();
    const parsed = JSON.parse(cleaned) as { translations?: unknown };
    if (!Array.isArray(parsed.translations) || parsed.translations.length !== texts.length) {
      return null;
    }
    return parsed.translations.map((item, i) =>
      typeof item === "string" && item.trim() ? item.trim() : texts[i]
    );
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid translation request." }, { status: 400 });
    }

    const { texts, targetLang } = parsed.data;
    if (targetLang === "en") {
      return NextResponse.json({ translations: texts, engine: "none" });
    }

    const lang = getLanguageByCode(targetLang);
    const cache = getCache();
    const output = new Array<string>(texts.length);
    const missingIndices: number[] = [];
    const missingTexts: string[] = [];

    texts.forEach((text, idx) => {
      if (!text.trim()) {
        output[idx] = text;
        return;
      }
      const hit = cache.get(cacheKey(lang.code, text));
      if (hit !== undefined && hit !== text) {
        output[idx] = hit;
      } else {
        missingIndices.push(idx);
        missingTexts.push(text);
      }
    });

    let engine: "cache" | "llm" | "free" | "unavailable" = "cache";
    if (missingTexts.length > 0) {
      let translated = await translateBatchWithLLM(
        missingTexts,
        `${lang.label} (${lang.nativeName})`
      );
      if (translated) {
        engine = "llm";
      } else {
        translated = await translateFreeBatched(missingTexts, lang.code);
        const changedCount = translated.filter((t, i) => t !== missingTexts[i]).length;
        engine = changedCount > 0 ? "free" : "unavailable";
      }

      if (cache.size > 4000) cache.clear();
      missingIndices.forEach((origIdx, k) => {
        const result = translated![k] ?? texts[origIdx];
        output[origIdx] = result;
        if (result && result !== texts[origIdx]) {
          cache.set(cacheKey(lang.code, texts[origIdx]), result);
        }
      });
    }

    return NextResponse.json({
      translations: output,
      targetLang: lang.code,
      engine,
    });
  } catch (err) {
    console.error("POST /api/translate error:", err);
    return NextResponse.json({ error: "Translation failed." }, { status: 500 });
  }
}
