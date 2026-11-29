"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

/** Midnight at the start of the given calendar day, in the viewer's own time zone. */
const localMidnight = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).getTime();
};

const two = (n: number) => String(n).padStart(2, "0");

/**
 * A quiet live countdown: to the start of an upcoming challenge, or to the end
 * (midnight after the last day) of a live one. Refreshes the page when it hits zero.
 */
export function Countdown({ start, end, startsLater }: { start: string; end: string | null; startsLater: boolean }) {
  const router = useRouter();
  const [now, setNow] = useState<number | null>(null);
  const fired = useRef(false);

  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const startAt = localMidnight(start);
  const endAt = end ? localMidnight(end) + 86_400_000 : null;
  const upcoming = now == null ? startsLater : now < startAt;
  const target = upcoming ? startAt : endAt;

  useEffect(() => {
    if (now == null || target == null || fired.current) return;
    if (target - now <= 0) {
      fired.current = true;
      router.refresh();
    }
  }, [now, target, router]);

  if (target == null) return null;
  // Server render and first paint: reserve the space without a mismatching time.
  const ms = now == null ? null : Math.max(0, target - now);
  if (ms === 0) return null;
  const s = ms == null ? 0 : Math.floor(ms / 1000);
  const parts: [string, string][] = [
    [String(Math.floor(s / 86400)), "d"],
    [two(Math.floor((s % 86400) / 3600)), "h"],
    [two(Math.floor((s % 3600) / 60)), "m"],
    [two(s % 60), "s"],
  ];

  return (
    <div
      className="inline-flex items-baseline gap-2 rounded-md border border-line bg-surface px-3 py-1.5"
      role="timer"
      aria-label={ms == null ? undefined : `${parts.map(([v, u]) => `${v}${u}`).join(" ")} ${upcoming ? "until it starts" : "left"}`}
    >
      <span className="eyebrow">{upcoming ? "Starts in" : "Ends in"}</span>
      <span className="tnum flex items-baseline gap-1.5 font-semibold" aria-hidden>
        {parts.map(([v, u], i) => (
          <span key={u} className={i === 0 && v === "0" ? "text-faint" : undefined}>
            <span className={ms == null ? "text-faint" : undefined}>{ms == null ? "--" : v}</span>
            <span className="ml-px text-xs font-normal text-muted">{u}</span>
          </span>
        ))}
      </span>
    </div>
  );
}
