import type { Market, Bet, PayoutStatus, Portfolio, UserBetResult } from "@/types/contract";
import { computePayout } from "@/lib/utils";

/**
 * Build the full result for a single user bet against its market.
 *
 * Pure function over public contract data (market, bet, claimed flag). Payouts
 * use the exact integer formula the contract uses. No secrets, no RPC.
 */
export function buildUserBetResult(
  market: Market,
  bet: Bet,
  isClaimed: boolean,
  feeBps = 0
): UserBetResult {
  const isResolved = market.status === "Resolved";
  const isWinner = isResolved && bet.outcome === market.winning_outcome;
  const estimatedPayout = isWinner
    ? computePayout(market.total_bet, market.winning_pool, bet.amount, feeBps)
    : 0;

  let payoutStatus: PayoutStatus = "NONE";
  if (isResolved) {
    if (isWinner) {
      payoutStatus = isClaimed ? "PAID" : "PENDING";
    } else {
      // Losers never receive a payout; no claim state to report.
      payoutStatus = "NONE";
    }
  }

  return {
    market,
    bet,
    isWinner,
    estimatedPayout,
    payoutStatus,
  };
}

/**
 * Aggregate portfolio for a user from a list of resolved user-bet results.
 * All numbers derived from on-chain/market/bet data — never faked.
 */
export function computePortfolio(results: UserBetResult[]): Portfolio {
  let totalWagered = 0;
  let activeLocked = 0;
  let totalPayouts = 0;
  let activeMarkets = 0;
  let pendingMarkets = 0;
  let wonMarkets = 0;
  let lostMarkets = 0;

  for (const r of results) {
    totalWagered += r.bet.amount || 0;

    if (r.market.status === "Open") {
      activeLocked += r.bet.amount || 0;
      activeMarkets += 1;
    } else if (r.market.status === "Closed") {
      // CLOSED but not RESOLVED: wagered amount is still locked.
      activeLocked += r.bet.amount || 0;
      pendingMarkets += 1;
    } else if (r.market.status === "Resolved") {
      if (r.isWinner) {
        wonMarkets += 1;
        if (r.payoutStatus === "PAID") {
          totalPayouts += r.estimatedPayout || 0;
        }
      } else {
        lostMarkets += 1;
      }
    }
  }

  return {
    totalWagered,
    activeLocked,
    totalPayouts,
    netProfitLoss: totalPayouts - totalWagered,
    activeMarkets,
    pendingMarkets,
    wonMarkets,
    lostMarkets,
    totalMarketsParticipated: results.length,
  };
}
