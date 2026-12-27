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
        if (hit !== undefined) {
          output[i] = hit;
        } else {
          missIndices.push(i);
          missTexts.push(t);
        }
      });

      if (missTexts.length === 0) return output;

      // Chunk to <= 50 items per request
      const chunkSize = 40;
      for (let start = 0; start < missTexts.length; start += chunkSize) {
        const chunk = missTexts.slice(start, start + chunkSize);
        const chunkIdx = missIndices.slice(start, start + chunkSize);
        try {
          const res = await fetch("/api/translate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ texts: chunk, targetLang: target }),
          });
          if (!res.ok) throw new Error();
          const data = (await res.json()) as { translations?: string[] };
          const list = data.translations ?? chunk;
          chunkIdx.forEach((origIdx, k) => {
            const val = list[k] ?? chunk[k];
            output[origIdx] = val;
            cacheRef.current.set(`${target}::${chunk[k]}`, val);
          });
        } catch {
          chunkIdx.forEach((origIdx, k) => {
            output[origIdx] = chunk[k];
          });
        }
      }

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
