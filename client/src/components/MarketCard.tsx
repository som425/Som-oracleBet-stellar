"use client";

import type { Market } from "@/types/contract";
import { CountdownTimer } from "./CountdownTimer";
import { ProbabilityBar } from "./ProbabilityBar";

interface MarketCardProps {
  market: Market;
  onClick?: () => void;
}

function formatTimestamp(ts: number): string {
  if (ts === 0) return "N/A";
  return new Date(ts * 1000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatAmount(amount: number): string {
  const xlm = amount / 10_000_000;
  if (xlm >= 1_000_000) return `${(xlm / 1_000_000).toFixed(1)}M`;
  if (xlm >= 1_000) return `${(xlm / 1_000).toFixed(1)}K`;
  return xlm.toFixed(2);
}

function StatusBadge({ status }: { status: Market["status"] }) {
  const colors = {
    Open: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 ring-1 ring-emerald-500",
    Closed: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 ring-1 ring-amber-500",
    Resolved: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300 ring-1 ring-blue-500",
  };

  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-1 mc-square text-xs font-pixel ${colors[status]}`}>
      {status === "Open" && (
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
      )}
      {status}
    </span>
  );
}

export function MarketCard({ market, onClick }: MarketCardProps) {
  return (
    <div
      onClick={onClick}
      className="group relative p-5 border-[3px] border-dashed border-stone-500/40 bg-white dark:bg-zinc-800 hover:border-emerald-600 dark:hover:border-emerald-500/60 hover:shadow-lg hover:shadow-emerald-900/10 hover:-translate-y-0.5 transition-all duration-200 cursor-pointer"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 mb-3">
        <h3 className="font-semibold text-zinc-900 dark:text-white line-clamp-2 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors leading-snug">
          {market.question}
        </h3>
        <StatusBadge status={market.status} />
      </div>

      {/* Description */}
      <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-4 line-clamp-2 leading-relaxed">
        {market.description}
      </p>

      {/* Probability bar */}
      <div className="mb-4">
        <ProbabilityBar
          outcomes={market.outcomes}
          totalBet={market.total_bet}
          winningOutcome={market.winning_outcome}
          status={market.status}
        />
      </div>

      {/* Footer stats */}
      <div className="flex items-center justify-between pt-3 border-t-2 border-dashed border-stone-300 dark:border-zinc-700/70">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-300">
            <svg className="w-3.5 h-3.5 text-zinc-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            {formatAmount(market.total_bet)} XLM
          </span>
          <span className="text-zinc-300 dark:text-zinc-600">|</span>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            {market.outcomes.length} outcomes
          </span>
        </div>

        {market.status === "Open" ? (
          <CountdownTimer closesAt={market.closes_at} status={market.status} />
        ) : (
          <span className="text-xs text-zinc-400 dark:text-zinc-500">
            {formatTimestamp(market.resolved_at || market.closes_at)}
          </span>
        )}
      </div>

      {/* Winning outcome indicator for resolved markets */}
      {market.status === "Resolved" && market.winning_outcome < market.outcomes.length && (
        <div className="mt-3 px-3 py-2 mc-panel mc-green text-white">
          <span className="text-xs font-pixel">
            Winner: {market.outcomes[market.winning_outcome]}
          </span>
        </div>
      )}
    </div>
  );
}
