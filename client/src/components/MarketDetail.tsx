"use client";

import { useState } from "react";
import {
  useMarket,
  useUserBet,
  useUserBetResult,
  useOutcomePools,
  useTransaction,
  placeBetTx,
  claimWinningsTx,
} from "@/hooks/contract";
import { ProbabilityBar } from "./ProbabilityBar";
import { useToast } from "./Toast";
import { formatAddress } from "@/lib/wallet";
import { formatXlm } from "@/lib/utils";

interface MarketDetailProps {
  marketId: number;
  userAddress: string | null;
  onBack: () => void;
}

function timeAgo(ts: number): string {
  if (!ts) return "";
  const seconds = Math.floor(Date.now() / 1000) - ts;
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

const QUICK_AMOUNTS = [1, 5, 10, 25, 50, 100];

function PoolStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-3 border-2 border-solid border-stone-500/40 bg-zinc-200/60 dark:bg-zinc-700/30">
      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
        {label}
      </p>
      <p className="text-lg font-bold text-zinc-900 dark:text-white mt-1">
        {value} <span className="text-sm font-normal text-zinc-500">XLM</span>
      </p>
    </div>
  );
}

export function MarketDetail({
  marketId,
  userAddress,
  onBack,
}: MarketDetailProps) {
  const {
    market,
    loading: marketLoading,
    error: marketError,
    refetch: refetchMarket,
  } = useMarket(marketId);
  const { bet: userBet } = useUserBet(userAddress, marketId);
  const { result: userBetResult, refetch: refetchResult } = useUserBetResult(
    userAddress,
    market ?? null
  );
  const { pools, refetch: refetchPools } = useOutcomePools(market ?? null);
  const { txState, execute, reset } = useTransaction();
  const { addToast } = useToast();

  const [selectedOutcome, setSelectedOutcome] = useState<number | null>(null);
  const [betAmount, setBetAmount] = useState("");
  const [activeTab, setActiveTab] = useState<"bet" | "info">("bet");

  if (marketLoading) {
    return (
      <div className="max-w-2xl mx-auto p-4 sm:p-6">
        <div className="space-y-4">
          <div className="animate-pulse h-6 w-32 bg-zinc-300 dark:bg-zinc-700" />
          <div className="animate-pulse h-48 bg-zinc-200 dark:bg-zinc-700" />
        </div>
      </div>
    );
  }

  if (marketError || !market) {
    return (
      <div className="max-w-2xl mx-auto p-4 sm:p-6">
        <div className="p-8 bg-[#e8e3d3] dark:bg-[#14110b] border-[3px] border-dashed border-stone-500/40 text-center">
          <div className="w-16 h-16 mx-auto mb-4 bg-red-100 dark:bg-red-900/30 flex items-center justify-center">
            <svg className="w-8 h-8 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4.5c-.77-.833-2.694-.833-3.464 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
          </div>
          <p className="text-zinc-600 dark:text-zinc-300 font-medium">
            {marketError || "Market not found"}
          </p>
          <button
            onClick={onBack}
            className="mt-4 px-4 py-2 mc-btn mc-stone text-sm font-medium"
          >
            Back to markets
          </button>
        </div>
      </div>
    );
  }

  const handlePlaceBet = async () => {
    // When the user already holds a position, they can ONLY add to their existing
    // outcome (the contract rejects switching). Resolve that outcome here.
    const rawOutcome = userBet ? userBet.outcome : selectedOutcome;
    // Guard against null OR undefined (and any non-integer) — an invalid outcome
    // serializes as SCV_VOID, which traps the contract's u32 deserialization
    // ("UnreachableCodeReached").
    const outcome =
      typeof rawOutcome === "number" && Number.isInteger(rawOutcome) && rawOutcome >= 0
        ? rawOutcome
        : null;
    if (!userAddress || outcome === null || !betAmount) return;

    // A user may add to their existing position (same outcome) or place a first
    // bet. The contract aggregates repeated same-outcome bets into one position.
    const isAdding = !!userBet;
    try {
      const xdr = await placeBetTx(
        userAddress,
        marketId,
        outcome,
        parseFloat(betAmount) * 10_000_000
      );
      await execute(xdr);
      addToast(
        "success",
        isAdding
          ? `Added ${betAmount} XLM to your ${market.outcomes[outcome]} bet`
          : `Bet placed: ${betAmount} XLM on ${market.outcomes[outcome]}`
      );
      reset();
      setBetAmount("");
      // Keep the user's outcome selected after adding; clear it on a first bet.
      if (!isAdding) setSelectedOutcome(null);
      refetchMarket(); // refresh the pool size / distribution
      refetchPools(); // refresh per-outcome pools
      refetchResult(); // refresh the user's aggregated bet position / payout
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Bet failed";
      addToast("error", msg);
      if (/market has closed|already been resolved|currently paused/i.test(msg)) {
        refetchMarket();
      }
    }
  };

  const handleClaimWinnings = async () => {
    if (!userAddress) return;

    try {
      const xdr = await claimWinningsTx(userAddress, marketId);
      await execute(xdr);
      addToast("success", "Payout received!");
      reset();
      refetchMarket();
      refetchResult();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Claim failed";
      addToast("error", msg);
    }
  };

  const shareMarket = () => {
    const text = `Check out this prediction market: ${market.question}`;
    const url = typeof window !== "undefined" ? window.location.href : "";
    if (navigator.share) {
      navigator.share({ title: market.question, text, url });
    } else {
      navigator.clipboard.writeText(`${text}\n${url}`);
      addToast("info", "Market link copied to clipboard");
    }
  };

  const winningOutcome = market.outcomes[market.winning_outcome] || `Outcome ${market.winning_outcome}`;
  const isResolved = market.status === "Resolved";
  const isClosed = market.status === "Closed";

  return (
    <div className="max-w-2xl mx-auto p-4 sm:p-6">
      {/* Back button */}
      <button
        onClick={onBack}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
        </svg>
        Back to markets
      </button>

      <div className="bg-white dark:bg-zinc-800 border-[3px] border-dashed border-stone-500/40 overflow-hidden">
        {/* Hero section */}
        <div className="p-6 sm:p-8">
          <div className="flex items-start justify-between gap-3 mb-3">
            <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-white leading-tight">
              {market.question}
            </h1>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={shareMarket}
                className="p-2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
                title="Share market"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                </svg>
              </button>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 font-pixel text-xs ${
                  market.status === "Open"
                    ? "mc-green"
                    : market.status === "Closed"
                    ? "mc-gold"
                    : "mc-dirt"
                }`}
                style={{
                  color: "#fff",
                  boxShadow:
                    "inset 0 2px 0 0 #f0e6d2, inset 2px 0 0 0 #f0e6d2, inset 0 -2px 0 0 #4a3d2c, inset -2px 0 0 0 #4a3d2c",
                }}
              >
                {market.status === "Open" && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                )}
                {market.status}
              </span>
            </div>
          </div>

          <p className="text-zinc-500 dark:text-zinc-400 mb-6 leading-relaxed">
            {market.description}
          </p>

          {/* Stats grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
            <PoolStat label="Total Pool" value={formatXlm(market.total_bet)} />
            <PoolStat label="Outcomes" value={String(market.outcomes.length)} />
            <div className="p-3 border-2 border-solid border-stone-500/40 bg-zinc-200/60 dark:bg-zinc-700/30">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                Created
              </p>
              <p className="text-sm font-semibold text-zinc-900 dark:text-white mt-2">
                {timeAgo(market.created_at) || "—"}
              </p>
            </div>
            <div className="p-3 border-2 border-solid border-stone-500/40 bg-zinc-200/60 dark:bg-zinc-700/30">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                {isResolved ? "Resolved" : "Closes"}
              </p>
              <p className="text-sm font-semibold text-zinc-900 dark:text-white mt-2">
                {isResolved
                  ? timeAgo(market.resolved_at) || "—"
                  : new Date(market.closes_at * 1000).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })}
              </p>
            </div>
          </div>

          {/* Probability distribution */}
          <div className="p-4 border-2 border-solid border-stone-500/40 bg-zinc-200/60 dark:bg-zinc-700/30 mb-6">
            <h3 className="text-xs font-semibold font-pixel text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-3">
              Market Distribution
            </h3>
            <ProbabilityBar
              outcomes={market.outcomes}
              totalBet={market.total_bet}
              winningOutcome={market.winning_outcome}
              status={market.status}
            />
          </div>
        </div>

        {/* ==================== MARKET RESULT (RESOLVED) ==================== */}
        {isResolved && (
          <div className="p-6 border-t-4 border-dashed border-stone-500/40">
            <div className="flex items-center gap-2 mb-4">
              <span className="text-2xl">🏆</span>
              <h2 className="font-pixel text-lg text-zinc-900 dark:text-white">
                MARKET RESULT
              </h2>
            </div>
            <p className="mb-4 text-zinc-600 dark:text-zinc-300">
              Winning Outcome:{" "}
              <span className="font-bold text-emerald-700 dark:text-emerald-400">
                {winningOutcome}
              </span>
            </p>

            {/* Outcome visual with WINNER / LOST */}
            <div className="grid grid-cols-2 gap-2 mb-5">
              {market.outcomes.map((outcome, i) => {
                const won = i === market.winning_outcome;
                return (
                  <div
                    key={i}
                    className={`p-4 border-2 text-center ${
                      won
                        ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/20"
                        : "border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800/60 opacity-60"
                    }`}
                  >
                    <p className="font-pixel text-sm text-zinc-800 dark:text-zinc-100 mb-1">
                      {outcome}
                    </p>
                    {won ? (
                      <span className="inline-flex items-center gap-1 text-sm font-bold text-emerald-700 dark:text-emerald-400">
                        🏆 WINNER
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-sm font-medium text-zinc-400">
                        ❌ LOST
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Resolution stats */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <PoolStat label="Total Market Pool" value={formatXlm(market.total_bet)} />
              <PoolStat label="Winning Pool" value={formatXlm(market.winning_pool)} />
              <div className="p-3 border-2 border-solid border-stone-500/40 bg-zinc-200/60 dark:bg-zinc-700/30">
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  Resolved
                </p>
                <p className="text-sm font-semibold text-zinc-900 dark:text-white mt-2">
                  {market.resolved_at
                    ? new Date(market.resolved_at * 1000).toLocaleString()
                    : "—"}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ==================== BETTING CLOSED (CLOSED, not resolved) ==================== */}
        {isClosed && (
          <div className="p-6 border-t-4 border-dashed border-stone-500/40">
            <div className="p-4 mb-5 text-center border-2 border-dashed border-amber-400 bg-amber-50 dark:bg-amber-950/20">
              <p className="text-2xl mb-1">🔒</p>
              <p className="font-pixel text-amber-800 dark:text-amber-300">
                BETTING CLOSED
              </p>
              <p className="mt-1 text-sm text-amber-700 dark:text-amber-400/80">
                Waiting for market result...
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {market.outcomes.map((outcome, i) => (
                <div
                  key={i}
                  className="p-3 border-2 border-solid border-stone-500/40 bg-zinc-200/60 dark:bg-zinc-700/30 text-center"
                >
                  <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                    {outcome} Pool
                  </p>
                  <p className="text-lg font-bold text-zinc-900 dark:text-white mt-1">
                    {formatXlm(pools[i] ?? 0)}{" "}
                    <span className="text-sm font-normal text-zinc-500">XLM</span>
                  </p>
                </div>
              ))}
              <PoolStat label="Total Market Pool" value={formatXlm(market.total_bet)} />
            </div>
          </div>
        )}

        {/* ==================== OPEN: betting ==================== */}
        {market.status === "Open" && userAddress && (
          <div className="border-t-4 border-dashed border-stone-500/40">
            <div className="flex">
              <button
                onClick={() => setActiveTab("bet")}
                className={`flex-1 px-4 py-3 text-sm font-medium transition-colors ${
                  activeTab === "bet"
                    ? "text-emerald-700 dark:text-emerald-400 border-b-4 border-emerald-600 dark:border-emerald-400"
                    : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                }`}
              >
                Place Bet
              </button>
              <button
                onClick={() => setActiveTab("info")}
                className={`flex-1 px-4 py-3 text-sm font-medium transition-colors ${
                  activeTab === "info"
                    ? "text-emerald-700 dark:text-emerald-400 border-b-4 border-emerald-600 dark:border-emerald-400"
                    : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                }`}
              >
                Market Info
              </button>
            </div>

            {activeTab === "bet" && (
              <div className="p-6">
                <p className="mb-4 text-sm text-zinc-500 dark:text-zinc-400">
                  Closing:{" "}
                  <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                    {new Date(market.closes_at * 1000).toLocaleString()}
                  </span>
                </p>

                {userBet ? (
                  /* ---------------- USER ALREADY HAS A POSITION ---------------- */
                  <div>
                    {/* Your Position */}
                    <div className="mb-4 p-4 border-[3px] border-dashed border-emerald-400 bg-emerald-50 dark:bg-emerald-950/20">
                      <p className="text-xs font-pixel text-emerald-700 dark:text-emerald-300 uppercase tracking-wider mb-2">
                        Your Position
                      </p>
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-base font-bold text-emerald-800 dark:text-emerald-200">
                            {market.outcomes[userBet.outcome] || `Outcome ${userBet.outcome}`}
                          </p>
                          <p className="text-xs text-emerald-700/70 dark:text-emerald-300/70">
                            Total Invested
                          </p>
                        </div>
                        <p className="text-2xl font-bold text-emerald-800 dark:text-emerald-200">
                          {formatXlm(userBet.amount)}{" "}
                          <span className="text-sm font-normal">XLM</span>
                        </p>
                      </div>
                    </div>

                    {/* ADD TO BET */}
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                        Add to your{" "}
                        <span className="font-semibold">
                          {market.outcomes[userBet.outcome] || `Outcome ${userBet.outcome}`}
                        </span>{" "}
                        bet
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          value={betAmount}
                          onChange={(e) => setBetAmount(e.target.value)}
                          placeholder="0.00"
                          min="0"
                          step="0.1"
                          className="w-full px-4 py-3 pr-12 bg-white dark:bg-zinc-700/50 text-lg font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                        />
                        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-medium text-zinc-400">
                          XLM
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {[1, 5, 10].map((amount) => (
                          <button
                            key={amount}
                            onClick={() => setBetAmount(amount.toString())}
                            className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                              betAmount === amount.toString()
                                ? "mc-btn mc-gold"
                                : "bg-zinc-200 dark:bg-zinc-700/50 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-300 dark:hover:bg-zinc-600"
                            }`}
                          >
                            Add {amount} XLM
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      onClick={handlePlaceBet}
                      disabled={!betAmount || txState.status === "loading"}
                      className="w-full py-3 mc-btn mc-green text-white font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {txState.status === "loading" ? (
                        <span className="inline-flex items-center gap-2">
                          <svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                          </svg>
                          Signing...
                        </span>
                      ) : (
                        `Add ${betAmount ? `${betAmount} XLM` : ""} to Your ${
                          market.outcomes[userBet.outcome] || ""
                        } Bet`
                      )}
                    </button>
                  </div>
                ) : (
                  /* ---------------- FRESH BET (no position yet) ---------------- */
                  <div>
                    {/* Outcome selection */}
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                        Select Outcome
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {market.outcomes.map((outcome, i) => (
                          <button
                            key={i}
                            onClick={() => setSelectedOutcome(i)}
                            disabled={market.status !== "Open"}
                            className={`p-3 text-sm font-pixel transition-all ${
                              selectedOutcome === i
                                ? "mc-btn mc-green text-white"
                                : "mc-btn mc-stone text-white hover:brightness-125"
                            } disabled:opacity-50 disabled:cursor-not-allowed`}
                          >
                            {outcome}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Bet amount */}
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                        Amount (XLM)
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          value={betAmount}
                          onChange={(e) => setBetAmount(e.target.value)}
                          placeholder="0.00"
                          min="0"
                          step="0.1"
                          className="w-full px-4 py-3 pr-12 bg-white dark:bg-zinc-700/50 text-lg font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all"
                        />
                        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-medium text-zinc-400">
                          XLM
                        </span>
                      </div>

                      {/* Quick amounts */}
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {QUICK_AMOUNTS.map((amount) => (
                          <button
                            key={amount}
                            onClick={() => setBetAmount(amount.toString())}
                            className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                              betAmount === amount.toString()
                                ? "mc-btn mc-gold"
                                : "bg-zinc-200 dark:bg-zinc-700/50 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-300 dark:hover:bg-zinc-600"
                            }`}
                          >
                            {amount} XLM
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Bet button */}
                    <button
                      onClick={handlePlaceBet}
                      disabled={
                        selectedOutcome === null ||
                        !betAmount ||
                        txState.status === "loading"
                      }
                      className="w-full py-3 mc-btn mc-green text-white font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {txState.status === "loading" ? (
                        <span className="inline-flex items-center gap-2">
                          <svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                          </svg>
                          Signing...
                        </span>
                      ) : (
                        `Place Bet${betAmount ? `: ${betAmount} XLM` : ""}`
                      )}
                    </button>
                  </div>
                )}

                {txState.status === "error" && (
                  <p className="mt-3 text-sm text-red-500 text-center">
                    {txState.error}
                  </p>
                )}
              </div>
            )}

            {activeTab === "info" && (
              <div className="p-6 space-y-3 text-sm">
                <InfoRow label="Creator" value={formatAddress(market.creator)} />
                <InfoRow label="Created" value={new Date(market.created_at * 1000).toLocaleString()} />
                <InfoRow
                  label="Closes"
                  value={new Date(market.closes_at * 1000).toLocaleString()}
                />
                <InfoRow label="Market ID" value={`#${market.id}`} />
              </div>
            )}
          </div>
        )}

        {/* ==================== CONNECTED USER BET RESULT ==================== */}
        {isResolved && userBet && userBetResult && (
          <div className="p-6 border-t-4 border-dashed border-stone-500/40">
            <h3 className="font-pixel text-sm text-zinc-900 dark:text-white mb-3">
              YOUR BET
            </h3>
            <div className="space-y-1 text-sm mb-4">
              <p className="text-zinc-600 dark:text-zinc-300">
                Selected Outcome:{" "}
                <span className="font-semibold text-zinc-900 dark:text-white">
                  {market.outcomes[userBet.outcome] || `Outcome ${userBet.outcome}`}
                </span>
              </p>
              <p className="text-zinc-600 dark:text-zinc-300">
                Bet Amount:{" "}
                <span className="font-semibold text-zinc-900 dark:text-white">
                  {formatXlm(userBet.amount)} XLM
                </span>
              </p>

              <div className="mt-3">
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-1">
                  Result
                </p>
                {userBetResult.isWinner ? (
                  <p className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                    WIN <span className="text-lg">🎉</span>
                  </p>
                ) : (
                  <p className="inline-flex items-center gap-1 font-bold text-rose-600 dark:text-rose-400">
                    LOSS <span className="text-lg">❌</span>
                  </p>
                )}
              </div>
            </div>

            {userBetResult.isWinner ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-zinc-600 dark:text-zinc-300">Estimated Payout</span>
                  <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                    {formatXlm(userBetResult.estimatedPayout)} XLM
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-zinc-600 dark:text-zinc-300">Payout Status</span>
                  <PayoutStatusBadge status={userBetResult.payoutStatus} />
                </div>

                {userBetResult.payoutStatus === "PENDING" && (
                  <div className="p-3 mt-3 border-2 border-dashed border-emerald-300 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/20 text-sm text-emerald-800 dark:text-emerald-200">
                    Your payout will be sent automatically shortly. You can also claim it
                    manually below. This happens only once — double payouts are impossible.
                    <button
                      onClick={handleClaimWinnings}
                      disabled={txState.status === "loading"}
                      className="mt-3 w-full py-2.5 mc-btn mc-green text-white font-semibold disabled:opacity-50"
                    >
                      {txState.status === "loading" ? (
                        <span className="inline-flex items-center gap-2">
                          <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                          </svg>
                          Claiming...
                        </span>
                      ) : (
                        "Claim Payout"
                      )}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-3 border-2 border-solid border-stone-500/40 bg-zinc-200/60 dark:bg-zinc-700/30">
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  ❌ Better luck next time
                </p>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">
                  Payout: <span className="font-semibold">0 XLM</span>
                </p>
              </div>
            )}
          </div>
        )}

        {/* Open market without wallet */}
        {market.status === "Open" && !userAddress && (
          <div className="p-6 border-t-4 border-dashed border-stone-500/40 text-center">
            <p className="text-sm font-medium text-zinc-600 dark:text-zinc-300">
              Connect your wallet to place a bet on this market
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export function PayoutStatusBadge({ status }: { status: string }) {
  switch (status) {
    case "PAID":
      return (
        <span
          className="px-2 py-0.5 text-xs font-medium mc-green"
          style={{ color: "#fff", boxShadow: "inset 0 2px 0 0 #f0e6d2, inset 2px 0 0 0 #f0e6d2, inset 0 -2px 0 0 #4a3d2c, inset -2px 0 0 0 #4a3d2c" }}
        >
          PAID
        </span>
      );
    case "PROCESSING":
      return (
        <span
          className="px-2 py-0.5 text-xs font-medium mc-gold"
          style={{ color: "#fff", boxShadow: "inset 0 2px 0 0 #f0e6d2, inset 2px 0 0 0 #f0e6d2, inset 0 -2px 0 0 #4a3d2c, inset -2px 0 0 0 #4a3d2c" }}
        >
          PROCESSING
        </span>
      );
    case "FAILED":
      return (
        <span
          className="px-2 py-0.5 text-xs font-medium mc-dirt"
          style={{ color: "#fff", boxShadow: "inset 0 2px 0 0 #f0e6d2, inset 2px 0 0 0 #f0e6d2, inset 0 -2px 0 0 #4a3d2c, inset -2px 0 0 0 #4a3d2c" }}
        >
          FAILED
        </span>
      );
    case "PENDING":
    default:
      return (
        <span
          className="px-2 py-0.5 text-xs font-medium mc-stone"
          style={{ color: "#fff", boxShadow: "inset 0 2px 0 0 #f0e6d2, inset 2px 0 0 0 #f0e6d2, inset 0 -2px 0 0 #4a3d2c, inset -2px 0 0 0 #4a3d2c" }}
        >
          PENDING
        </span>
      );
  }
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-zinc-100 dark:border-zinc-700/50 last:border-0">
      <span className="text-zinc-500 dark:text-zinc-400">{label}</span>
      <span className="font-medium text-zinc-900 dark:text-white">{value}</span>
    </div>
  );
}
