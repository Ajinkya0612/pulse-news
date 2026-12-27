import type { WidgetData } from "./types";

const CITY_COORDS: Record<string, { lat: number; lon: number; label: string }> = {
  Pune: { lat: 18.5204, lon: 73.8567, label: "Pune" },
  Delhi: { lat: 28.6139, lon: 77.209, label: "New Delhi" },
  Mumbai: { lat: 19.076, lon: 72.8777, label: "Mumbai" },
  Bengaluru: { lat: 12.9716, lon: 77.5946, label: "Bengaluru" },
  Hyderabad: { lat: 17.385, lon: 78.4867, label: "Hyderabad" },
  Chennai: { lat: 13.0827, lon: 80.2707, label: "Chennai" },
  Kolkata: { lat: 22.5726, lon: 88.3639, label: "Kolkata" },
  London: { lat: 51.5072, lon: -0.1276, label: "London" },
  "New York": { lat: 40.7128, lon: -74.006, label: "New York" },
  Tokyo: { lat: 35.6762, lon: 139.6503, label: "Tokyo" },
  Singapore: { lat: 1.3521, lon: 103.8198, label: "Singapore" },
};

export const AVAILABLE_CITIES = Object.keys(CITY_COORDS);

function wmoCodeToLabel(code: number): string {
  if (code === 0) return "Clear";
  if (code <= 3) return "Partly cloudy";
  if (code <= 48) return "Foggy";
  if (code <= 57) return "Drizzle";
  if (code <= 67) return "Rain";
  if (code <= 77) return "Snow";
  if (code <= 82) return "Showers";
  return "Storm";
}

interface CacheEntry {
  data: WidgetData;
  expiresAt: number;
}

declare global {
  var __pulseWidgetCache: Map<string, CacheEntry> | undefined;
}

export async function getWidgetData(params?: {
  city?: string;
  lat?: number;
  lon?: number;
}): Promise<WidgetData> {
  const hasCustomCoords = Number.isFinite(params?.lat) && Number.isFinite(params?.lon);
  const cityKey = params?.city && CITY_COORDS[params.city] ? params.city : "Delhi";
  const coords = hasCustomCoords
    ? { lat: Number(params!.lat), lon: Number(params!.lon), label: params?.city || "Local" }
    : CITY_COORDS[cityKey];
  const cacheKey = hasCustomCoords
    ? `${coords.lat.toFixed(2)},${coords.lon.toFixed(2)}:${coords.label}`
    : cityKey;

  if (!globalThis.__pulseWidgetCache) {
    globalThis.__pulseWidgetCache = new Map();
  }
  const cached = globalThis.__pulseWidgetCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const [weatherRes, fxRes, btcRes] = await Promise.allSettled([
    fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}&current=temperature_2m,weather_code,wind_speed_10m`,
      { signal: AbortSignal.timeout(6000), cache: "no-store" }
    ).then((r) => (r.ok ? r.json() : null)),
    fetch("https://api.frankfurter.app/latest?from=USD&to=INR,EUR,GBP", {
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    }).then((r) => (r.ok ? r.json() : null)),
    fetch("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd", {
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    }).then((r) => (r.ok ? r.json() : null)),
  ]);

  let weather: WidgetData["weather"] = null;
  if (weatherRes.status === "fulfilled" && weatherRes.value?.current) {
    const cur = weatherRes.value.current;
    weather = {
      tempC: Math.round(Number(cur.temperature_2m)),
      condition: wmoCodeToLabel(Number(cur.weather_code ?? 0)),
      windKmh: Math.round(Number(cur.wind_speed_10m ?? 0)),
    };
  }

  let fx: WidgetData["fx"] = null;
  if (fxRes.status === "fulfilled" && fxRes.value?.rates) {
    const rates = fxRes.value.rates as { INR?: number; EUR?: number; GBP?: number };
    const usdInr = rates.INR ? Number(rates.INR) : null;
    fx = {
      usdInr: usdInr ? Math.round(usdInr * 100) / 100 : null,
      eurInr: usdInr && rates.EUR ? Math.round((usdInr / Number(rates.EUR)) * 100) / 100 : null,
      gbpInr: usdInr && rates.GBP ? Math.round((usdInr / Number(rates.GBP)) * 100) / 100 : null,
    };
  }

  let btcUsd: number | null = null;
  if (btcRes.status === "fulfilled" && btcRes.value?.bitcoin?.usd) {
    btcUsd = Math.round(Number(btcRes.value.bitcoin.usd));
  }

  const data: WidgetData = {
    city: coords.label,
    weather,
    fx,
    btcUsd,
    updatedAt: new Date().toISOString(),
  };

  globalThis.__pulseWidgetCache.set(cacheKey, {
    data,
    expiresAt: Date.now() + 15 * 60 * 1000,
  });

  return data;
}
