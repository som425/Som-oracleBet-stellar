"use client";

import { useMemo, useState } from "react";
import type { Market } from "@/types/contract";
import { usePortfolio } from "@/hooks/contract";
import { formatXlm } from "@/lib/utils";

interface PortfolioProps {
  userAddress: string;
  markets: Market[];
}

function StatCard({
  label,
  value,
  suffix,
  tone = "default",
}: {
  label: string;
  value: string;
  suffix?: string;
  tone?: "default" | "profit" | "loss";
}) {
  const textColor =
    tone === "profit"
      ? "text-emerald-600 dark:text-emerald-400"
      : tone === "loss"
      ? "text-rose-600 dark:text-rose-400"
      : "text-zinc-900 dark:text-white";
  return (
    <div className="p-4 border-[3px] border-dashed border-stone-500/40 bg-[#e8e3d3] dark:bg-[#14110b]">
      <p className="text-xs font-pixel text-stone-500 dark:text-stone-400 uppercase tracking-wider">
        {label}
      </p>
      <p className={`mt-2 text-xl font-bold ${textColor}`}>
        {value}
        {suffix ? <span className="text-sm font-normal text-zinc-500"> {suffix}</span> : null}
      </p>
    </div>
  );
}

function MarketStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-zinc-200 dark:border-zinc-700/50 last:border-0">
      <span className="text-sm text-zinc-500 dark:text-zinc-400">{label}</span>
      <span className="text-sm font-semibold text-zinc-900 dark:text-white">{value}</span>
    </div>
  );
}

export function Portfolio({ userAddress, markets }: PortfolioProps) {
  const { portfolio, loading, error, refetch } = usePortfolio(userAddress, markets);
  const [expanded, setExpanded] = useState(true);

  const hasAnyActivity = useMemo(
    () =>
      portfolio.totalWagered > 0 ||
      portfolio.totalMarketsParticipated > 0 ||
      portfolio.totalPayouts > 0,
    [portfolio]
  );

  return (
    <div className="overflow-hidden border-[3px] border-dashed border-stone-500/40 bg-white dark:bg-zinc-800">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between p-5 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/30 transition-colors"
      >
        <div className="flex items-center gap-3">
          <div className="p-2 bg-violet-100 dark:bg-violet-950/40">
            <svg className="w-5 h-5 text-violet-700 dark:text-violet-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </div>
          <div className="text-left">
            <h3 className="font-pixel text-zinc-900 dark:text-white text-sm">
              My Portfolio
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {portfolio.totalMarketsParticipated} market
              {portfolio.totalMarketsParticipated !== 1 ? "s" : ""} participated
            </p>
          </div>
        </div>
        <svg
          className={`w-4 h-4 text-zinc-400 transition-transform ${expanded ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {expanded && (
        <div className="px-5 pb-5">
          {loading && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-16 animate-pulse bg-zinc-200 dark:bg-zinc-700/50" />
              ))}
            </div>
          )}

          {error && (
            <p className="mb-3 text-sm text-red-500">{error}</p>
          )}

          {!loading && (
            <>
              {/* Money stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
                <StatCard label="Total Wagered" value={formatXlm(portfolio.totalWagered)} suffix="XLM" />
                <StatCard label="Active / Locked" value={formatXlm(portfolio.activeLocked)} suffix="XLM" />
                <StatCard label="Total Payouts" value={formatXlm(portfolio.totalPayouts)} suffix="XLM" />
                {portfolio.netProfitLoss >= 0 ? (
                  <StatCard
                    label="Net Profit"
                    value={`+${formatXlm(portfolio.netProfitLoss)}`}
                    suffix="XLM"
                    tone="profit"
                  />
                ) : (
                  <StatCard
                    label="Net Loss"
                    value={formatXlm(portfolio.netProfitLoss)}
                    suffix="XLM"
                    tone="loss"
                  />
                )}
              </div>

              {/* Market statistics */}
              <div className="p-3 border-2 border-solid border-stone-500/40 bg-zinc-200/60 dark:bg-zinc-700/30">
                <h4 className="text-xs font-semibold font-pixel text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-2">
                  Market Statistics
                </h4>
                {hasAnyActivity ? (
                  <div>
                    <MarketStat label="Active Markets" value={portfolio.activeMarkets} />
                    <MarketStat label="Pending (awaiting result)" value={portfolio.pendingMarkets} />
                    <MarketStat label="Won Markets" value={portfolio.wonMarkets} />
                    <MarketStat label="Lost Markets" value={portfolio.lostMarkets} />
                    <MarketStat
                      label="Total Markets Participated"
                      value={portfolio.totalMarketsParticipated}
                    />
                  </div>
                ) : (
                  <p className="text-sm text-zinc-500 dark:text-zinc-400">
                    No activity yet. Place a bet to see your portfolio.
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
