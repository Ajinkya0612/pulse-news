export interface CountryEntry {
  code: string;
  name: string;
  flag: string;
  region: "South Asia" | "Asia-Pacific" | "Europe" | "Americas" | "Middle East" | "Africa";
  englishEdition: boolean;
  query?: string;
  color: string;
}

export const WORLD_COUNTRIES: CountryEntry[] = [
  // South Asia
  { code: "IN", name: "India", flag: "🇮🇳", region: "South Asia", englishEdition: true, color: "#EA580C" },
  { code: "PK", name: "Pakistan", flag: "🇵🇰", region: "South Asia", englishEdition: true, color: "#15803D" },
  { code: "BD", name: "Bangladesh", flag: "🇧🇩", region: "South Asia", englishEdition: true, color: "#047857" },
  { code: "LK", name: "Sri Lanka", flag: "🇱🇰", region: "South Asia", englishEdition: true, color: "#B45309" },
  { code: "NP", name: "Nepal", flag: "🇳🇵", region: "South Asia", englishEdition: false, query: "Nepal news", color: "#DC2626" },

  // Asia-Pacific
  { code: "SG", name: "Singapore", flag: "🇸🇬", region: "Asia-Pacific", englishEdition: true, color: "#E11D48" },
  { code: "AU", name: "Australia", flag: "🇦🇺", region: "Asia-Pacific", englishEdition: true, color: "#1D4ED8" },
  { code: "NZ", name: "New Zealand", flag: "🇳🇿", region: "Asia-Pacific", englishEdition: true, color: "#0369A1" },
  { code: "JP", name: "Japan", flag: "🇯🇵", region: "Asia-Pacific", englishEdition: false, query: "Japan news", color: "#DC2626" },
  { code: "KR", name: "South Korea", flag: "🇰🇷", region: "Asia-Pacific", englishEdition: false, query: "South Korea news", color: "#2563EB" },
  { code: "CN", name: "China", flag: "🇨🇳", region: "Asia-Pacific", englishEdition: false, query: "China news", color: "#B91C1C" },
  { code: "TW", name: "Taiwan", flag: "🇹🇼", region: "Asia-Pacific", englishEdition: false, query: "Taiwan news", color: "#0284C7" },
  { code: "PH", name: "Philippines", flag: "🇵🇭", region: "Asia-Pacific", englishEdition: true, color: "#1D4ED8" },
  { code: "MY", name: "Malaysia", flag: "🇲🇾", region: "Asia-Pacific", englishEdition: true, color: "#4338CA" },
  { code: "ID", name: "Indonesia", flag: "🇮🇩", region: "Asia-Pacific", englishEdition: false, query: "Indonesia news", color: "#E11D48" },
  { code: "TH", name: "Thailand", flag: "🇹🇭", region: "Asia-Pacific", englishEdition: false, query: "Thailand news", color: "#0F766E" },

  // Americas
  { code: "US", name: "United States", flag: "🇺🇸", region: "Americas", englishEdition: true, color: "#1E40AF" },
  { code: "CA", name: "Canada", flag: "🇨🇦", region: "Americas", englishEdition: true, color: "#DC2626" },
  { code: "BR", name: "Brazil", flag: "🇧🇷", region: "Americas", englishEdition: false, query: "Brazil news", color: "#16A34A" },
  { code: "MX", name: "Mexico", flag: "🇲🇽", region: "Americas", englishEdition: false, query: "Mexico news", color: "#047857" },
  { code: "AR", name: "Argentina", flag: "🇦🇷", region: "Americas", englishEdition: false, query: "Argentina news", color: "#0284C7" },

  // Europe
  { code: "GB", name: "United Kingdom", flag: "🇬🇧", region: "Europe", englishEdition: true, color: "#1E3A8A" },
  { code: "IE", name: "Ireland", flag: "🇮🇪", region: "Europe", englishEdition: true, color: "#15803D" },
  { code: "DE", name: "Germany", flag: "🇩🇪", region: "Europe", englishEdition: false, query: "Germany news", color: "#374151" },
  { code: "FR", name: "France", flag: "🇫🇷", region: "Europe", englishEdition: false, query: "France news", color: "#2563EB" },
  { code: "IT", name: "Italy", flag: "🇮🇹", region: "Europe", englishEdition: false, query: "Italy news", color: "#059669" },
  { code: "ES", name: "Spain", flag: "🇪🇸", region: "Europe", englishEdition: false, query: "Spain news", color: "#D97706" },
  { code: "NL", name: "Netherlands", flag: "🇳🇱", region: "Europe", englishEdition: false, query: "Netherlands news", color: "#EA580C" },
  { code: "UA", name: "Ukraine", flag: "🇺🇦", region: "Europe", englishEdition: false, query: "Ukraine news", color: "#0284C7" },

  // Middle East
  { code: "AE", name: "UAE", flag: "🇦🇪", region: "Middle East", englishEdition: false, query: "UAE Dubai news", color: "#0F766E" },
  { code: "SA", name: "Saudi Arabia", flag: "🇸🇦", region: "Middle East", englishEdition: false, query: "Saudi Arabia news", color: "#15803D" },
  { code: "IL", name: "Israel", flag: "🇮🇱", region: "Middle East", englishEdition: false, query: "Israel news", color: "#2563EB" },
  { code: "EG", name: "Egypt", flag: "🇪🇬", region: "Middle East", englishEdition: false, query: "Egypt news", color: "#B91C1C" },

  // Africa
  { code: "ZA", name: "South Africa", flag: "🇿🇦", region: "Africa", englishEdition: true, color: "#047857" },
  { code: "NG", name: "Nigeria", flag: "🇳🇬", region: "Africa", englishEdition: true, color: "#15803D" },
  { code: "KE", name: "Kenya", flag: "🇰🇪", region: "Africa", englishEdition: true, color: "#16A34A" },
];

export const COUNTRY_REGIONS: Array<CountryEntry["region"]> = [
  "South Asia",
  "Asia-Pacific",
  "Americas",
  "Europe",
  "Middle East",
  "Africa",
];

export function getCountryByCode(code: string): CountryEntry | undefined {
  const upper = code.trim().toUpperCase();
  return WORLD_COUNTRIES.find((c) => c.code === upper);
}

export function getCountryFeedUrl(country: CountryEntry): string {
  if (country.englishEdition) {
    return `https://news.google.com/rss?hl=en-${country.code}&gl=${country.code}&ceid=${country.code}:en`;
  }
  const q = country.query || `${country.name} news`;
  return `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`;
}
