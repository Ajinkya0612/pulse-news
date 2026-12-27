import type { Category, SourceType } from "./types";

export interface SeedSource {
  id: string;
  name: string;
  url: string;
  type: SourceType;
  category: Category;
  color: string;
}

export const DEFAULT_SOURCES: SeedSource[] = [
  // --- World ---
  {
    id: "bbc-world",
    name: "BBC World",
    url: "https://feeds.bbci.co.uk/news/world/rss.xml",
    type: "rss",
    category: "World",
    color: "#B91C1C",
  },
  {
    id: "bbc-top",
    name: "BBC Top Stories",
    url: "https://feeds.bbci.co.uk/news/rss.xml",
    type: "rss",
    category: "World",
    color: "#991B1B",
  },
  {
    id: "al-jazeera",
    name: "Al Jazeera",
    url: "https://www.aljazeera.com/xml/rss/all.xml",
    type: "rss",
    category: "World",
    color: "#D97706",
  },
  {
    id: "npr-news",
    name: "NPR News",
    url: "https://feeds.npr.org/1001/rss.xml",
    type: "rss",
    category: "World",
    color: "#1D4ED8",
  },

  // --- India ---
  {
    id: "toi-top",
    name: "Times of India — Top",
    url: "https://timesofindia.indiatimes.com/rssfeedstopstories.cms",
    type: "rss",
    category: "India",
    color: "#DC2626",
  },
  {
    id: "toi-india",
    name: "Times of India — India",
    url: "https://timesofindia.indiatimes.com/rssfeeds/-2128936835.cms",
    type: "rss",
    category: "India",
    color: "#B91C1C",
  },
  {
    id: "the-hindu",
    name: "The Hindu",
    url: "https://www.thehindu.com/news/national/feeder/default.rss",
    type: "rss",
    category: "India",
    color: "#0F766E",
  },

  // --- Politics ---
  {
    id: "bbc-politics",
    name: "BBC Politics",
    url: "https://feeds.bbci.co.uk/news/politics/rss.xml",
    type: "rss",
    category: "Politics",
    color: "#7C3AED",
  },
  {
    id: "npr-politics",
    name: "NPR Politics",
    url: "https://feeds.npr.org/1014/rss.xml",
    type: "rss",
    category: "Politics",
    color: "#4338CA",
  },
  {
    id: "politico",
    name: "Politico",
    url: "https://rss.politico.com/politics-news.xml",
    type: "rss",
    category: "Politics",
    color: "#9333EA",
  },

  // --- Business ---
  {
    id: "bbc-business",
    name: "BBC Business",
    url: "https://feeds.bbci.co.uk/news/business/rss.xml",
    type: "rss",
    category: "Business",
    color: "#047857",
  },
  {
    id: "toi-business",
    name: "Times of India — Business",
    url: "https://timesofindia.indiatimes.com/rssfeeds/1898055.cms",
    type: "rss",
    category: "Business",
    color: "#059669",
  },
  {
    id: "cnbc-world",
    name: "CNBC World",
    url: "https://www.cnbc.com/id/100727362/device/rss/rss.html",
    type: "rss",
    category: "Business",
    color: "#0369A1",
  },

  // --- Sports ---
  {
    id: "bbc-sport",
    name: "BBC Sport",
    url: "https://feeds.bbci.co.uk/sport/rss.xml",
    type: "rss",
    category: "Sports",
    color: "#CA8A04",
  },
  {
    id: "toi-sports",
    name: "Times of India — Sports",
    url: "https://timesofindia.indiatimes.com/rssfeeds/4719148.cms",
    type: "rss",
    category: "Sports",
    color: "#EA580C",
  },
  {
    id: "espn",
    name: "ESPN",
    url: "https://www.espn.com/espn/rss/news",
    type: "rss",
    category: "Sports",
    color: "#E11D48",
  },
  {
    id: "espncricinfo",
    name: "ESPNcricinfo",
    url: "https://www.espncricinfo.com/rss/content/story/feeds/0.xml",
    type: "rss",
    category: "Sports",
    color: "#0284C7",
  },

  // --- Tech ---
  {
    id: "bbc-tech",
    name: "BBC Tech",
    url: "https://feeds.bbci.co.uk/news/technology/rss.xml",
    type: "rss",
    category: "Tech",
    color: "#2563EB",
  },
  {
    id: "toi-tech",
    name: "Times of India — Tech",
    url: "https://timesofindia.indiatimes.com/rssfeeds/66949542.cms",
    type: "rss",
    category: "Tech",
    color: "#0E7490",
  },
  {
    id: "theverge-ai",
    name: "The Verge AI",
    url: "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml",
    type: "rss",
    category: "Tech",
    color: "#E11D48",
  },
  {
    id: "hn-ai",
    name: "Hacker News AI",
    url: "https://hn.algolia.com/api/v1/search_by_date?tags=story&hitsPerPage=35&numericFilters=points%3E10&query=AI",
    type: "hn",
    category: "Tech",
    color: "#EA580C",
  },

  // --- AI ---
  {
    id: "techcrunch-ai",
    name: "TechCrunch AI",
    url: "https://techcrunch.com/category/artificial-intelligence/feed/",
    type: "rss",
    category: "AI",
    color: "#0A8F3C",
  },
  {
    id: "openai-news",
    name: "OpenAI News",
    url: "https://openai.com/news/rss.xml",
    type: "rss",
    category: "AI",
    color: "#111827",
  },
  {
    id: "google-ai-blog",
    name: "Google AI Blog",
    url: "https://blog.google/technology/ai/rss/",
    type: "rss",
    category: "AI",
    color: "#2563EB",
  },
  {
    id: "huggingface-blog",
    name: "Hugging Face Blog",
    url: "https://huggingface.co/blog/feed.xml",
    type: "rss",
    category: "AI",
    color: "#D97706",
  },
  {
    id: "mit-tech-review-ai",
    name: "MIT Tech Review AI",
    url: "https://www.technologyreview.com/topic/artificial-intelligence/feed/",
    type: "rss",
    category: "AI",
    color: "#6D28D9",
  },

  // --- Science ---
  {
    id: "bbc-science",
    name: "BBC Science",
    url: "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml",
    type: "rss",
    category: "Science",
    color: "#0D9488",
  },
  {
    id: "sciencedaily",
    name: "ScienceDaily",
    url: "https://www.sciencedaily.com/rss/top.xml",
    type: "rss",
    category: "Science",
    color: "#0891B2",
  },
  {
    id: "arxiv-cs-ai",
    name: "arXiv cs.AI",
    url: "https://export.arxiv.org/api/query?search_query=cat:cs.AI&sortBy=submittedDate&sortOrder=descending&max_results=20",
    type: "arxiv",
    category: "Science",
    color: "#B91C1C",
  },
  {
    id: "arxiv-cs-lg",
    name: "arXiv cs.LG",
    url: "https://export.arxiv.org/api/query?search_query=cat:cs.LG&sortBy=submittedDate&sortOrder=descending&max_results=20",
    type: "arxiv",
    category: "Science",
    color: "#991B1B",
  },

  // --- Entertainment ---
  {
    id: "bbc-entertainment",
    name: "BBC Entertainment",
    url: "https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml",
    type: "rss",
    category: "Entertainment",
    color: "#DB2777",
  },
  {
    id: "toi-entertainment",
    name: "Times of India — Entertainment",
    url: "https://timesofindia.indiatimes.com/rssfeeds/1081479906.cms",
    type: "rss",
    category: "Entertainment",
    color: "#BE185D",
  },
  {
    id: "variety",
    name: "Variety",
    url: "https://variety.com/feed/",
    type: "rss",
    category: "Entertainment",
    color: "#C026D3",
  },

  // --- Health ---
  {
    id: "bbc-health",
    name: "BBC Health",
    url: "https://feeds.bbci.co.uk/news/health/rss.xml",
    type: "rss",
    category: "Health",
    color: "#16A34A",
  },
];

export const SUGGESTED_FEEDS: Array<Omit<SeedSource, "id" | "type"> & { description: string }> = [
  {
    name: "Times of India — World",
    url: "https://timesofindia.indiatimes.com/rssfeeds/296589292.cms",
    category: "World",
    color: "#B91C1C",
    description: "International headlines and global affairs from Times of India.",
  },
  {
    name: "Times of India — Science",
    url: "https://timesofindia.indiatimes.com/rssfeeds/-2128672765.cms",
    category: "Science",
    color: "#0D9488",
    description: "Space, ISRO missions, discoveries, and environment news.",
  },
  {
    name: "Simon Willison",
    url: "https://simonwillison.net/atom/everything/",
    category: "AI",
    color: "#0F766E",
    description: "Sharp practical analysis of LLMs, agents, and developer tools.",
  },
  {
    name: "NVIDIA Blog (AI)",
    url: "https://blogs.nvidia.com/blog/category/deep-learning/feed/",
    category: "AI",
    color: "#65A30D",
    description: "GPU architecture, inference breakthroughs, and physical AI.",
  },
  {
    name: "DeepMind Blog",
    url: "https://deepmind.google/blog/rss.xml",
    category: "Science",
    color: "#1D4ED8",
    description: "Frontier research announcements from Google DeepMind.",
  },
  {
    name: "VentureBeat AI",
    url: "https://venturebeat.com/category/ai/feed/",
    category: "Business",
    color: "#4338CA",
    description: "Enterprise AI deployments, funding rounds, and product news.",
  },
];
