export interface GeoPlace {
  name: string;
  lat: number;
  lon: number;
  aliases: string[];
  specificity: "city" | "state" | "country";
}

// High-coverage India + Global gazetteer for instant offline Haversine distance ranking
const PLACES: GeoPlace[] = [
  // --- Major Indian Cities (with common aliases) ---
  { name: "Pune", lat: 18.5204, lon: 73.8567, aliases: ["pune", "poona", "pcmc", "pimpri"], specificity: "city" },
  { name: "Mumbai", lat: 19.076, lon: 72.8777, aliases: ["mumbai", "bombay", "navi mumbai", "thane"], specificity: "city" },
  { name: "New Delhi", lat: 28.6139, lon: 77.209, aliases: ["new delhi", "delhi", "ncr", "noida", "ghaziabad", "faridabad"], specificity: "city" },
  { name: "Gurugram", lat: 28.4595, lon: 77.0266, aliases: ["gurugram", "gurgaon"], specificity: "city" },
  { name: "Bengaluru", lat: 12.9716, lon: 77.5946, aliases: ["bengaluru", "bangalore"], specificity: "city" },
  { name: "Hyderabad", lat: 17.385, lon: 78.4867, aliases: ["hyderabad", "secunderabad"], specificity: "city" },
  { name: "Chennai", lat: 13.0827, lon: 80.2707, aliases: ["chennai", "madras"], specificity: "city" },
  { name: "Kolkata", lat: 22.5726, lon: 88.3639, aliases: ["kolkata", "calcutta"], specificity: "city" },
  { name: "Ahmedabad", lat: 23.0225, lon: 72.5714, aliases: ["ahmedabad", "gandhinagar"], specificity: "city" },
  { name: "Jaipur", lat: 26.9124, lon: 75.7873, aliases: ["jaipur"], specificity: "city" },
  { name: "Surat", lat: 21.1702, lon: 72.8311, aliases: ["surat"], specificity: "city" },
  { name: "Nagpur", lat: 21.1458, lon: 79.0882, aliases: ["nagpur"], specificity: "city" },
  { name: "Nashik", lat: 19.9975, lon: 73.7898, aliases: ["nashik"], specificity: "city" },
  { name: "Indore", lat: 22.7196, lon: 75.8577, aliases: ["indore"], specificity: "city" },
  { name: "Bhopal", lat: 23.2599, lon: 77.4126, aliases: ["bhopal"], specificity: "city" },
  { name: "Lucknow", lat: 26.8467, lon: 80.9462, aliases: ["lucknow"], specificity: "city" },
  { name: "Kanpur", lat: 26.4499, lon: 80.3319, aliases: ["kanpur"], specificity: "city" },
  { name: "Varanasi", lat: 25.3176, lon: 82.9739, aliases: ["varanasi", "kashi", "banaras"], specificity: "city" },
  { name: "Ayodhya", lat: 26.7922, lon: 82.1998, aliases: ["ayodhya"], specificity: "city" },
  { name: "Agra", lat: 27.1767, lon: 78.0081, aliases: ["agra"], specificity: "city" },
  { name: "Patna", lat: 25.5941, lon: 85.1376, aliases: ["patna"], specificity: "city" },
  { name: "Ranchi", lat: 23.3441, lon: 85.3096, aliases: ["ranchi"], specificity: "city" },
  { name: "Bhubaneswar", lat: 20.2961, lon: 85.8245, aliases: ["bhubaneswar", "cuttack"], specificity: "city" },
  { name: "Visakhapatnam", lat: 17.6868, lon: 83.2185, aliases: ["visakhapatnam", "vizag"], specificity: "city" },
  { name: "Vijayawada", lat: 16.5062, lon: 80.648, aliases: ["vijayawada", "amaravati"], specificity: "city" },
  { name: "Coimbatore", lat: 11.0168, lon: 76.9558, aliases: ["coimbatore"], specificity: "city" },
  { name: "Madurai", lat: 9.9252, lon: 78.1198, aliases: ["madurai"], specificity: "city" },
  { name: "Kochi", lat: 9.9312, lon: 76.2673, aliases: ["kochi", "cochin", "ernakulam"], specificity: "city" },
  { name: "Thiruvananthapuram", lat: 8.5241, lon: 76.9366, aliases: ["thiruvananthapuram", "trivandrum"], specificity: "city" },
  { name: "Mysuru", lat: 12.2958, lon: 76.6394, aliases: ["mysuru", "mysore"], specificity: "city" },
  { name: "Mangaluru", lat: 12.9141, lon: 74.856, aliases: ["mangaluru", "mangalore"], specificity: "city" },
  { name: "Goa", lat: 15.2993, lon: 74.124, aliases: ["goa", "panaji"], specificity: "city" },
  { name: "Chandigarh", lat: 30.7333, lon: 76.7794, aliases: ["chandigarh", "mohali", "panchkula"], specificity: "city" },
  { name: "Amritsar", lat: 31.634, lon: 74.8723, aliases: ["amritsar"], specificity: "city" },
  { name: "Ludhiana", lat: 30.901, lon: 75.8573, aliases: ["ludhiana"], specificity: "city" },
  { name: "Dehradun", lat: 30.3165, lon: 78.0322, aliases: ["dehradun"], specificity: "city" },
  { name: "Shimla", lat: 31.1048, lon: 77.1734, aliases: ["shimla"], specificity: "city" },
  { name: "Srinagar", lat: 34.0837, lon: 74.7973, aliases: ["srinagar", "kashmir", "jammu"], specificity: "city" },
  { name: "Guwahati", lat: 26.1445, lon: 91.7362, aliases: ["guwahati"], specificity: "city" },
  { name: "Raipur", lat: 21.2514, lon: 81.6296, aliases: ["raipur"], specificity: "city" },
  { name: "Jodhpur", lat: 26.2389, lon: 73.0243, aliases: ["jodhpur"], specificity: "city" },
  { name: "Udaipur", lat: 24.5854, lon: 73.7125, aliases: ["udaipur"], specificity: "city" },
  { name: "Vadodara", lat: 22.3072, lon: 73.1812, aliases: ["vadodara", "baroda"], specificity: "city" },
  { name: "Rajkot", lat: 22.3039, lon: 70.8022, aliases: ["rajkot"], specificity: "city" },
  { name: "Kolhapur", lat: 16.705, lon: 74.2433, aliases: ["kolhapur"], specificity: "city" },
  { name: "Aurangabad", lat: 19.8762, lon: 75.3433, aliases: ["aurangabad", "chhatrapati sambhajinagar"], specificity: "city" },

  // --- Indian States / Regions ---
  { name: "Maharashtra", lat: 19.7515, lon: 75.7139, aliases: ["maharashtra"], specificity: "state" },
  { name: "Karnataka", lat: 15.3173, lon: 75.7139, aliases: ["karnataka"], specificity: "state" },
  { name: "Tamil Nadu", lat: 11.1271, lon: 78.6569, aliases: ["tamil nadu"], specificity: "state" },
  { name: "Telangana", lat: 18.1124, lon: 79.0193, aliases: ["telangana"], specificity: "state" },
  { name: "Andhra Pradesh", lat: 15.9129, lon: 79.74, aliases: ["andhra pradesh", "andhra"], specificity: "state" },
  { name: "Kerala", lat: 10.8505, lon: 76.2711, aliases: ["kerala"], specificity: "state" },
  { name: "Gujarat", lat: 22.2587, lon: 71.1924, aliases: ["gujarat"], specificity: "state" },
  { name: "Rajasthan", lat: 27.0238, lon: 74.2179, aliases: ["rajasthan"], specificity: "state" },
  { name: "Uttar Pradesh", lat: 26.8467, lon: 80.9462, aliases: ["uttar pradesh"], specificity: "state" },
  { name: "Madhya Pradesh", lat: 22.9734, lon: 78.6569, aliases: ["madhya pradesh"], specificity: "state" },
  { name: "West Bengal", lat: 22.9868, lon: 87.855, aliases: ["west bengal", "bengal", "cooch behar", "siliguri"], specificity: "state" },
  { name: "Bihar", lat: 25.0961, lon: 85.3131, aliases: ["bihar"], specificity: "state" },
  { name: "Punjab", lat: 31.1471, lon: 75.3412, aliases: ["punjab"], specificity: "state" },
  { name: "Haryana", lat: 29.0588, lon: 76.0856, aliases: ["haryana"], specificity: "state" },
  { name: "Odisha", lat: 20.9517, lon: 85.0985, aliases: ["odisha", "orissa"], specificity: "state" },
  { name: "Assam", lat: 26.2006, lon: 92.9376, aliases: ["assam"], specificity: "state" },
  { name: "Chhattisgarh", lat: 21.2787, lon: 81.8661, aliases: ["chhattisgarh"], specificity: "state" },
  { name: "Jharkhand", lat: 23.6102, lon: 85.2799, aliases: ["jharkhand"], specificity: "state" },
  { name: "Uttarakhand", lat: 30.0668, lon: 79.0193, aliases: ["uttarakhand"], specificity: "state" },
  { name: "Himachal Pradesh", lat: 31.1048, lon: 77.1734, aliases: ["himachal pradesh", "himachal"], specificity: "state" },
  { name: "Manipur", lat: 24.6637, lon: 93.9063, aliases: ["manipur"], specificity: "state" },
  { name: "Ladakh", lat: 34.1526, lon: 77.577, aliases: ["ladakh", "leh"], specificity: "state" },

  // --- Major Global Cities ---
  { name: "London", lat: 51.5072, lon: -0.1276, aliases: ["london", "westminster"], specificity: "city" },
  { name: "Manchester", lat: 53.4808, lon: -2.2426, aliases: ["manchester"], specificity: "city" },
  { name: "New York", lat: 40.7128, lon: -74.006, aliases: ["new york", "nyc", "manhattan", "wall street"], specificity: "city" },
  { name: "Washington, D.C.", lat: 38.9072, lon: -77.0369, aliases: ["washington", "white house", "capitol hill", "pentagon"], specificity: "city" },
  { name: "San Francisco", lat: 37.7749, lon: -122.4194, aliases: ["san francisco", "silicon valley", "bay area"], specificity: "city" },
  { name: "Los Angeles", lat: 34.0522, lon: -118.2437, aliases: ["los angeles", "hollywood"], specificity: "city" },
  { name: "Dubai", lat: 25.2048, lon: 55.2708, aliases: ["dubai", "abu dhabi", "uae"], specificity: "city" },
  { name: "Singapore", lat: 1.3521, lon: 103.8198, aliases: ["singapore"], specificity: "city" },
  { name: "Tokyo", lat: 35.6762, lon: 139.6503, aliases: ["tokyo"], specificity: "city" },
  { name: "Beijing", lat: 39.9042, lon: 116.4074, aliases: ["beijing"], specificity: "city" },
  { name: "Shanghai", lat: 31.2304, lon: 121.4737, aliases: ["shanghai"], specificity: "city" },
  { name: "Hong Kong", lat: 22.3193, lon: 114.1694, aliases: ["hong kong"], specificity: "city" },
  { name: "Seoul", lat: 37.5665, lon: 126.978, aliases: ["seoul"], specificity: "city" },
  { name: "Sydney", lat: -33.8688, lon: 151.2093, aliases: ["sydney"], specificity: "city" },
  { name: "Melbourne", lat: -37.8136, lon: 144.9631, aliases: ["melbourne"], specificity: "city" },
  { name: "Paris", lat: 48.8566, lon: 2.3522, aliases: ["paris"], specificity: "city" },
  { name: "Berlin", lat: 52.52, lon: 13.405, aliases: ["berlin"], specificity: "city" },
  { name: "Moscow", lat: 55.7558, lon: 37.6173, aliases: ["moscow", "kremlin"], specificity: "city" },
  { name: "Kyiv", lat: 50.4501, lon: 30.5234, aliases: ["kyiv", "kiev"], specificity: "city" },
  { name: "Toronto", lat: 43.6532, lon: -79.3832, aliases: ["toronto"], specificity: "city" },
  { name: "Karachi", lat: 24.8607, lon: 67.0011, aliases: ["karachi"], specificity: "city" },
  { name: "Lahore", lat: 31.5204, lon: 74.3587, aliases: ["lahore"], specificity: "city" },
  { name: "Islamabad", lat: 33.6844, lon: 73.0479, aliases: ["islamabad"], specificity: "city" },
  { name: "Dhaka", lat: 23.8103, lon: 90.4125, aliases: ["dhaka"], specificity: "city" },
  { name: "Colombo", lat: 6.9271, lon: 79.8612, aliases: ["colombo"], specificity: "city" },
  { name: "Kathmandu", lat: 27.7172, lon: 85.324, aliases: ["kathmandu"], specificity: "city" },
  { name: "Bangkok", lat: 13.7563, lon: 100.5018, aliases: ["bangkok"], specificity: "city" },
  { name: "Gaza", lat: 31.5017, lon: 34.4668, aliases: ["gaza", "rafah"], specificity: "city" },
  { name: "Tehran", lat: 35.6892, lon: 51.389, aliases: ["tehran"], specificity: "city" },
  { name: "Jerusalem", lat: 31.7683, lon: 35.2137, aliases: ["jerusalem", "tel aviv"], specificity: "city" },
  { name: "Riyadh", lat: 24.7136, lon: 46.6753, aliases: ["riyadh", "saudi arabia"], specificity: "city" },
  { name: "Doha", lat: 25.2854, lon: 51.531, aliases: ["doha", "qatar"], specificity: "city" },
  { name: "Cairo", lat: 30.0444, lon: 31.2357, aliases: ["cairo", "egypt"], specificity: "city" },

  // --- Countries ---
  { name: "India", lat: 20.5937, lon: 78.9629, aliases: ["india", "indian", "bharat", "rbi", "bcci", "isro"], specificity: "country" },
  { name: "Pakistan", lat: 30.3753, lon: 69.3451, aliases: ["pakistan", "pakistani"], specificity: "country" },
  { name: "Sri Lanka", lat: 7.8731, lon: 80.7718, aliases: ["sri lanka"], specificity: "country" },
  { name: "Bangladesh", lat: 23.685, lon: 90.3563, aliases: ["bangladesh"], specificity: "country" },
  { name: "Nepal", lat: 28.3949, lon: 84.124, aliases: ["nepal"], specificity: "country" },
  { name: "China", lat: 35.8617, lon: 104.1954, aliases: ["china", "chinese"], specificity: "country" },
  { name: "Japan", lat: 36.2048, lon: 138.2529, aliases: ["japan", "japanese"], specificity: "country" },
  { name: "Taiwan", lat: 23.6978, lon: 120.9605, aliases: ["taiwan"], specificity: "country" },
  { name: "South Korea", lat: 35.9078, lon: 127.7669, aliases: ["south korea", "korean"], specificity: "country" },
  { name: "Australia", lat: -25.2744, lon: 133.7751, aliases: ["australia", "australian"], specificity: "country" },
  { name: "New Zealand", lat: -40.9006, lon: 174.886, aliases: ["new zealand"], specificity: "country" },
  { name: "United Kingdom", lat: 55.3781, lon: -3.436, aliases: ["united kingdom", "britain", "british", "england", "scotland", "wales", "nhs", "uk "], specificity: "country" },
  { name: "United States", lat: 37.0902, lon: -95.7129, aliases: ["united states", "america", "american", "u.s.", "us senate", "us congress", "california", "texas", "florida"], specificity: "country" },
  { name: "Canada", lat: 56.1304, lon: -106.3468, aliases: ["canada", "canadian"], specificity: "country" },
  { name: "Ukraine", lat: 48.3794, lon: 31.1656, aliases: ["ukraine", "ukrainian"], specificity: "country" },
  { name: "Russia", lat: 61.524, lon: 105.3188, aliases: ["russia", "russian"], specificity: "country" },
  { name: "Israel", lat: 31.0461, lon: 34.8516, aliases: ["israel", "israeli"], specificity: "country" },
  { name: "Lebanon", lat: 33.8547, lon: 35.8623, aliases: ["lebanon", "hezbollah", "beirut"], specificity: "country" },
  { name: "Iran", lat: 32.4279, lon: 53.688, aliases: ["iran", "iranian"], specificity: "country" },
  { name: "Syria", lat: 34.8021, lon: 38.9968, aliases: ["syria", "syrian"], specificity: "country" },
  { name: "France", lat: 46.2276, lon: 2.2137, aliases: ["france", "french"], specificity: "country" },
  { name: "Germany", lat: 51.1657, lon: 10.4515, aliases: ["germany", "german"], specificity: "country" },
  { name: "Italy", lat: 41.8719, lon: 12.5674, aliases: ["italy", "italian"], specificity: "country" },
  { name: "Spain", lat: 40.4637, lon: -3.7492, aliases: ["spain", "spanish"], specificity: "country" },
  { name: "Brazil", lat: -14.235, lon: -51.9253, aliases: ["brazil", "brazilian"], specificity: "country" },
  { name: "Bolivia", lat: -16.2902, lon: -63.5887, aliases: ["bolivia"], specificity: "country" },
  { name: "Argentina", lat: -38.4161, lon: -63.6167, aliases: ["argentina"], specificity: "country" },
  { name: "Mexico", lat: 23.6345, lon: -102.5528, aliases: ["mexico", "mexican"], specificity: "country" },
  { name: "South Africa", lat: -30.5595, lon: 22.9375, aliases: ["south africa"], specificity: "country" },
  { name: "Nigeria", lat: 9.082, lon: 8.6753, aliases: ["nigeria"], specificity: "country" },
  { name: "Cuba", lat: 21.5218, lon: -77.7812, aliases: ["cuba", "cuban"], specificity: "country" },
  { name: "Venezuela", lat: 6.4238, lon: -66.5897, aliases: ["venezuela"], specificity: "country" },
];

const SOURCE_HOME_COORDS: Record<string, { name: string; lat: number; lon: number }> = {
  "toi-top": { name: "India", lat: 20.5937, lon: 78.9629 },
  "toi-india": { name: "India", lat: 20.5937, lon: 78.9629 },
  "toi-business": { name: "India", lat: 19.076, lon: 72.8777 },
  "toi-sports": { name: "India", lat: 20.5937, lon: 78.9629 },
  "toi-tech": { name: "India", lat: 12.9716, lon: 77.5946 },
  "toi-entertainment": { name: "Mumbai", lat: 19.076, lon: 72.8777 },
  "the-hindu": { name: "India", lat: 13.0827, lon: 80.2707 },
  "espncricinfo": { name: "India", lat: 20.5937, lon: 78.9629 },
  "bbc-top": { name: "United Kingdom", lat: 51.5072, lon: -0.1276 },
  "bbc-world": { name: "United Kingdom", lat: 51.5072, lon: -0.1276 },
  "bbc-politics": { name: "London", lat: 51.5072, lon: -0.1276 },
  "bbc-business": { name: "London", lat: 51.5072, lon: -0.1276 },
  "bbc-sport": { name: "United Kingdom", lat: 53.4808, lon: -2.2426 },
  "bbc-tech": { name: "United Kingdom", lat: 51.5072, lon: -0.1276 },
  "bbc-science": { name: "United Kingdom", lat: 51.5072, lon: -0.1276 },
  "bbc-health": { name: "United Kingdom", lat: 51.5072, lon: -0.1276 },
  "bbc-entertainment": { name: "United Kingdom", lat: 51.5072, lon: -0.1276 },
  "al-jazeera": { name: "Doha", lat: 25.2854, lon: 51.531 },
  "npr-news": { name: "United States", lat: 38.9072, lon: -77.0369 },
  "npr-politics": { name: "Washington, D.C.", lat: 38.9072, lon: -77.0369 },
  "politico": { name: "Washington, D.C.", lat: 38.9072, lon: -77.0369 },
  "cnbc-world": { name: "New York", lat: 40.7128, lon: -74.006 },
  "espn": { name: "United States", lat: 41.6718, lon: -72.9493 },
  "variety": { name: "Los Angeles", lat: 34.0522, lon: -118.2437 },
  "techcrunch-ai": { name: "San Francisco", lat: 37.7749, lon: -122.4194 },
  "theverge-ai": { name: "New York", lat: 40.7128, lon: -74.006 },
  "openai-news": { name: "San Francisco", lat: 37.7749, lon: -122.4194 },
  "google-ai-blog": { name: "San Francisco", lat: 37.422, lon: -122.0841 },
  "huggingface-blog": { name: "New York", lat: 40.7128, lon: -74.006 },
  "mit-tech-review-ai": { name: "Boston", lat: 42.3601, lon: -71.0942 },
  "hn-ai": { name: "San Francisco", lat: 37.7749, lon: -122.4194 },
  "sciencedaily": { name: "United States", lat: 39.084, lon: -77.1528 },
};

const COMPILED_PLACES = PLACES.map((place) => ({
  place,
  regexes: place.aliases.map((alias) => {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`\\b${escaped}\\b`, "i");
  }),
}));

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function formatDistanceKm(km: number): string {
  if (km <= 15) return "Local";
  if (km < 1000) return `${km} km`;
  return `${km.toLocaleString("en-US")} km`;
}

export function detectArticleLocation(
  title: string,
  summary: string,
  sourceId: string,
  userCity?: { name: string; lat: number; lon: number }
): { name: string; lat: number; lon: number; specificity: "city" | "state" | "country" | "source" } {
  const titleText = title;
  const bodyText = `${title} ${summary.slice(0, 350)}`;

  // 0. If this story came from a local-<city> Google News feed or mentions the user's exact city
  if (userCity?.name) {
    const userCityEsc = userCity.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (
      sourceId.startsWith("local-") && sourceId.includes(userCity.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 12)) ||
      new RegExp(`\\b${userCityEsc}\\b`, "i").test(bodyText)
    ) {
      return { name: userCity.name, lat: userCity.lat, lon: userCity.lon, specificity: "city" };
    }
  }

  // 1. Prefer exact city match in the headline first, then state, then country
  for (const spec of ["city", "state", "country"] as const) {
    for (const entry of COMPILED_PLACES) {
      if (entry.place.specificity !== spec) continue;
      if (entry.regexes.some((rx) => rx.test(titleText))) {
        return {
          name: entry.place.name,
          lat: entry.place.lat,
          lon: entry.place.lon,
          specificity: spec,
        };
      }
    }
  }

  // 2. Fallback to summary/body match
  for (const spec of ["city", "state", "country"] as const) {
    for (const entry of COMPILED_PLACES) {
      if (entry.place.specificity !== spec) continue;
      if (entry.regexes.some((rx) => rx.test(bodyText))) {
        return {
          name: entry.place.name,
          lat: entry.place.lat,
          lon: entry.place.lon,
          specificity: spec,
        };
      }
    }
  }

  // 3. Fallback to publisher's home base
  const home = SOURCE_HOME_COORDS[sourceId];
  if (home) {
    return { ...home, specificity: "source" };
  }

  // 4. Neutral global fallback
  return { name: "Global", lat: 20, lon: 0, specificity: "source" };
}

export const QUICK_LOCATIONS = [
  { city: "Pune", region: "Maharashtra", country: "India", countryCode: "IN", lat: 18.5204, lon: 73.8567 },
  { city: "Mumbai", region: "Maharashtra", country: "India", countryCode: "IN", lat: 19.076, lon: 72.8777 },
  { city: "New Delhi", region: "Delhi", country: "India", countryCode: "IN", lat: 28.6139, lon: 77.209 },
  { city: "Bengaluru", region: "Karnataka", country: "India", countryCode: "IN", lat: 12.9716, lon: 77.5946 },
  { city: "Hyderabad", region: "Telangana", country: "India", countryCode: "IN", lat: 17.385, lon: 78.4867 },
  { city: "Chennai", region: "Tamil Nadu", country: "India", countryCode: "IN", lat: 13.0827, lon: 80.2707 },
  { city: "Kolkata", region: "West Bengal", country: "India", countryCode: "IN", lat: 22.5726, lon: 88.3639 },
  { city: "London", region: "England", country: "United Kingdom", countryCode: "GB", lat: 51.5072, lon: -0.1276 },
  { city: "New York", region: "New York", country: "United States", countryCode: "US", lat: 40.7128, lon: -74.006 },
  { city: "Tokyo", region: "Tokyo", country: "Japan", countryCode: "JP", lat: 35.6762, lon: 139.6503 },
];
