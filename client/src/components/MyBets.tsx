"use client";

import { useState, useEffect, useCallback } from "react";
import type { Market, Bet, UserBetResult } from "@/types/contract";
import { fetchUserBet, fetchIsClaimed } from "@/lib/contract";
import { buildUserBetResult } from "@/lib/payout";
import { formatXlm } from "@/lib/utils";
import { PayoutStatusBadge } from "./MarketDetail";

interface MyBetsProps {
  userAddress: string;
  markets: Market[];
  feeBps?: number;
}

export function MyBets({ userAddress, markets, feeBps = 0 }: MyBetsProps) {
  const [bets, setBets] = useState<UserBetResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(true);

  const fetchBets = useCallback(async () => {
    try {
      setLoading(true);
      const results: UserBetResult[] = [];

      for (const market of markets) {
        try {
          const bet: Bet | null = await fetchUserBet(userAddress, market.id);
          if (!bet) continue;
          const isWinner =
            market.status === "Resolved" && bet.outcome === market.winning_outcome;
          const claimed = isWinner
            ? await fetchIsClaimed(userAddress, market.id)
            : false;
          results.push(buildUserBetResult(market, bet, claimed, feeBps));
        } catch {
          // user hasn't bet on this market
        }
      }

      setBets(results.sort((a, b) => b.market.id - a.market.id));
    } catch (err) {
      console.error("Failed to fetch user bets:", err);
    } finally {
      setLoading(false);
    }
  }, [userAddress, markets, feeBps]);

  useEffect(() => {
    fetchBets();
  }, [fetchBets]);

  if (loading) {
    return (
      <div className="bg-[#e8e3d3] dark:bg-[#14110b] border-[3px] border-dashed border-stone-500/40 p-5">
        <div className="flex items-center gap-2 mb-3">
          <div className="animate-pulse h-5 w-5 bg-zinc-300 dark:bg-zinc-700" />
          <div className="animate-pulse h-5 w-24 bg-zinc-300 dark:bg-zinc-700" />
        </div>
        <div className="space-y-2">
          {[1, 2].map((i) => (
            <div key={i} className="animate-pulse h-12 bg-zinc-200 dark:bg-zinc-700/50" />
          ))}
        </div>
      </div>
    );
  }

  if (bets.length === 0) {
    return null;
  }

  const activeBets = bets.filter((b) => b.market.status === "Open");
  const totalBetAmount = bets.reduce((acc, b) => acc + (b.bet.amount || 0), 0);

  return (
    <div className="bg-[#e8e3d3] dark:bg-[#14110b] border-[3px] border-dashed border-stone-500/40 overflow-hidden">
      {/* Header */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between p-5 hover:bg-zinc-200/60 dark:hover:bg-zinc-700/30 transition-colors"
      >
        <div className="flex items-center gap-3">
          <div className="p-2 bg-emerald-100 dark:bg-emerald-950/40">
            <svg className="w-5 h-5 text-emerald-700 dark:text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
          </div>
          <div className="text-left">
            <h3 className="font-pixel text-zinc-900 dark:text-white text-sm">
              My Bets
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {bets.length} bet{bets.length !== 1 ? "s" : ""} &middot; {formatXlm(totalBetAmount)} XLM total
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activeBets.length > 0 && (
            <span
              className="px-2 py-0.5 text-xs font-medium mc-green"
              style={{ color: "#fff", boxShadow: "inset 0 2px 0 0 #f0e6d2, inset 2px 0 0 0 #f0e6d2, inset 0 -2px 0 0 #4a3d2c, inset -2px 0 0 0 #4a3d2c" }}
            >
              {activeBets.length} active
            </span>
          )}
          <svg
            className={`w-4 h-4 text-zinc-400 transition-transform ${expanded ? "rotate-180" : ""}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </button>

      {/* Bet list */}
      {expanded && (
        <div className="px-5 pb-5 space-y-2">
          {bets.map(({ market, bet, isWinner, estimatedPayout, payoutStatus }) => {
            const isLoser = market.status === "Resolved" && !isWinner;
            return (
              <div
                key={market.id}
                className={`flex flex-col sm:flex-row sm:items-center justify-between p-3 border-2 transition-colors ${
                  isWinner
                    ? "bg-emerald-50 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800/60"
                    : isLoser
                    ? "bg-zinc-200/60 dark:bg-zinc-700/30 border-zinc-300 dark:border-zinc-700 opacity-60"
                    : "bg-zinc-200/60 dark:bg-zinc-700/30 border-stone-500/40 hover:bg-zinc-300/60 dark:hover:bg-zinc-700/50"
                }`}
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-zinc-900 dark:text-white truncate">
                    {market.question}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Bet on{" "}
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">
                      {market.outcomes[bet.outcome] || `Outcome ${bet.outcome}`}
                    </span>
                    {" "}&middot;{" "}
                    {formatXlm(bet.amount)} XLM
                  </p>
                </div>

                <div className="ml-0 sm:ml-3 mt-2 sm:mt-0 flex items-center gap-2 shrink-0 flex-wrap">
                  {market.status === "Open" && (
                    <span
                      className="px-2 py-1 text-xs font-medium mc-green"
                      style={{ color: "#fff", boxShadow: "inset 0 2px 0 0 #f0e6d2, inset 2px 0 0 0 #f0e6d2, inset 0 -2px 0 0 #4a3d2c, inset -2px 0 0 0 #4a3d2c" }}
                    >
                      Active
                    </span>
                  )}
                  {market.status === "Closed" && (
                    <span
                      className="px-2 py-1 text-xs font-medium mc-gold"
                      style={{ boxShadow: "inset 0 2px 0 0 #f0e6d2, inset 2px 0 0 0 #f0e6d2, inset 0 -2px 0 0 #4a3d2c, inset -2px 0 0 0 #4a3d2c" }}
                    >
                      Pending
                    </span>
                  )}
                  {isWinner && (
                    <>
                      <span
                        className="px-2 py-1 text-xs font-medium mc-green"
                        style={{ color: "#fff", boxShadow: "inset 0 2px 0 0 #f0e6d2, inset 2px 0 0 0 #f0e6d2, inset 0 -2px 0 0 #4a3d2c, inset -2px 0 0 0 #4a3d2c" }}
                      >
                        Won!
                      </span>
                      <PayoutStatusBadge status={payoutStatus} />
                      <span className="text-xs text-emerald-700 dark:text-emerald-400">
                        +{formatXlm(estimatedPayout)} XLM
                      </span>
                    </>
                  )}
                  {isLoser && (
                    <span
                      className="px-2 py-1 text-xs font-medium mc-dirt"
                      style={{ color: "#fff", boxShadow: "inset 0 2px 0 0 #f0e6d2, inset 2px 0 0 0 #f0e6d2, inset 0 -2px 0 0 #4a3d2c, inset -2px 0 0 0 #4a3d2c" }}
                    >
                      Lost
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
