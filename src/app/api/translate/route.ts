import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getLanguageByCode } from "@/lib/languages";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  texts: z.array(z.string().max(2500)).min(1).max(60),
  targetLang: z.string().trim().min(2).max(10),
});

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

async function translateSingleFree(text: string, targetLang: string): Promise<string> {
  const trimmed = text.trim();
  if (!trimmed) return text;

  // Primary: Google Translate public JSON endpoint (no API key needed)
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
      targetLang
    )}&dt=t&q=${encodeURIComponent(trimmed)}`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as Array<Array<[string]>>;
      const joined = (data?.[0] ?? [])
        .map((chunk) => (Array.isArray(chunk) ? String(chunk[0] ?? "") : ""))
        .join("")
        .trim();
      if (joined) return joined;
    }
  } catch {
    // Fall through to MyMemory backup
  }

  // Backup: MyMemory free translation API
  try {
    const mmLang = targetLang === "zh-CN" ? "zh" : targetLang;
    const res = await fetch(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(trimmed.slice(0, 480))}&langpair=en|${encodeURIComponent(mmLang)}`,
      { signal: AbortSignal.timeout(7000), cache: "no-store" }
    );
    if (res.ok) {
      const data = (await res.json()) as { responseData?: { translatedText?: string } };
      const out = data?.responseData?.translatedText?.trim();
      if (out && !/MYMEMORY WARNING/i.test(out)) return out;
    }
  } catch {
    // Return original text on total failure
  }

  return text;
}

async function translateBatchWithLLM(
  texts: string[],
  langLabel: string
): Promise<string[] | null> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (!geminiKey && !openaiKey) return null;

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
    } else if (openaiKey) {
      const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: prompt }],
          response_format: { type: "json_object" },
          temperature: 0.1,
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) return null;
      const data = await res.json();
      rawJson = data?.choices?.[0]?.message?.content ?? "";
    }

    if (!rawJson) return null;
    const parsed = JSON.parse(rawJson) as { translations?: unknown };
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
      const key = cacheKey(lang.code, text);
      const hit = cache.get(key);
      if (hit !== undefined) {
        output[idx] = hit;
      } else {
        missingIndices.push(idx);
        missingTexts.push(text);
      }
    });

    let engine: "cache" | "llm" | "free" = "cache";
    if (missingTexts.length > 0) {
      let translated = await translateBatchWithLLM(missingTexts, `${lang.label} (${lang.nativeName})`);
      if (translated) {
        engine = "llm";
      } else {
        engine = "free";
        translated = new Array<string>(missingTexts.length);
        const concurrency = 6;
        for (let i = 0; i < missingTexts.length; i += concurrency) {
          const slice = missingTexts.slice(i, i + concurrency);
          const done = await Promise.all(
            slice.map((t) => translateSingleFree(t, lang.code))
          );
          done.forEach((val, j) => {
            translated![i + j] = val;
          });
        }
      }

      // Keep cache bounded (~4000 entries)
      if (cache.size > 4000) {
        cache.clear();
      }
      missingIndices.forEach((origIdx, k) => {
        const result = translated![k] ?? texts[origIdx];
        output[origIdx] = result;
        if (result !== texts[origIdx]) {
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
