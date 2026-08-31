"use client";

import { useState } from "react";
import {
  useMarket,
  useUserBet,
  useTransaction,
  placeBetTx,
  claimWinningsTx,
} from "@/hooks/contract";
import { ProbabilityBar } from "./ProbabilityBar";
import { useToast } from "./Toast";
import { formatAddress } from "@/lib/wallet";

interface MarketDetailProps {
  marketId: number;
  userAddress: string | null;
  onBack: () => void;
}

function formatAmount(amount: number): string {
  return (amount / 10_000_000).toFixed(2);
}

function timeAgo(ts: number): string {
  if (ts === 0) return "";
  const seconds = Math.floor(Date.now() / 1000) - ts;
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

const QUICK_AMOUNTS = [1, 5, 10, 25, 50, 100];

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
    if (!userAddress || selectedOutcome === null || !betAmount) return;

    try {
      const xdr = await placeBetTx(
        userAddress,
        marketId,
        selectedOutcome,
        parseFloat(betAmount) * 10_000_000
      );
      await execute(xdr);
      addToast("success", `Bet placed: ${betAmount} XLM on ${market.outcomes[selectedOutcome]}`);
      reset();
      setBetAmount("");
      setSelectedOutcome(null);
      refetchMarket(); // refresh the pool size / distribution
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Bet failed";
      addToast("error", msg);
    }
  };

  const handleClaimWinnings = async () => {
    if (!userAddress) return;

    try {
      const xdr = await claimWinningsTx(userAddress, marketId);
      await execute(xdr);
      addToast("success", "Winnings claimed successfully!");
      reset();
      refetchMarket();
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
            <div className="p-3 border-2 border-solid border-stone-500/40 bg-zinc-200/60 dark:bg-zinc-700/30">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                Total Pool
              </p>
              <p className="text-lg font-bold text-zinc-900 dark:text-white mt-1">
                {formatAmount(market.total_bet)} <span className="text-sm font-normal text-zinc-500">XLM</span>
              </p>
            </div>
            <div className="p-3 border-2 border-solid border-stone-500/40 bg-zinc-200/60 dark:bg-zinc-700/30">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                Outcomes
              </p>
              <p className="text-lg font-bold text-zinc-900 dark:text-white mt-1">
                {market.outcomes.length}
              </p>
            </div>
            <div className="p-3 border-2 border-solid border-stone-500/40 bg-zinc-200/60 dark:bg-zinc-700/30">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                Created
              </p>
              <p className="text-sm font-semibold text-zinc-900 dark:text-white mt-2">
                {timeAgo(market.created_at)}
              </p>
            </div>
            <div className="p-3 border-2 border-solid border-stone-500/40 bg-zinc-200/60 dark:bg-zinc-700/30">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                {market.status === "Resolved" ? "Resolved" : "Closes"}
              </p>
              <p className="text-sm font-semibold text-zinc-900 dark:text-white mt-2">
                {market.status === "Resolved"
                  ? timeAgo(market.resolved_at)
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

        {/* Tabs for betting / info */}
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

                {txState.status === "error" && (
                  <p className="mt-3 text-sm text-red-500 text-center">
                    {txState.error}
                  </p>
                )}

                {/* Your current bet */}
                {userBet && (
                  <div className="mt-4 p-3 border-2 border-dashed border-emerald-400 bg-emerald-50 dark:bg-emerald-950/20">
                    <p className="text-sm text-emerald-800 dark:text-emerald-200">
                      Your bet:{" "}
                      <span className="font-semibold">
                        {formatAmount(userBet.amount)} XLM
                      </span>{" "}
                      on{" "}
                      <span className="font-semibold">
                        {market.outcomes[userBet.outcome] || `Outcome ${userBet.outcome}`}
                      </span>
                    </p>
                  </div>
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

        {/* Claim winnings for resolved markets */}
        {market.status === "Resolved" && userBet && userBet.outcome === market.winning_outcome && (
          <div className="p-6 border-t-4 border-dashed border-stone-500/40">
            <div className="p-4 bg-emerald-50 dark:bg-emerald-950/20 border-2 border-dashed border-emerald-300 dark:border-emerald-800/60">
              <div className="flex items-center gap-3 mb-3">
                <div className="p-2 rounded-full bg-emerald-100 dark:bg-emerald-900/40">
                  <svg className="w-6 h-6 text-emerald-600 dark:text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
                  </svg>
                </div>
                <div>
                  <h3 className="font-semibold text-emerald-800 dark:text-emerald-200">
                    You won!
                  </h3>
                  <p className="text-sm text-emerald-600 dark:text-emerald-400">
                    Your prediction on &quot;{market.outcomes[market.winning_outcome]}&quot; was correct
                  </p>
                </div>
              </div>
              <button
                onClick={handleClaimWinnings}
                disabled={txState.status === "loading"}
                className="w-full py-3 mc-btn mc-green text-white font-semibold disabled:opacity-50"
              >
                {txState.status === "loading" ? (
                  <span className="inline-flex items-center gap-2">
                    <svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Claiming...
                  </span>
                ) : (
                  "Claim Winnings"
                )}
              </button>
            </div>
          </div>
        )}

        {/* Resolved but lost */}
        {market.status === "Resolved" && userBet && userBet.outcome !== market.winning_outcome && (
          <div className="p-6 border-t-4 border-dashed border-stone-500/40">
            <div className="p-4 border-2 border-solid border-stone-500/40 bg-zinc-200/60 dark:bg-zinc-700/30 text-center">
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                The winning outcome was{" "}
                <span className="font-semibold text-zinc-900 dark:text-white">
                  {market.outcomes[market.winning_outcome]}
                </span>
                . Your bet on &quot;{market.outcomes[userBet.outcome]}&quot; did not win.
              </p>
            </div>
          </div>
        )}

        {/* No wallet connected */}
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

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-zinc-100 dark:border-zinc-700/50 last:border-0">
      <span className="text-zinc-500 dark:text-zinc-400">{label}</span>
      <span className="font-medium text-zinc-900 dark:text-white">{value}</span>
    </div>
  );
}
