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

async function fetchWeather(lat: number, lon: number, label: string): Promise<WidgetData["weather"]> {
  // Primary: Open-Meteo
  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,wind_speed_10m`,
      { signal: AbortSignal.timeout(5000), cache: "no-store" }
    );
    if (res.ok) {
      const json = (await res.json()) as {
        current?: { temperature_2m?: number; weather_code?: number; wind_speed_10m?: number };
      };
      if (json.current && Number.isFinite(json.current.temperature_2m)) {
        return {
          tempC: Math.round(Number(json.current.temperature_2m)),
          condition: wmoCodeToLabel(Number(json.current.weather_code ?? 0)),
          windKmh: Math.round(Number(json.current.wind_speed_10m ?? 0)),
        };
      }
    }
  } catch {
    // Fall through to wttr.in backup
  }

  // Backup: wttr.in (reliable on cloud IPs like Render)
  try {
    const target = label && label !== "Local" ? label : `${lat},${lon}`;
    const res = await fetch(`https://wttr.in/${encodeURIComponent(target)}?format=j1`, {
      headers: { "User-Agent": "curl/8.0" },
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });
    if (res.ok) {
      const json = (await res.json()) as {
        current_condition?: Array<{
          temp_C?: string;
          windspeedKmph?: string;
          weatherDesc?: Array<{ value?: string }>;
        }>;
      };
      const cur = json.current_condition?.[0];
      if (cur && cur.temp_C !== undefined) {
        return {
          tempC: Math.round(Number(cur.temp_C)),
          condition: cur.weatherDesc?.[0]?.value || "Clear",
          windKmh: Math.round(Number(cur.windspeedKmph ?? 0)),
        };
      }
    }
  } catch {
    // ignore
  }

  return null;
}

async function fetchBtcPrice(): Promise<number | null> {
  // Primary: CoinGecko
  try {
    const res = await fetch(
      "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd",
      { signal: AbortSignal.timeout(5000), cache: "no-store" }
    );
    if (res.ok) {
      const json = (await res.json()) as { bitcoin?: { usd?: number } };
      if (json.bitcoin?.usd) return Math.round(Number(json.bitcoin.usd));
    }
  } catch {
    // Fall through to Coinbase backup
  }

  // Backup: Coinbase public spot price (rarely rate-limits cloud hosts)
  try {
    const res = await fetch("https://api.coinbase.com/v2/prices/BTC-USD/spot", {
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    if (res.ok) {
      const json = (await res.json()) as { data?: { amount?: string } };
      if (json.data?.amount) return Math.round(Number(json.data.amount));
    }
  } catch {
    // ignore
  }

  return null;
}

const TROY_OZ_GRAMS = 31.1034768;

async function fetchMetalUsdOz(symbol: "XAU" | "XAG"): Promise<number | null> {
  // Primary: gold-api.com (free, real-time spot, zero key)
  try {
    const res = await fetch(`https://api.gold-api.com/price/${symbol}`, {
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    if (res.ok) {
      const json = (await res.json()) as { price?: number };
      if (json.price && Number.isFinite(Number(json.price))) {
        return Math.round(Number(json.price) * 100) / 100;
      }
    }
  } catch {
    // Fall through to backup
  }

  // Backup for Gold: Coinbase PAXG spot (1 PAXG = 1 fine troy oz of gold)
  if (symbol === "XAU") {
    try {
      const res = await fetch("https://api.coinbase.com/v2/prices/PAXG-USD/spot", {
        signal: AbortSignal.timeout(5000),
        cache: "no-store",
      });
      if (res.ok) {
        const json = (await res.json()) as { data?: { amount?: string } };
        if (json.data?.amount && Number.isFinite(Number(json.data.amount))) {
          return Math.round(Number(json.data.amount) * 100) / 100;
        }
      }
    } catch {
      // ignore
    }
  }

  return null;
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
  if (cached && cached.expiresAt > Date.now() && cached.data.weather) {
    return cached.data;
  }

  const [weather, fxRes, btcUsd, goldUsdOz, silverUsdOz] = await Promise.all([
    fetchWeather(coords.lat, coords.lon, coords.label),
    fetch("https://api.frankfurter.app/latest?from=USD&to=INR,EUR,GBP", {
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null),
    fetchBtcPrice(),
    fetchMetalUsdOz("XAU"),
    fetchMetalUsdOz("XAG"),
  ]);

  let fx: WidgetData["fx"] = null;
  if (fxRes?.rates) {
    const rates = fxRes.rates as { INR?: number; EUR?: number; GBP?: number };
    const usdInr = rates.INR ? Number(rates.INR) : null;
    fx = {
      usdInr: usdInr ? Math.round(usdInr * 100) / 100 : null,
      eurInr: usdInr && rates.EUR ? Math.round((usdInr / Number(rates.EUR)) * 100) / 100 : null,
      gbpInr: usdInr && rates.GBP ? Math.round((usdInr / Number(rates.GBP)) * 100) / 100 : null,
    };
  }

  const usdInrRate = fx?.usdInr ?? null;
  const metals: WidgetData["metals"] =
    goldUsdOz !== null || silverUsdOz !== null
      ? {
          goldUsdOz,
          goldInr10g:
            goldUsdOz !== null && usdInrRate !== null
              ? Math.round((goldUsdOz / TROY_OZ_GRAMS) * 10 * usdInrRate)
              : null,
          silverUsdOz,
          silverInr1kg:
            silverUsdOz !== null && usdInrRate !== null
              ? Math.round((silverUsdOz / TROY_OZ_GRAMS) * 1000 * usdInrRate)
              : null,
        }
      : null;

  const data: WidgetData = {
    city: coords.label,
    weather,
    fx,
    btcUsd,
    metals,
    updatedAt: new Date().toISOString(),
  };

  globalThis.__pulseWidgetCache.set(cacheKey, {
    data,
    expiresAt: Date.now() + (weather && metals ? 15 * 60 * 1000 : 2 * 60 * 1000),
  });

  return data;
}
