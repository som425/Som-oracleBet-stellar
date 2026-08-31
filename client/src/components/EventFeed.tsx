"use client";

import { useState } from "react";
import { useEvents } from "@/hooks/contract";

function describeEvent(type: string, data: unknown): string {
  if (typeof data === "string") return data;

  // market_created usually carries the new market id
  if (typeof data === "number" || typeof data === "bigint") {
    if (type === "market_created") return `Market #${String(data)} created`;
    if (type === "market_closed") return `Market #${String(data)} closed`;
    return String(data);
  }

  // fall back to a compact JSON representation for structured payloads
  try {
    const json = JSON.stringify(data);
    return json && json !== "{}" && json !== "null" ? json : "";
  } catch {
    return "";
  }
}

function formatTimestamp(ts: number): string {
  const date = new Date(ts * 1000);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const EVENT_CONFIG: Record<
  string,
  { label: string; icon: React.ReactNode; color: string }
> = {
  market_created: {
    label: "Market Created",
    icon: (
      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
      </svg>
    ),
    color: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  },
  bet_placed: {
    label: "Bet Placed",
    icon: (
      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    color: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  },
  market_resolved: {
    label: "Resolved",
    icon: (
      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    color: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  },
  winnings_claimed: {
    label: "Claimed",
    icon: (
      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V5.5A2.5 2.5 0 109.5 8H12zm-7 4h14M5 12a2 2 0 110-4h14a2 2 0 110 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7" />
      </svg>
    ),
    color: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  },
  market_closed: {
    label: "Market Closed",
    icon: (
      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
      </svg>
    ),
    color: "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300",
  },
};

const EVENT_TYPES = Object.keys(EVENT_CONFIG);

interface EventFeedProps {
  /** Increment to force an immediate refresh (e.g. right after creating a market). */
  refreshKey?: number;
}

export function EventFeed({ refreshKey = 0 }: EventFeedProps) {
  const { events, loading, error, refetch } = useEvents(15000, refreshKey);
  const [filter, setFilter] = useState<string | null>(null);

  const filtered = filter
    ? events.filter((e) => e.type === filter)
    : events;

  return (
    <div className="bg-[#e8e3d3] dark:bg-[#14110b] border-[3px] border-dashed border-stone-500/40 overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b-4 border-dashed border-stone-500/40">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
            </span>
            <h3 className="font-pixel text-zinc-900 dark:text-white text-sm">
              Live Events
            </h3>
          </div>
          <button
            onClick={() => refetch()}
            disabled={loading}
            className="p-1.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors disabled:opacity-50"
            title="Refresh events"
          >
            <svg
              className={`w-4 h-4 ${loading ? "animate-spin" : ""}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>
        </div>

        {/* Event type filter pills */}
        <div className="flex flex-wrap gap-1">
          <button
            onClick={() => setFilter(null)}
            className={`px-2 py-1 text-xs font-pixel transition-colors ${
              filter === null
                ? "mc-btn mc-green text-white"
                : "text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-600"
            }`}
          >
            All
          </button>
          {EVENT_TYPES.map((type) => {
            const config = EVENT_CONFIG[type];
            return (
              <button
                key={type}
                onClick={() => setFilter(filter === type ? null : type)}
                className={`px-2 py-1 text-xs font-pixel transition-colors ${
                  filter === type
                    ? "mc-btn mc-gold"
                    : "text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-600"
                }`}
              >
                {config.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Event list */}
      <div className="max-h-[28rem] overflow-y-auto">
        {error && (
          <div className="p-3 mx-3 mt-3 bg-red-50 dark:bg-red-950/30 border-2 border-dashed border-red-400 text-sm text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="p-8 text-center">
            <div className="w-12 h-12 mx-auto mb-3 bg-zinc-200 dark:bg-zinc-700/50 flex items-center justify-center">
              <svg className="w-6 h-6 text-zinc-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
              </svg>
            </div>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              {loading ? "Loading events..." : "No events yet"}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-dashed divide-zinc-300 dark:divide-zinc-700/60">
            {filtered.map((event, i) => {
              const config = EVENT_CONFIG[event.type] || {
                label: event.type.replace(/_/g, " "),
                icon: (
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                ),
                color: "bg-zinc-100 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-300",
              };

              return (
                <div
                  key={i}
                  className="px-4 py-3 hover:bg-zinc-200/50 dark:hover:bg-zinc-700/30 transition-colors"
                >
                  <div className="flex items-start gap-3">
                    <div className={`p-1.5 shrink-0 ${config.color}`}>
                      {config.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-zinc-900 dark:text-white">
                          {config.label}
                        </span>
                        <span className="text-xs text-zinc-400 dark:text-zinc-500 whitespace-nowrap">
                          {formatTimestamp(event.timestamp)}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                        {describeEvent(event.type, event.data)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
