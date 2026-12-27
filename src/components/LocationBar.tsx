"use client";

import { useEffect, useState } from "react";
import { Crosshair, Loader2, MapPin, RefreshCw, Search, X } from "lucide-react";
import { QUICK_LOCATIONS } from "@/lib/geo";
import type { UserLocation } from "@/lib/types";
import { useToast } from "./ToastProvider";

interface LocationBarProps {
  location: UserLocation | null;
  onSelectLocation: (loc: UserLocation, fetchLocal?: boolean) => void;
  onFetchLocal: (loc: UserLocation) => Promise<void>;
  fetchingLocal: boolean;
  onClose?: () => void;
}

export function LocationBar({
  location,
  onSelectLocation,
  onFetchLocal,
  fetchingLocal,
  onClose,
}: LocationBarProps) {
  const { pushToast } = useToast();
  const [detecting, setDetecting] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<UserLocation[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }
    const timer = setTimeout(() => {
      setSearching(true);
      fetch(`/api/location/search?q=${encodeURIComponent(q)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { results?: UserLocation[] } | null) => {
          setResults(data?.results ?? []);
        })
        .catch(() => setResults([]))
        .finally(() => setSearching(false));
    }, 280);
    return () => clearTimeout(timer);
  }, [query]);

  async function detectViaIp() {
    // Call ipwho.is directly from the user's browser first so it detects the USER's city
    // (not Render's US datacenter IP) and avoids shared cloud IP rate limits.
    try {
      const clientRes = await fetch("https://ipwho.is/", { signal: AbortSignal.timeout(6000) });
      if (clientRes.ok) {
        const d = (await clientRes.json()) as {
          success?: boolean;
          city?: string;
          region?: string;
          country?: string;
          country_code?: string;
          latitude?: number;
          longitude?: number;
        };
        if (d.success && Number.isFinite(d.latitude) && Number.isFinite(d.longitude)) {
          const loc: UserLocation = {
            city: d.city || d.region || "Local",
            region: d.region || "",
            country: d.country || "",
            countryCode: d.country_code || "IN",
            lat: Number(d.latitude),
            lon: Number(d.longitude),
            source: "ip",
          };
          onSelectLocation(loc, true);
          pushToast(`Detected ${loc.city}${loc.region ? `, ${loc.region}` : ""} (via IP)`, "success");
          return;
        }
      }
    } catch {
      // Fall through to server proxy
    }

    const res = await fetch("/api/location/ip");
    if (!res.ok) throw new Error("IP location unavailable");
    const loc = (await res.json()) as UserLocation;
    onSelectLocation(loc, true);
    pushToast(`Detected ${loc.city}${loc.region ? `, ${loc.region}` : ""} (via IP)`, "success");
  }

  async function handleDetectLocation() {
    setDetecting(true);
    try {
      if (typeof navigator !== "undefined" && navigator.geolocation && window.isSecureContext) {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: false,
            timeout: 8000,
            maximumAge: 300000,
          });
        });
        const rev = await fetch(
          `/api/location/reverse?lat=${pos.coords.latitude}&lon=${pos.coords.longitude}`
        );
        if (rev.ok) {
          const loc = (await rev.json()) as UserLocation;
          onSelectLocation(loc, true);
          pushToast(`Location set to ${loc.city}${loc.region ? `, ${loc.region}` : ""} (GPS)`, "success");
          return;
        }
      }
      await detectViaIp();
    } catch {
      try {
        await detectViaIp();
      } catch {
        pushToast("Could not detect location. Search or pick your city below.", "error");
      }
    } finally {
      setDetecting(false);
    }
  }

  return (
    <section className="rounded-2xl border border-teal-500/30 bg-teal-500/[0.06] p-4 sm:p-5 space-y-3 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium text-[var(--ink)]">
          <MapPin className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" />
          <span>
            {location ? (
              <>
                Showing news nearest to{" "}
                <strong className="text-teal-700 dark:text-teal-300">
                  {location.city}
                  {location.region && location.region !== location.city
                    ? `, ${location.region}`
                    : ""}
                </strong>
                {location.source && (
                  <span className="ml-1.5 text-[10px] font-mono uppercase text-[var(--ink-muted)]">
                    ({location.source})
                  </span>
                )}
              </>
            ) : (
              "Set your location to rank news by distance (nearest first)"
            )}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleDetectLocation()}
            disabled={detecting}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-teal-600 text-white text-xs font-medium hover:bg-teal-700 disabled:opacity-60 cursor-pointer"
          >
            {detecting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Crosshair className="h-3.5 w-3.5" />
            )}
            {detecting ? "Detecting…" : "Use My Location"}
          </button>

          {location && (
            <button
              type="button"
              onClick={() => void onFetchLocal(location)}
              disabled={fetchingLocal}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)] disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-3 w-3 ${fetchingLocal ? "animate-spin" : ""}`} />
              {fetchingLocal ? "Fetching…" : `Pull ${location.city} News`}
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Hide location bar"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* City Search + Quick Chips */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative md:w-72 shrink-0">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--ink-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search any city or town…"
            className="w-full h-8 pl-8 pr-7 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--ink)] focus:outline-none focus:border-teal-500"
          />
          {searching && (
            <Loader2 className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3 w-3 animate-spin text-[var(--ink-muted)]" />
          )}
          {results.length > 0 && (
            <div className="absolute left-0 right-0 top-9 z-20 rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-xl overflow-hidden divide-y divide-[var(--border)]">
              {results.map((r, i) => (
                <button
                  key={`${r.city}-${r.lat}-${i}`}
                  type="button"
                  onClick={() => {
                    onSelectLocation(r, true);
                    setQuery("");
                    setResults([]);
                    pushToast(`Location set to ${r.city}`, "success");
                  }}
                  className="w-full text-left px-3 py-2 text-xs hover:bg-[var(--surface-muted)] flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="font-medium text-[var(--ink)]">{r.city}</span>
                  <span className="text-[var(--ink-muted)] truncate">
                    {[r.region, r.country].filter(Boolean).join(", ")}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
          {QUICK_LOCATIONS.map((loc) => {
            const active =
              location?.city.toLowerCase() === loc.city.toLowerCase();
            return (
              <button
                key={loc.city}
                type="button"
                onClick={() => {
                  onSelectLocation({ ...loc, source: "manual" }, true);
                  pushToast(`Location set to ${loc.city}`, "success");
                }}
                className={`px-2.5 py-1 rounded-full text-xs whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? "bg-teal-600 text-white font-medium"
                    : "border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:border-teal-500 hover:text-teal-600 dark:hover:text-teal-400"
                }`}
              >
                {loc.city}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
