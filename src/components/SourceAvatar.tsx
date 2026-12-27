"use client";

import { useState } from "react";
import { getHostname } from "@/lib/utils";

interface SourceAvatarProps {
  name: string;
  url: string;
  color: string;
  size?: number;
}

export function SourceAvatar({ name, url, color, size = 16 }: SourceAvatarProps) {
  const [failed, setFailed] = useState(false);
  const host = getHostname(url);

  if (!host || failed) {
    return (
      <span
        className="inline-flex items-center justify-center rounded-full shrink-0"
        style={{ width: size, height: size, backgroundColor: color }}
        aria-hidden="true"
      >
        <span
          className="font-mono font-bold text-white leading-none"
          style={{ fontSize: Math.max(8, Math.floor(size * 0.56)) }}
        >
          {name.charAt(0).toUpperCase()}
        </span>
      </span>
    );
  }

  return (
    <img
      src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=32`}
      alt=""
      width={size}
      height={size}
      onError={() => setFailed(true)}
      className="rounded-sm shrink-0 bg-white/80 object-contain"
      style={{ width: size, height: size }}
      loading="lazy"
    />
  );
}
