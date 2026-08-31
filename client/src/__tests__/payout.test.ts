import { describe, it, expect } from "bun:test";
import { computePayout, formatXlm, toStroops } from "@/lib/utils";
import { buildUserBetResult, computePortfolio } from "@/lib/payout";
import type { Market, Bet } from "@/types/contract";

function makeMarket(overrides: Partial<Market> = {}): Market {
  return {
    id: 1,
    question: "Will X happen?",
    description: "desc",
    creator: "GBX",
    created_at: 100,
    closes_at: 200,
    resolved_at: 300,
    status: "Open",
    winning_outcome: 0,
    total_bet: 0,
    winning_pool: 0,
    outcomes: ["Yes", "No"],
    ...overrides,
  };
}

function makeBet(overrides: Partial<Bet> = {}): Bet {
  return {
    user: "GBX",
    market_id: 1,
    outcome: 0,
    amount: 0,
    ...overrides,
  };
}

describe("formatXlm / toStroops", () => {
  it("never returns NaN for undefined/null/garbage input", () => {
    expect(formatXlm(undefined)).toBe("0.00");
    expect(formatXlm(null)).toBe("0.00");
    expect(formatXlm("garbage")).toBe("0.00");
    expect(formatXlm({})).toBe("0.00");
    expect(toStroops(undefined)).toBe(0);
    expect(toStroops(-5)).toBe(0);
  });

  it("converts stroops to XLM with 7-decimal base", () => {
    // 25,000,000 stroops = 2.5 XLM
    expect(formatXlm(25_000_000, 2)).toBe("2.50");
    expect(formatXlm(10_000_000, 2)).toBe("1.00");
  });
});

describe("computePayout", () => {
  it("uses the exact integer contract formula (with fee)", () => {
    // total_bet = 100 XLM = 1_000_000_000 stroops, fee_bps = 500 (5%)
    // pool = 1_000_000_000 - floor(1_000_000_000*500/10000) = 950_000_000
    // payout = floor(950_000_000 * 200_000_000 / 1_000_000_000) = 190_000_000
    const total = 1_000_000_000;
    const amount = 200_000_000;
    const winningPool = 1_000_000_000;
    expect(computePayout(total, winningPool, amount, 500)).toBe(190_000_000);
  });

  it("returns 0 when pool or amount is 0", () => {
    expect(computePayout(100, 0, 50)).toBe(0);
    expect(computePayout(100, 50, 0)).toBe(0);
  });
});

describe("buildUserBetResult", () => {
  it("marks a resolved winner with PENDING payout until claimed", () => {
    const market = makeMarket({
      status: "Resolved",
      winning_outcome: 1,
      total_bet: 1_000_000_000,
      winning_pool: 500_000_000,
      resolved_at: 300,
    });
    const bet = makeBet({ outcome: 1, amount: 250_000_000 });
    const res = buildUserBetResult(market, bet, false, 0);
    expect(res.isWinner).toBe(true);
    expect(res.payoutStatus).toBe("PENDING");
    expect(res.estimatedPayout).toBeGreaterThan(0);
  });

  it("marks a resolved winner as PAID once claimed", () => {
    const market = makeMarket({
      status: "Resolved",
      winning_outcome: 1,
      total_bet: 1_000_000_000,
      winning_pool: 500_000_000,
      resolved_at: 300,
    });
    const bet = makeBet({ outcome: 1, amount: 250_000_000 });
    const res = buildUserBetResult(market, bet, true, 0);
    expect(res.isWinner).toBe(true);
    expect(res.payoutStatus).toBe("PAID");
  });

  it("marks a resolved loser with NONE payout", () => {
    const market = makeMarket({
      status: "Resolved",
      winning_outcome: 0,
      total_bet: 1_000_000_000,
      winning_pool: 900_000_000,
      resolved_at: 300,
    });
    const bet = makeBet({ outcome: 1, amount: 250_000_000 });
    const res = buildUserBetResult(market, bet, false, 0);
    expect(res.isWinner).toBe(false);
    expect(res.payoutStatus).toBe("NONE");
    expect(res.estimatedPayout).toBe(0);
  });

  it("does not declare a winner before resolution", () => {
    const market = makeMarket({ status: "Closed", winning_outcome: 0 });
    const bet = makeBet({ outcome: 0, amount: 100 });
    const res = buildUserBetResult(market, bet, false, 0);
    expect(res.isWinner).toBe(false);
    expect(res.payoutStatus).toBe("NONE");
  });
});

describe("computePortfolio", () => {
  it("aggregates wagers, locked, payouts, and net profit/loss", () => {
    const open = makeMarket({ id: 1, status: "Open" });
    const pending = makeMarket({ id: 2, status: "Closed" });
    const wonPaid = makeMarket({
      id: 3,
      status: "Resolved",
      winning_outcome: 1,
      total_bet: 1_000_000_000,
      winning_pool: 1_000_000_000,
      resolved_at: 300,
    });
    const wonPending = makeMarket({
      id: 4,
      status: "Resolved",
      winning_outcome: 0,
      total_bet: 500_000_000,
      winning_pool: 500_000_000,
      resolved_at: 400,
    });
    const lost = makeMarket({
      id: 5,
      status: "Resolved",
      winning_outcome: 0,
      total_bet: 1_000_000_000,
      winning_pool: 800_000_000,
      resolved_at: 500,
    });

    const results = [
      buildUserBetResult(open, makeBet({ market_id: 1, amount: 1_000_000 }), false, 0),
      buildUserBetResult(pending, makeBet({ market_id: 2, amount: 2_000_000 }), false, 0),
      buildUserBetResult(
        wonPaid,
        makeBet({ market_id: 3, outcome: 1, amount: 3_000_000 }),
        true,
        0
      ),
      buildUserBetResult(
        wonPending,
        makeBet({ market_id: 4, outcome: 0, amount: 4_000_000 }),
        false,
        0
      ),
      buildUserBetResult(
        lost,
        makeBet({ market_id: 5, outcome: 1, amount: 1_000_000 }),
        false,
        0
      ),
    ];

    const p = computePortfolio(results);
    // wagers: 1 + 2 + 3 + 4 + 1 = 11_000_000
    expect(p.totalWagered).toBe(11_000_000);
    // locked: only OPEN (1) + CLOSED (2) = 3_000_000
    expect(p.activeLocked).toBe(3_000_000);
    // payouts: only the PAID winner (3_000_000)
    expect(p.totalPayouts).toBe(3_000_000);
    // net = payouts - wagers = 3 - 11 = -8_000_000 (a loss)
    expect(p.netProfitLoss).toBe(-8_000_000);

    expect(p.activeMarkets).toBe(1);
    expect(p.pendingMarkets).toBe(1);
    expect(p.wonMarkets).toBe(2);
    expect(p.lostMarkets).toBe(1);
    expect(p.totalMarketsParticipated).toBe(5);
  });

  it("returns all zeros for an empty portfolio", () => {
    const p = computePortfolio([]);
    expect(p.totalWagered).toBe(0);
    expect(p.activeLocked).toBe(0);
    expect(p.totalPayouts).toBe(0);
    expect(p.netProfitLoss).toBe(0);
    expect(p.totalMarketsParticipated).toBe(0);
  });
});
