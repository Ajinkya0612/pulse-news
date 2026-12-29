"use client";

import { useEffect, useState } from "react";
import { CloudSun, Coins, DollarSign, Gem, MapPin, TrendingUp, X } from "lucide-react";
import { QUICK_LOCATIONS } from "@/lib/geo";
import type { UserLocation, WidgetData } from "@/lib/types";

interface WidgetResponse extends WidgetData {
  cities?: string[];
}

interface QuickWidgetsStripProps {
  userLocation?: UserLocation | null;
  onOpenLocation?: () => void;
}

const CITY_LOOKUP: Record<string, { lat: number; lon: number }> = Object.fromEntries(
  QUICK_LOCATIONS.map((l) => [l.city, { lat: l.lat, lon: l.lon }])
);
CITY_LOOKUP.Delhi = { lat: 28.6139, lon: 77.209 };

const TROY_OZ_GRAMS = 31.1034768;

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

export function QuickWidgetsStrip({
  userLocation,
  onOpenLocation,
}: QuickWidgetsStripProps) {
  const [city, setCity] = useState("Pune");
  const [data, setData] = useState<WidgetResponse | null>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem("pulse-hide-widgets") === "1") {
        setHidden(true);
        return;
      }
      const savedCity = localStorage.getItem("pulse-widget-city");
      if (savedCity) setCity(savedCity);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (hidden) return;
    let active = true;
    const coords = userLocation
      ? { lat: userLocation.lat, lon: userLocation.lon }
      : CITY_LOOKUP[city] ?? { lat: 18.5204, lon: 73.8567 };
    const qs = userLocation
      ? `city=${encodeURIComponent(userLocation.city)}&lat=${userLocation.lat}&lon=${userLocation.lon}`
      : `city=${encodeURIComponent(city)}`;

    fetch(`/api/widgets?${qs}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(async (payload: WidgetResponse | null) => {
        if (!active) return;
        const base: WidgetResponse = payload ?? {
          city: userLocation?.city ?? city,
          weather: null,
          fx: null,
          btcUsd: null,
          metals: null,
          updatedAt: new Date().toISOString(),
        };
        setData(base);

        // If cloud server IP was rate-limited by gold-api.com, fetch spot metals directly from the user's browser (CORS: *)
        if (!base.metals || base.metals.goldUsdOz === null || base.metals.silverUsdOz === null) {
          void Promise.all([
            base.metals?.goldUsdOz != null
              ? Promise.resolve(base.metals.goldUsdOz)
              : fetch("https://api.gold-api.com/price/XAU")
                  .then((r) => (r.ok ? r.json() : null))
                  .then((j: { price?: number } | null) =>
                    j?.price ? Math.round(Number(j.price) * 100) / 100 : null
                  )
                  .catch(() => null),
            base.metals?.silverUsdOz != null
              ? Promise.resolve(base.metals.silverUsdOz)
              : fetch("https://api.gold-api.com/price/XAG")
                  .then((r) => (r.ok ? r.json() : null))
                  .then((j: { price?: number } | null) =>
                    j?.price ? Math.round(Number(j.price) * 100) / 100 : null
                  )
                  .catch(() => null),
          ]).then(([goldUsdOz, silverUsdOz]) => {
            if (!active || (goldUsdOz === null && silverUsdOz === null)) return;
            setData((prev) => {
              if (!prev) return prev;
              const rate = prev.fx?.usdInr ?? null;
              return {
                ...prev,
                metals: {
                  goldUsdOz,
                  goldInr10g:
                    goldUsdOz !== null && rate !== null
                      ? Math.round((goldUsdOz / TROY_OZ_GRAMS) * 10 * rate)
                      : null,
                  silverUsdOz,
                  silverInr1kg:
                    silverUsdOz !== null && rate !== null
                      ? Math.round((silverUsdOz / TROY_OZ_GRAMS) * 1000 * rate)
                      : null,
                },
              };
            });
          });
        }

        // If cloud server IP was rate-limited by Open-Meteo, fetch weather directly from the user's browser!
        if (!base.weather) {
          try {
            const wRes = await fetch(
              `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}&current=temperature_2m,weather_code,wind_speed_10m`
            );
            if (wRes.ok && active) {
              const wJson = (await wRes.json()) as {
                current?: { temperature_2m?: number; weather_code?: number; wind_speed_10m?: number };
              };
              if (wJson.current && Number.isFinite(wJson.current.temperature_2m)) {
                setData((prev) =>
                  prev
                    ? {
                        ...prev,
                        weather: {
                          tempC: Math.round(Number(wJson.current!.temperature_2m)),
                          condition: wmoCodeToLabel(Number(wJson.current!.weather_code ?? 0)),
                          windKmh: Math.round(Number(wJson.current!.wind_speed_10m ?? 0)),
                        },
                      }
                    : prev
                );
              }
            }
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [city, userLocation, hidden]);

  if (hidden) return null;

  function handleCityChange(nextCity: string) {
    setCity(nextCity);
    try {
      localStorage.setItem("pulse-widget-city", nextCity);
    } catch {
      // ignore
    }
  }

  function dismiss() {
    setHidden(true);
    try {
      localStorage.setItem("pulse-hide-widgets", "1");
    } catch {
      // ignore
    }
  }

  const cityList = data?.cities ?? [
    "Pune",
    "Delhi",
    "Mumbai",
    "Bengaluru",
    "Hyderabad",
    "Chennai",
    "Kolkata",
    "London",
    "New York",
    "Tokyo",
    "Singapore",
  ];

  return (
    <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
        {/* Always show city selector & location button even while weather loads */}
        <div className="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
          <CloudSun className="h-3.5 w-3.5 text-amber-500 shrink-0" />
          {userLocation ? (
            <button
              type="button"
              onClick={onOpenLocation}
              className="inline-flex items-center gap-1 font-medium text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
              title="Change location"
            >
              <MapPin className="h-3 w-3" />
              {userLocation.city}
            </button>
          ) : (
            <>
              <select
                value={city}
                onChange={(e) => handleCityChange(e.target.value)}
                aria-label="Select weather city"
                className="bg-transparent font-medium text-[var(--ink)] focus:outline-none cursor-pointer"
              >
                {cityList.map((c) => (
                  <option key={c} value={c} className="bg-[var(--surface)] text-[var(--ink)]">
                    {c}
                  </option>
                ))}
              </select>
              {onOpenLocation && (
                <button
                  type="button"
                  onClick={onOpenLocation}
                  title="Detect my location"
                  className="inline-flex items-center gap-0.5 text-[11px] font-medium text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                >
                  <MapPin className="h-3 w-3" />
                  <span className="hidden sm:inline">Locate</span>
                </button>
              )}
            </>
          )}
          {data?.weather ? (
            <>
              <span className="font-mono text-[var(--ink)] font-medium">
                {data.weather.tempC}°C
              </span>
              <span className="text-[var(--ink-muted)] hidden sm:inline">
                {data.weather.condition}
              </span>
            </>
          ) : (
            <span className="font-mono text-[var(--ink-muted)]">—°C</span>
          )}
        </div>

        {data?.fx?.usdInr && (
          <div className="inline-flex items-center gap-1.5 font-mono text-[var(--ink-secondary)]">
            <DollarSign className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>USD/INR</span>
            <span className="text-[var(--ink)] font-medium">₹{data.fx.usdInr.toFixed(2)}</span>
          </div>
        )}

        {data?.fx?.eurInr && (
          <div className="hidden md:inline-flex items-center gap-1.5 font-mono text-[var(--ink-secondary)]">
            <TrendingUp className="h-3.5 w-3.5 text-[var(--accent)] shrink-0" />
            <span>EUR/INR</span>
            <span className="text-[var(--ink)] font-medium">₹{data.fx.eurInr.toFixed(2)}</span>
          </div>
        )}

        {data?.metals?.goldUsdOz != null && (
          <div
            className="inline-flex items-center gap-1.5 font-mono text-[var(--ink-secondary)]"
            title={`Gold 24K spot: $${data.metals.goldUsdOz.toLocaleString("en-US")}/oz (international spot equivalent; Indian retail adds import duty & GST)`}
          >
            <Gem className="h-3.5 w-3.5 text-yellow-500 shrink-0" />
            <span>Gold 10g</span>
            <span className="text-[var(--ink)] font-medium">
              {data.metals.goldInr10g != null
                ? `₹${data.metals.goldInr10g.toLocaleString("en-IN")}`
                : `$${Math.round(data.metals.goldUsdOz).toLocaleString("en-US")}/oz`}
            </span>
          </div>
        )}

        {data?.metals?.silverUsdOz != null && (
          <div
            className="inline-flex items-center gap-1.5 font-mono text-[var(--ink-secondary)]"
            title={`Silver spot: $${data.metals.silverUsdOz.toFixed(2)}/oz (international spot equivalent; Indian retail adds import duty & GST)`}
          >
            <Gem className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <span>Silver 1kg</span>
            <span className="text-[var(--ink)] font-medium">
              {data.metals.silverInr1kg != null
                ? `₹${data.metals.silverInr1kg.toLocaleString("en-IN")}`
                : `$${data.metals.silverUsdOz.toFixed(2)}/oz`}
            </span>
          </div>
        )}

        {data?.btcUsd && (
          <div className="inline-flex items-center gap-1.5 font-mono text-[var(--ink-secondary)]">
            <Coins className="h-3.5 w-3.5 text-amber-500 shrink-0" />
            <span>BTC</span>
            <span className="text-[var(--ink)] font-medium">
              ${data.btcUsd.toLocaleString("en-US")}
            </span>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={dismiss}
        title="Hide quick widgets"
        aria-label="Hide quick widgets"
        className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
