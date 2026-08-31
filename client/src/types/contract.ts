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
