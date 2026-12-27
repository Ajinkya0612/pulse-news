"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { getLanguageByCode, type LanguageOption } from "@/lib/languages";

interface LanguageContextValue {
  lang: string;
  langInfo: LanguageOption;
  setLang: (code: string) => void;
  translateTexts: (texts: string[], targetCode?: string) => Promise<string[]>;
  getCached: (text: string, targetCode?: string) => string | undefined;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: "en",
  langInfo: getLanguageByCode("en"),
  setLang: () => {},
  translateTexts: async (texts) => texts,
  getCached: () => undefined,
});

export function useLanguage() {
  return useContext(LanguageContext);
}

const SEP = "\n~~~\n";

async function browserTranslateJoined(joined: string, targetLang: string): Promise<string | null> {
  // 1. Try MyMemory directly from the user's browser (CORS: *, ignores Render cloud IP limits)
  try {
    const mmLang = targetLang === "zh-CN" ? "zh" : targetLang;
    const res = await fetch(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(joined)}&langpair=en|${encodeURIComponent(
        mmLang
      )}`
    );
    if (res.ok) {
      const data = (await res.json()) as { responseData?: { translatedText?: string } };
      const out = data?.responseData?.translatedText?.trim();
      if (out && !/MYMEMORY WARNING/i.test(out)) return out;
    }
  } catch {
    // Fall through to Google Translate GTX
  }

  // 2. Fallback: Google Translate GTX directly from the user's browser
  try {
    const res = await fetch(
      `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(
        targetLang
      )}&dt=t&q=${encodeURIComponent(joined)}`
    );
    if (res.ok) {
      const data = (await res.json()) as Array<Array<[string]>>;
      const out = (data?.[0] ?? [])
        .map((chunk) => (Array.isArray(chunk) ? String(chunk[0] ?? "") : ""))
        .join("")
        .trim();
      if (out) return out;
    }
  } catch {
    // ignore
  }

  return null;
}

async function browserTranslateBatched(texts: string[], targetLang: string): Promise<string[]> {
  const results = [...texts];
  const groups: Array<{ indices: number[]; items: string[] }> = [];
  let cur = { indices: [] as number[], items: [] as string[], len: 0 };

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

  for (let i = 0; i < groups.length; i += 2) {
    const slice = groups.slice(i, i + 2);
    await Promise.all(
      slice.map(async (g) => {
        const raw = await browserTranslateJoined(g.items.join(SEP), targetLang);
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

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState("en");
  const cacheRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    try {
      const saved = localStorage.getItem("pulse-lang");
      if (saved) setLangState(saved);
    } catch {
      // ignore
    }
  }, []);

  const setLang = useCallback((code: string) => {
    setLangState(code);
    try {
      localStorage.setItem("pulse-lang", code);
    } catch {
      // ignore
    }
  }, []);

  const getCached = useCallback(
    (text: string, targetCode?: string) => {
      const target = targetCode ?? lang;
      if (target === "en" || !text.trim()) return undefined;
      return cacheRef.current.get(`${target}::${text}`);
    },
    [lang]
  );

  const translateTexts = useCallback(
    async (texts: string[], targetCode?: string): Promise<string[]> => {
      const target = targetCode ?? lang;
      if (target === "en" || texts.length === 0) return texts;

      const output = new Array<string>(texts.length);
      const missIndices: number[] = [];
      const missTexts: string[] = [];

      texts.forEach((t, i) => {
        if (!t.trim()) {
          output[i] = t;
          return;
        }
        const hit = cacheRef.current.get(`${target}::${t}`);
        if (hit !== undefined && hit !== t) {
          output[i] = hit;
        } else {
          missIndices.push(i);
          missTexts.push(t);
        }
      });

      if (missTexts.length === 0) return output;

      // 1. Try server /api/translate (uses Gemini/OpenAI if configured, or batched free APIs)
      let translated: string[] = [...missTexts];
      let needsBrowserFallback = false;
      try {
        const res = await fetch("/api/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ texts: missTexts.slice(0, 60), targetLang: target }),
        });
        if (res.ok) {
          const data = (await res.json()) as { translations?: string[]; engine?: string };
          if (Array.isArray(data.translations)) {
            data.translations.forEach((val, k) => {
              if (val) translated[k] = val;
            });
          }
          if (data.engine === "unavailable") {
            needsBrowserFallback = true;
          }
        } else {
          needsBrowserFallback = true;
        }
      } catch {
        needsBrowserFallback = true;
      }

      // Check how many items actually stayed untranslated (e.g., Render cloud IP rate-limited)
      const unchangedIndices: number[] = [];
      const unchangedTexts: string[] = [];
      translated.forEach((val, k) => {
        if (val.trim() === missTexts[k].trim()) {
          unchangedIndices.push(k);
          unchangedTexts.push(missTexts[k]);
        }
      });

      // 2. Browser-side direct CORS fallback via MyMemory / Google GTX (uses user's clean IP!)
      if (needsBrowserFallback || unchangedTexts.length > missTexts.length / 2) {
        const clientDone = await browserTranslateBatched(unchangedTexts, target);
        unchangedIndices.forEach((k, idx) => {
          if (clientDone[idx] && clientDone[idx] !== unchangedTexts[idx]) {
            translated[k] = clientDone[idx];
          }
        });
      }

      missIndices.forEach((origIdx, k) => {
        const val = translated[k] ?? missTexts[k];
        output[origIdx] = val;
        // Only cache genuinely translated strings (never cache failed English fallbacks!)
        if (val && val.trim() !== missTexts[k].trim()) {
          cacheRef.current.set(`${target}::${missTexts[k]}`, val);
        }
      });

      return output;
    },
    [lang]
  );

  const langInfo = getLanguageByCode(lang);

  return (
    <LanguageContext.Provider
      value={{ lang, langInfo, setLang, translateTexts, getCached }}
    >
      {children}
    </LanguageContext.Provider>
  );
}
