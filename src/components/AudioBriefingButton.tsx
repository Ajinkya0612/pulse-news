"use client";

import { useEffect, useState } from "react";
import { Pause, Play, Square, Volume2 } from "lucide-react";

interface AudioBriefingButtonProps {
  text: string;
  label?: string;
  compact?: boolean;
  speechLocale?: string;
}

const RATES = [1, 1.25, 1.5];

export function AudioBriefingButton({
  text,
  label = "Listen",
  compact = false,
  speechLocale = "en-US",
}: AudioBriefingButtonProps) {
  const [supported, setSupported] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [rateIdx, setRateIdx] = useState(0);

  useEffect(() => {
    setSupported(typeof window !== "undefined" && "speechSynthesis" in window);
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  if (!supported) return null;

  function startSpeaking(rate = RATES[rateIdx]) {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = rate;
    utterance.lang = speechLocale;
    utterance.onend = () => {
      setSpeaking(false);
      setPaused(false);
    };
    utterance.onerror = () => {
      setSpeaking(false);
      setPaused(false);
    };
    synth.speak(utterance);
    setSpeaking(true);
    setPaused(false);
  }

  function handleToggle() {
    const synth = window.speechSynthesis;
    if (!speaking) {
      startSpeaking();
      return;
    }
    if (paused) {
      synth.resume();
      setPaused(false);
    } else {
      synth.pause();
      setPaused(true);
    }
  }

  function handleStop() {
    window.speechSynthesis.cancel();
    setSpeaking(false);
    setPaused(false);
  }

  function handleCycleRate() {
    const nextIdx = (rateIdx + 1) % RATES.length;
    setRateIdx(nextIdx);
    if (speaking) {
      startSpeaking(RATES[nextIdx]);
    }
  }

  return (
    <div className="inline-flex items-center gap-1">
      <button
        type="button"
        onClick={handleToggle}
        title={speaking ? (paused ? "Resume audio briefing" : "Pause audio briefing") : "Listen aloud"}
        className={`inline-flex items-center gap-1.5 rounded-lg border font-medium transition-colors cursor-pointer ${
          compact ? "h-8 px-2.5 text-xs" : "h-9 px-3 text-xs"
        } ${
          speaking
            ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
            : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:text-[var(--ink)]"
        }`}
      >
        {speaking ? (
          paused ? (
            <Play className="h-3.5 w-3.5" />
          ) : (
            <Pause className="h-3.5 w-3.5" />
          )
        ) : (
          <Volume2 className="h-3.5 w-3.5" />
        )}
        <span>{speaking ? (paused ? "Resume" : "Pause") : label}</span>
      </button>

      {speaking && (
        <>
          <button
            type="button"
            onClick={handleCycleRate}
            title="Change playback speed"
            className="inline-flex h-8 px-2 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono text-[11px] text-[var(--ink-secondary)] hover:text-[var(--ink)] cursor-pointer"
          >
            {RATES[rateIdx]}x
          </button>
          <button
            type="button"
            onClick={handleStop}
            title="Stop audio"
            aria-label="Stop audio briefing"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:text-rose-500 cursor-pointer"
          >
            <Square className="h-3 w-3 fill-current" />
          </button>
        </>
      )}
    </div>
  );
}
