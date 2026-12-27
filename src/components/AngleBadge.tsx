import type { ReadingAngle } from "@/lib/types";

const ANGLE_STYLES: Record<ReadingAngle, string> = {
  Breaking:
    "bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25",
  Analysis:
    "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border-indigo-500/25",
  Opinion:
    "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25",
  Research:
    "bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/25",
  Announcement:
    "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25",
  Report: "",
};

export function AngleBadge({ angle }: { angle: ReadingAngle }) {
  if (angle === "Report") return null;
  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-mono font-medium uppercase tracking-wider leading-none ${ANGLE_STYLES[angle]}`}
    >
      {angle}
    </span>
  );
}
