import type { ArticleRecord, Category, ReadingAngle, SummaryMode } from "./types";

const HTML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
  "&mdash;": "—",
  "&ndash;": "–",
  "&hellip;": "…",
  "&lsquo;": "'",
  "&rsquo;": "'",
  "&ldquo;": '"',
  "&rdquo;": '"',
};

export function stripHtml(input: string | undefined | null): string {
  if (!input) return "";
  let text = input
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 && n < 0x10ffff ? String.fromCodePoint(n) : " ";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const n = parseInt(hex, 16);
      return Number.isFinite(n) && n > 0 && n < 0x10ffff ? String.fromCodePoint(n) : " ";
    });

  for (const [entity, value] of Object.entries(HTML_ENTITIES)) {
    text = text.replaceAll(entity, value);
  }

  return text
    .replace(/arXiv:\S+\s+Announce Type:\s*\w+\s+Abstract:\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

const STOPWORDS = new Set([
  "the", "and", "for", "that", "this", "with", "from", "your", "have", "are",
  "was", "were", "will", "been", "being", "their", "about", "into", "more",
  "than", "also", "some", "such", "when", "what", "which", "while", "where",
  "they", "them", "then", "there", "these", "those", "could", "would", "should",
  "can", "may", "might", "over", "under", "after", "before", "between", "through",
  "just", "like", "make", "made", "only", "very", "most", "both", "each", "other",
  "our", "out", "new", "one", "two", "first", "its", "not", "but", "all", "has",
  "had", "how", "who", "you", "via", "using", "used", "based", "however", "said",
]);

const SIGNAL_WORDS = new Set([
  // World & Politics
  "election", "elections", "minister", "president", "parliament", "senate",
  "congress", "government", "summit", "treaty", "sanctions", "court", "bill",
  "policy", "regulation", "ceasefire", "diplomatic", "protest", "india", "china",
  "ukraine", "russia", "israel", "gaza", "iran", "trump", "modi", "eu", "un",
  // Business
  "market", "markets", "shares", "stocks", "inflation", "gdp", "economy", "rate",
  "bank", "billion", "million", "funding", "raised", "merger", "acquisition",
  "earnings", "profit", "tariff", "tariffs", "oil", "gold", "rupee", "dollar",
  // Sports
  "cricket", "match", "test", "odi", "t20", "ipl", "wicket", "century", "win",
  "victory", "beat", "goal", "goals", "premier", "league", "champions", "cup",
  "tournament", "final", "coach", "player", "injury", "tennis", "formula", "nba",
  // Tech & AI
  "model", "models", "llm", "llms", "agent", "agents", "reasoning", "benchmark",
  "open-source", "release", "released", "launches", "launched", "chip", "chips",
  "gpu", "nvidia", "openai", "anthropic", "google", "apple", "microsoft", "meta",
  // Science, Health, Entertainment
  "study", "research", "nasa", "isro", "space", "mars", "climate", "vaccine",
  "cancer", "health", "hospital", "disease", "film", "movie", "box", "office",
  "netflix", "series", "actor", "director", "album", "award", "oscar", "breakthrough",
]);

function splitSentences(text: string): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  const raw = cleaned.match(/[^.!?]+(?:[.!?]+|$)/g) ?? [cleaned];
  return raw
    .map((s) => s.trim())
    .filter((s) => s.length >= 30 && s.length <= 420 && !/^read more/i.test(s) && !/^continue reading/i.test(s));
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9-\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
}

export function extractLocalSummary(
  title: string,
  content: string
): { summary: string; keyPoints: string[]; readingTimeMin: number } {
  const cleanContent = stripHtml(content);
  const wordCount = cleanContent ? cleanContent.split(/\s+/).length : title.split(/\s+/).length;
  const readingTimeMin = Math.max(1, Math.min(25, Math.ceil(wordCount / 220)));

  if (!cleanContent || cleanContent.length < 60) {
    const fallback = title.endsWith(".") ? title : `${title}.`;
    return {
      summary: `${fallback} Open the original report for full coverage and updates.`,
      keyPoints: [],
      readingTimeMin,
    };
  }

  const sentences = splitSentences(cleanContent);
  if (sentences.length === 0) {
    const trimmed = cleanContent.slice(0, 280).trim();
    return {
      summary: trimmed.length < cleanContent.length ? `${trimmed}…` : trimmed,
      keyPoints: [],
      readingTimeMin,
    };
  }

  const titleTokens = new Set(tokenize(title));
  const freq = new Map<string, number>();
  for (const token of tokenize(cleanContent)) {
    freq.set(token, (freq.get(token) ?? 0) + 1);
  }

  const scored = sentences.map((sentence, idx) => {
    const tokens = tokenize(sentence);
    let score = 0;
    for (const token of tokens) {
      score += Math.min(freq.get(token) ?? 0, 5) * 0.4;
      if (titleTokens.has(token)) score += 1.4;
      if (SIGNAL_WORDS.has(token)) score += 1.1;
    }
    if (/\d+(?:\.\d+)?%|\$\d|₹\d|£\d|\d+[bmk]\b|\b\d{4}\b/i.test(sentence)) {
      score += 1.5;
    }
    if (idx === 0) score += 2.2;
    else if (idx === 1) score += 1.2;
    const norm = Math.sqrt(Math.max(tokens.length, 4));
    return { sentence, idx, score: score / norm };
  });

  const top = [...scored]
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .sort((a, b) => a.idx - b.idx);

  let summary = "";
  for (const item of top.slice(0, 2)) {
    const candidate = summary ? `${summary} ${item.sentence}` : item.sentence;
    if (candidate.length <= 360 || !summary) {
      summary = candidate;
    }
  }
  if (summary.length > 380) {
    summary = `${summary.slice(0, 377).replace(/\s+\S*$/, "")}…`;
  }

  const keyPoints =
    sentences.length >= 3
      ? top
          .map((item) => {
            const s = item.sentence.trim();
            return s.length > 165 ? `${s.slice(0, 162).replace(/\s+\S*$/, "")}…` : s;
          })
          .filter((s, i, arr) => arr.indexOf(s) === i && !summary.includes(s.slice(0, 60)))
      : [];

  return { summary, keyPoints, readingTimeMin };
}

const TOPIC_RULES: Array<{ topic: string; pattern: RegExp }> = [
  // Sports
  { topic: "Cricket", pattern: /\b(cricket|ipl|bcci|wicket|innings|test match|odi|t20|kohli|rohit|bumrah|ashes|espncricinfo)\b/i },
  { topic: "Football", pattern: /\b(football|soccer|premier league|champions league|fifa|uefa|arsenal|liverpool|manchester|chelsea|barcelona|real madrid|goal|striker)\b/i },
  { topic: "Tennis", pattern: /\b(tennis|wimbledon|us open|australian open|french open|atp|wta|djokovic|alcaraz|sinner)\b/i },
  { topic: "F1", pattern: /\b(formula 1|formula one|\bf1\b|grand prix|verstappen|hamilton|ferrari|mclaren)\b/i },
  { topic: "NBA", pattern: /\b(\bnba\b|basketball|lakers|celtics|warriors|lebron|nfl|super bowl|baseball|mlb)\b/i },

  // India & Global Politics
  { topic: "India", pattern: /\b(india|indian|delhi|mumbai|bengaluru|modi|bjp|congress party|lok sabha|rajya sabha|isro|rbi|rupee)\b/i },
  { topic: "Elections", pattern: /\b(election|elections|voters|ballot|campaign|poll|polls|referendum|coalition|manifesto)\b/i },
  { topic: "US Politics", pattern: /\b(white house|trump|biden|senate|congress|democrats?|republicans?|capitol hill|pentagon|supreme court)\b/i },
  { topic: "UK Politics", pattern: /\b(uk government|westminster|labour|tories|conservative|starmer|downing street|commons|brexit)\b/i },
  { topic: "Geopolitics", pattern: /\b(ukraine|russia|putin|nato|israel|gaza|iran|middle east|taiwan|china|beijing|sanctions|ceasefire|diplomacy|tariff|tariffs)\b/i },
  { topic: "Climate", pattern: /\b(climate|emissions|wildfire|flood|drought|heatwave|carbon|renewable|solar|cop\d+|hurricane|earthquake)\b/i },

  // Business & Markets
  { topic: "Markets", pattern: /\b(stock|stocks|shares|wall street|nasdaq|s&p|sensex|nifty|ftse|dow jones|investor|investors|rally)\b/i },
  { topic: "Economy", pattern: /\b(inflation|interest rate|gdp|recession|central bank|fed\b|federal reserve|economy|economic|budget|jobs report|unemployment)\b/i },
  { topic: "Crypto", pattern: /\b(bitcoin|ethereum|crypto|cryptocurrency|blockchain|stablecoin)\b/i },
  { topic: "Funding", pattern: /\b(raises?|raised|funding|series [a-e]|valuation|acquires?|acquisition|ipo|merger|deal)\b/i },

  // Entertainment
  { topic: "Cinema", pattern: /\b(film|movie|cinema|box office|oscar|oscars|director|actor|actress|hollywood|bollywood|trailer|netflix|disney|hbo)\b/i },
  { topic: "Music", pattern: /\b(album|concert|tour|grammy|singer|musician|spotify|billboard)\b/i },
  { topic: "Gaming", pattern: /\b(video game|playstation|xbox|nintendo|steam|esports|gta)\b/i },

  // Science & Health
  { topic: "Space", pattern: /\b(nasa|isro|spacex|rocket|orbit|mars|moon|astronaut|telescope|asteroid|satellite|galaxy)\b/i },
  { topic: "Health", pattern: /\b(health|vaccine|cancer|disease|virus|hospital|nhs|who\b|mental health|drug|fda|clinical trial|surgery|study finds)\b/i },

  // AI & Tech
  { topic: "LLMs", pattern: /\b(llm|llms|large language model|language models?|gpt-?\d|claude|gemini|llama|mistral|qwen|deepseek)\b/i },
  { topic: "Agents", pattern: /\b(ai agents?|agentic|autonomous agent|tool use|mcp|multi-agent)\b/i },
  { topic: "OpenAI", pattern: /\b(openai|chatgpt|gpt-?\d|sora|codex|sam altman)\b/i },
  { topic: "Anthropic", pattern: /\b(anthropic|claude|sonnet|opus|haiku|dario amodei)\b/i },
  { topic: "Google", pattern: /\b(google ai|deepmind|gemini|gemma|vertex ai|android|youtube)\b/i },
  { topic: "Apple", pattern: /\b(apple|iphone|ipad|macbook|ios\b|tim cook)\b/i },
  { topic: "Chips", pattern: /\b(nvidia|amd|intel|tsmc|tpu|gpu|gpus|chip|chips|semiconductor|blackwell)\b/i },
  { topic: "Open Source", pattern: /\b(open[- ]source|open[- ]weights?|hugging face|github|ollama|vllm)\b/i },
  { topic: "Cybersecurity", pattern: /\b(cyberattack|hack|hacker|breach|ransomware|malware|vulnerability|scam|privacy)\b/i },
  { topic: "Robotics", pattern: /\b(robot|robotics|humanoid|self-driving|waymo|tesla|ev\b|electric vehicle)\b/i },
  { topic: "AI", pattern: /\b(artificial intelligence|\bai\b|machine learning|neural network)\b/i },
];

export function extractTopics(title: string, content: string): string[] {
  const combined = `${title} ${stripHtml(content)}`;
  const hits: string[] = [];
  for (const rule of TOPIC_RULES) {
    if (rule.pattern.test(combined)) {
      hits.push(rule.topic);
    }
    if (hits.length >= 4) break;
  }
  if (hits.length === 0) {
    hits.push("Headlines");
  }
  return hits;
}

export function inferReadingAngle(
  title: string,
  excerpt: string,
  publishedAt: string,
  sourceType: "rss" | "hn" | "arxiv"
): ReadingAngle {
  if (sourceType === "arxiv") return "Research";
  const text = `${title} ${excerpt.slice(0, 260)}`;
  if (/\b(opinion|editorial|commentary|column:|why we|i tried|my take|perspective|viewpoint|op-ed)\b/i.test(text)) {
    return "Opinion";
  }
  if (/\b(analysis|explainer|explained|deep dive|what to know|inside|how .+ works|breakdown|fact check)\b/i.test(text)) {
    return "Analysis";
  }
  if (/\b(announces?|introducing|launches?|unveils?|press release|rolls? out|releases? new)\b/i.test(title)) {
    return "Announcement";
  }
  const ageHours = (Date.now() - new Date(publishedAt).getTime()) / 36e5;
  if (
    (ageHours <= 3 && ageHours >= -1) ||
    /\b(breaking|just in|live updates?|developing|urgent)\b/i.test(title)
  ) {
    return "Breaking";
  }
  return "Report";
}

export function inferCategory(
  title: string,
  content: string,
  topics: string[],
  defaultCategory: Category,
  sourceId?: string
): Category {
  // Keep dedicated newsroom feeds (BBC Sport, TOI India, Politico, Variety, etc.)
  // anchored to their curated section so articles never get misrouted.
  const generalSources = new Set(["bbc-top", "toi-top", "hn-ai"]);
  if (sourceId && !generalSources.has(sourceId)) {
    return defaultCategory;
  }

  const text = `${title} ${stripHtml(content).slice(0, 500)}`;
  // Check crime/police/legal first on general feeds so a murder story mentioning
  // "health" or "hospital" isn't mistakenly filed under Health.
  if (/\b(murder|shot dead|arrested|police|rape|robbery|assailant|crime|fir|jailed|crash|killed)\b/i.test(title)) {
    return defaultCategory;
  }
  if (topics.some((t) => ["Cricket", "Football", "Tennis", "F1", "NBA"].includes(t)) || /\b(match|goal|wicket|tournament|coach|league)\b/i.test(title)) {
    return "Sports";
  }
  if (topics.some((t) => ["Cinema", "Music", "Gaming"].includes(t))) {
    return "Entertainment";
  }
  if (topics.includes("Space")) {
    return "Science";
  }
  if (topics.some((t) => ["Markets", "Economy", "Crypto", "Funding"].includes(t))) {
    return "Business";
  }
  if (topics.some((t) => ["Elections", "US Politics", "UK Politics"].includes(t))) {
    return "Politics";
  }
  if (topics.some((t) => ["LLMs", "Agents", "OpenAI", "Anthropic"].includes(t))) {
    return "AI";
  }
  if (/\b(vaccine|cancer|disease|virus|nhs|who\b|fda|clinical trial|surgery|mental health|hospital|medicine|medical|doctor|epidemic)\b/i.test(title)) {
    return "Health";
  }
  if (topics.includes("India") && defaultCategory === "India") {
    return "India";
  }
  return defaultCategory;
}

export function computeTrendingScore(params: {
  publishedAt: string;
  hnPoints: number;
  hnComments: number;
  topicFrequency: number;
  hasImage: boolean;
  sourceType: "rss" | "hn" | "arxiv";
}): number {
  const ageHours = Math.max(0.25, (Date.now() - new Date(params.publishedAt).getTime()) / 36e5);
  const recency = 100 / Math.pow(ageHours / 6 + 1, 0.85);
  // Keep HN engagement balanced with breaking newsroom RSS feeds
  const engagement =
    params.hnPoints > 0 || params.hnComments > 0
      ? Math.min(28, Math.log10(params.hnPoints + params.hnComments * 1.4 + 1) * 14)
      : 0;
  const topicHeat = Math.min(params.topicFrequency * 1.8, 18);
  const editorial =
    (params.hasImage ? 10 : 0) +
    (params.sourceType === "rss" ? 12 : params.sourceType === "hn" ? 4 : 3);
  return Math.round((recency + engagement + topicHeat + editorial) * 10) / 10;
}

export function getOpenAiConfig(): { url: string; apiKey: string; model: string; isCustom: boolean } | null {
  const baseUrl = process.env.OPENAI_BASE_URL?.trim();
  const apiKey = process.env.OPENAI_API_KEY?.trim() || (baseUrl ? "ollama" : "");
  if (!apiKey) return null;

  const cleanBase = (baseUrl || "https://api.openai.com/v1").replace(/\/+$/, "");
  const url = cleanBase.endsWith("/chat/completions")
    ? cleanBase
    : `${cleanBase}/chat/completions`;
  const isCustom = Boolean(baseUrl && !baseUrl.includes("api.openai.com"));
  const model =
    process.env.OPENAI_MODEL?.trim() || (isCustom ? "llama-3.3-70b-versatile" : "gpt-4o-mini");

  return { url, apiKey, model, isCustom };
}

export function getActiveAiMode(): { mode: SummaryMode; label: string } {
  if (process.env.GEMINI_API_KEY?.trim()) {
    return { mode: "gemini", label: "Gemini AI" };
  }
  const openAi = getOpenAiConfig();
  if (openAi) {
    return {
      mode: "openai",
      label: openAi.isCustom ? `Open LLM (${openAi.model.split("/").pop()})` : "OpenAI",
    };
  }
  return { mode: "extractive", label: "Smart Local" };
}

export async function summarizeWithLLM(
  title: string,
  content: string
): Promise<{ summary: string; keyPoints: string[]; mode: SummaryMode } | null> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openAi = getOpenAiConfig();
  const cleanText = stripHtml(content).slice(0, 3500);

  if (!geminiKey && !openAi) return null;

  const prompt = `Summarize this news story concisely for a busy reader.
Return strictly valid JSON with keys:
- "summary": 2 crisp sentences (max 55 words)
- "keyPoints": array of 2-3 short bullet takeaways (max 18 words each)

Title: ${title}
Content: ${cleanText || title}`;

  try {
    let rawJson = "";
    let mode: SummaryMode = "extractive";

    if (geminiKey) {
      const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
          }),
          signal: AbortSignal.timeout(12000),
        }
      );
      if (!res.ok) return null;
      const data = await res.json();
      rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      mode = "gemini";
    } else if (openAi) {
      rawJson = (await callOpenAiCompatible(openAi, prompt, true, 0.2, 12000)) ?? "";
      mode = "openai";
    }

    if (!rawJson) return null;
    const cleanedJson = rawJson.replace(/^```(?:json)?\s*|\s*```$/gi, "").trim();
    const parsed = JSON.parse(cleanedJson) as { summary?: string; keyPoints?: string[] };
    if (!parsed.summary || typeof parsed.summary !== "string") return null;

    return {
      summary: parsed.summary.trim(),
      keyPoints: Array.isArray(parsed.keyPoints)
        ? parsed.keyPoints.filter((p): p is string => typeof p === "string" && p.trim().length > 0).slice(0, 3)
        : [],
      mode,
    };
  } catch {
    return null;
  }
}

export async function generateDigestOverview(
  date: string,
  articles: ArticleRecord[],
  topTopics: Array<{ topic: string; count: number }>
): Promise<{ headline: string; overview: string; mode: SummaryMode }> {
  const { mode } = getActiveAiMode();
  const top = articles.slice(0, 15);
  const meaningfulTopics = topTopics.filter((t) => t.topic !== "Headlines" && t.topic !== "AI");
  const topicList = meaningfulTopics
    .slice(0, 5)
    .map((t) => `${t.topic} (${t.count})`)
    .join(", ");

  if (mode !== "extractive" && top.length > 0) {
    const bulletFeed = top
      .map((a, i) => `${i + 1}. [${a.category}] ${a.title} (${a.sourceName}) — ${a.summary}`)
      .join("\n");
    const prompt = `Write an executive daily global news briefing for ${date}.
Return strictly valid JSON with:
- "headline": punchy 6-11 word newspaper headline capturing the day's biggest news across politics, world, sports, business, and tech
- "overview": crisp 3-sentence paragraph synthesizing the major headlines and themes

Stories:
${bulletFeed}`;

    try {
      const llm = await callSimpleJsonLLM(prompt);
      if (llm?.headline && llm?.overview) {
        return {
          headline: llm.headline,
          overview: llm.overview,
          mode,
        };
      }
    } catch {
      // Fallback below
    }
  }

  const leadTopic = meaningfulTopics[0]?.topic;
  const secondTopic = meaningfulTopics[1]?.topic;
  const leadHeadline =
    leadTopic && secondTopic
      ? `${leadTopic} and ${secondTopic} dominate today's headlines`
      : leadTopic
        ? `${leadTopic} leads today's top stories worldwide`
        : `Today's top headlines across World, Sports, Politics & Tech`;

  const categories = Array.from(new Set(articles.map((a) => a.category))).slice(0, 5);
  const leadStory = top[0];
  const overviewParts = [
    `Across ${articles.length} curated stories for ${date}, coverage is led by ${topicList || "breaking global headlines"}.`,
    leadStory
      ? `Top trending story: "${leadStory.title}" (${leadStory.sourceName}).`
      : "",
    categories.length > 1
      ? `Active sections include ${categories.join(", ")}.`
      : "",
  ].filter(Boolean);

  return {
    headline: leadHeadline,
    overview: overviewParts.join(" "),
    mode: "extractive",
  };
}

export async function answerNewsQuestion(
  question: string,
  articles: ArticleRecord[]
): Promise<{ answer: string; mode: SummaryMode }> {
  const { mode } = getActiveAiMode();
  const top = articles.slice(0, 8);

  if (top.length === 0) {
    return {
      answer:
        "I couldn't find any recent stories matching that question in your local newsroom database. Try refreshing your feeds or phrasing the question with a broader topic (like India, cricket, markets, AI, or politics).",
      mode: "extractive",
    };
  }

  if (mode !== "extractive") {
    const context = top
      .map(
        (a, i) =>
          `[${i + 1}] (${a.sourceName} · ${a.category} · ${a.publishedAt.slice(0, 10)}) ${a.title}\n${a.summary}`
      )
      .join("\n\n");
    const prompt = `You are a sharp newsroom assistant. Answer the user's question concisely using ONLY the numbered stories below. Cite sources inline as [1], [2], etc. Keep it under 140 words.

Question: ${question}

Sources:
${context}`;

    try {
      const text = await callSimpleTextLLM(prompt);
      if (text) {
        return { answer: text.trim(), mode };
      }
    } catch {
      // Fallback below
    }
  }

  const bullets = top.slice(0, 5).map((a, i) => {
    const shortSummary = a.summary.length > 150 ? `${a.summary.slice(0, 147).replace(/\s+\S*$/, "")}…` : a.summary;
    return `• [${i + 1}] ${a.title} (${a.sourceName}): ${shortSummary}`;
  });
  return {
    answer: `Based on ${top.length} matching stories in your live newsroom:\n\n${bullets.join("\n")}\n\nTip: Add GEMINI_API_KEY or OPENAI_API_KEY in .env.local for synthesized AI prose answers.`,
    mode: "extractive",
  };
}

async function callOpenAiCompatible(
  config: NonNullable<ReturnType<typeof getOpenAiConfig>>,
  prompt: string,
  wantJson: boolean,
  temperature: number,
  timeoutMs: number
): Promise<string | null> {
  const send = async (withJsonFormat: boolean) => {
    const payload: Record<string, unknown> = {
      model: config.model,
      messages: [{ role: "user", content: prompt }],
      temperature,
    };
    if (withJsonFormat) {
      payload.response_format = { type: "json_object" };
    }
    return fetch(config.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
  };

  let res = await send(wantJson);
  // Some open-weights endpoints (older Ollama/vLLM builds) reject response_format
  if (!res.ok && wantJson && res.status === 400) {
    res = await send(false);
  }
  if (!res.ok) return null;
  const data = await res.json();
  return data?.choices?.[0]?.message?.content ?? null;
}

async function callSimpleTextLLM(prompt: string): Promise<string | null> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openAi = getOpenAiConfig();
  if (geminiKey) {
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.25 },
        }),
        signal: AbortSignal.timeout(15000),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return data?.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
  }
  if (openAi) {
    return callOpenAiCompatible(openAi, prompt, false, 0.25, 15000);
  }
  return null;
}

async function callSimpleJsonLLM(prompt: string): Promise<{ headline?: string; overview?: string } | null> {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openAi = getOpenAiConfig();
  if (geminiKey) {
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.3 },
        }),
        signal: AbortSignal.timeout(15000),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    return raw ? (JSON.parse(raw) as { headline?: string; overview?: string }) : null;
  }
  if (openAi) {
    const raw = await callOpenAiCompatible(openAi, prompt, true, 0.3, 15000);
    if (!raw) return null;
    const cleaned = raw.replace(/^```(?:json)?\s*|\s*```$/gi, "").trim();
    return cleaned ? (JSON.parse(cleaned) as { headline?: string; overview?: string }) : null;
  }
  return null;
}
