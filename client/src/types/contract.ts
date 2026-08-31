// Market types
export type MarketStatus = "Open" | "Closed" | "Resolved";

export interface Market {
  id: number;
  question: string;
  description: string;
  creator: string;
  created_at: number;
  closes_at: number;
  resolved_at: number;
  status: MarketStatus;
  winning_outcome: number;
  total_bet: number;
  winning_pool: number; // pre-computed pool of the winning outcome (stroops)
  outcomes: string[];
}

export interface Bet {
  user: string;
  market_id: number;
  outcome: number;
  amount: number;
}

export interface Config {
  platform_fee_bps: number;
  min_bet: number;
  max_bet: number;
  bet_cooldown_secs: number;
}

// Payout lifecycle of a winner once a market is resolved.
export type PayoutStatus = "PENDING" | "PROCESSING" | "PAID" | "FAILED" | "NONE";

// A user's bet + computed result for a single market (frontend-derived from
// public contract data; payouts use the same integer formula as the contract).
export interface UserBetResult {
  market: Market;
  bet: Bet;
  isWinner: boolean; // resolved + bet outcome == winning outcome
  estimatedPayout: number; // stroops, 0 if loser or not resolved
  payoutStatus: PayoutStatus;
}

// Aggregated "My Portfolio" numbers, all derived from on-chain data.
export interface Portfolio {
  totalWagered: number; // sum of all user bet amounts (stroops)
  activeLocked: number; // wagered in OPEN or CLOSED-not-resolved markets (stroops)
  totalPayouts: number; // sum of payouts for markets the user has been paid on (stroops)
  netProfitLoss: number; // totalPayouts - totalWagered (stroops)
  activeMarkets: number; // markets participated in that are OPEN
  pendingMarkets: number; // markets participated in that are CLOSED (awaiting result)
  wonMarkets: number; // resolved markets the user won (paid or pending)
  lostMarkets: number; // resolved markets the user lost
  totalMarketsParticipated: number;
}

// UI State types
export type LoadingState = "idle" | "loading" | "success" | "error";

export interface TransactionState {
  status: LoadingState;
  hash?: string;
  error?: string;
}

// Event types
export interface ContractEvent {
  type: string;
  timestamp: number;
  data: unknown;
}

// Enhanced filter/sort types
export type SortOption = "newest" | "oldest" | "volume" | "closes_soon";

export interface MarketFilters {
  search: string;
  status: MarketStatus | "All";
  sort: SortOption;
}

// Stats type
export interface MarketStats {
  totalMarkets: number;
  openMarkets: number;
  totalVolume: number;
  resolvedMarkets: number;
}

// Toast types
export type ToastType = "success" | "error" | "info" | "warning";

export interface Toast {
  id: string;
  type: ToastType;
  message: string;
  timestamp: number;
}
