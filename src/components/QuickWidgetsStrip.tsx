"use client";

import { useEffect, useState } from "react";
import { CloudSun, Coins, DollarSign, MapPin, TrendingUp, X } from "lucide-react";
import type { UserLocation, WidgetData } from "@/lib/types";

interface WidgetResponse extends WidgetData {
  cities?: string[];
}

interface QuickWidgetsStripProps {
  userLocation?: UserLocation | null;
  onOpenLocation?: () => void;
}

export function QuickWidgetsStrip({
  userLocation,
  onOpenLocation,
}: QuickWidgetsStripProps) {
  const [city, setCity] = useState("Delhi");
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
    const qs = userLocation
      ? `city=${encodeURIComponent(userLocation.city)}&lat=${userLocation.lat}&lon=${userLocation.lon}`
      : `city=${encodeURIComponent(city)}`;
    fetch(`/api/widgets?${qs}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((payload: WidgetResponse | null) => {
        if (active && payload) setData(payload);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [city, userLocation, hidden]);

  if (hidden || !data) return null;
  if (!data.weather && !data.fx && !data.btcUsd) return null;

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

  return (
    <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
        {data.weather && (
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
              <select
                value={city}
                onChange={(e) => handleCityChange(e.target.value)}
                aria-label="Select weather city"
                className="bg-transparent font-medium text-[var(--ink)] focus:outline-none cursor-pointer"
              >
                {(data.cities ?? ["Pune", "Delhi", "Mumbai", "Bengaluru", "London", "New York"]).map((c) => (
                  <option key={c} value={c} className="bg-[var(--surface)] text-[var(--ink)]">
                    {c}
                  </option>
                ))}
              </select>
            )}
            <span className="font-mono text-[var(--ink)] font-medium">
              {data.weather.tempC}°C
            </span>
            <span className="text-[var(--ink-muted)] hidden sm:inline">
              {data.weather.condition}
            </span>
          </div>
        )}

        {data.fx?.usdInr && (
          <div className="inline-flex items-center gap-1.5 font-mono text-[var(--ink-secondary)]">
            <DollarSign className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>USD/INR</span>
            <span className="text-[var(--ink)] font-medium">₹{data.fx.usdInr.toFixed(2)}</span>
          </div>
        )}

        {data.fx?.eurInr && (
          <div className="hidden md:inline-flex items-center gap-1.5 font-mono text-[var(--ink-secondary)]">
            <TrendingUp className="h-3.5 w-3.5 text-[var(--accent)] shrink-0" />
            <span>EUR/INR</span>
            <span className="text-[var(--ink)] font-medium">₹{data.fx.eurInr.toFixed(2)}</span>
          </div>
        )}

        {data.btcUsd && (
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
