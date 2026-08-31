"use client";

import { useEffect, useState } from "react";

interface CountdownTimerProps {
  closesAt: number; // unix timestamp in seconds
  status: string;
}

function getTimeRemaining(closesAt: number): {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  expired: boolean;
  totalSeconds: number;
} {
  const now = Math.floor(Date.now() / 1000);
  const diff = closesAt - now;

  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true, totalSeconds: 0 };
  }

  return {
    days: Math.floor(diff / 86400),
    hours: Math.floor((diff % 86400) / 3600),
    minutes: Math.floor((diff % 3600) / 60),
    seconds: diff % 60,
    expired: false,
    totalSeconds: diff,
  };
}

export function CountdownTimer({ closesAt, status }: CountdownTimerProps) {
  const [time, setTime] = useState(() => getTimeRemaining(closesAt));

  useEffect(() => {
    if (status !== "Open" || time.expired) return;

    const interval = setInterval(() => {
      setTime(getTimeRemaining(closesAt));
    }, 1000);

    return () => clearInterval(interval);
  }, [closesAt, status, time.expired]);

  if (status !== "Open") {
    return null;
  }

  if (time.expired) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400">
        <span className="w-1.5 h-1.5 bg-amber-500 animate-pulse" />
        Closing...
      </span>
    );
  }

  const urgent = time.totalSeconds < 3600; // less than 1 hour
  const colorClass = urgent
    ? "text-red-600 dark:text-red-400"
    : "text-zinc-500 dark:text-zinc-400";

  const parts: string[] = [];
  if (time.days > 0) parts.push(`${time.days}d`);
  if (time.hours > 0 || time.days > 0) parts.push(`${time.hours}h`);
  parts.push(`${time.minutes}m`);
  if (time.days === 0) parts.push(`${time.seconds}s`);

  return (
    <span className={`inline-flex items-center gap-1 text-xs font-medium ${colorClass}`}>
      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
      {parts.join(" ")}
    </span>
  );
}
