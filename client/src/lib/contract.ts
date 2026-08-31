import { Client as ContractClient } from "contract";
import type { Market, Bet, Config } from "@/types/contract";

// Create a singleton client using the generated bindings
let clientInstance: ContractClient | null = null;

export function getContractClient(): ContractClient {
  if (!clientInstance) {
    clientInstance = new ContractClient({
      contractId: process.env.NEXT_PUBLIC_CONTRACT_ADDRESS || "",
      rpcUrl: process.env.NEXT_PUBLIC_RPC_URL || "https://soroban-testnet.stellar.org",
      networkPassphrase: "Test SDF Network ; September 2015",
    });
  }
  return clientInstance;
}

// ── Read-only helpers ──────────────────────────────────────────────

export async function fetchMarkets(): Promise<Market[]> {
  const client = getContractClient();
  const tx = await client.get_markets();
  return tx.result.map((m) => ({
    id: m.id,
    question: m.question,
    description: m.description,
    creator: m.creator,
    created_at: Number(m.created_at),
    closes_at: Number(m.closes_at),
    resolved_at: Number(m.resolved_at),
    status: m.status.tag,
    winning_outcome: m.winning_outcome,
    total_bet: Number(m.total_bet),
    outcomes: m.outcomes.map(String),
  }));
}

export async function fetchMarket(marketId: number): Promise<Market> {
  const client = getContractClient();
  const tx = await client.get_market({ market_id: marketId });
  const m = tx.result;
  return {
    id: m.id,
    question: m.question,
    description: m.description,
    creator: m.creator,
    created_at: Number(m.created_at),
    closes_at: Number(m.closes_at),
    resolved_at: Number(m.resolved_at),
    status: m.status.tag,
    winning_outcome: m.winning_outcome,
    total_bet: Number(m.total_bet),
    outcomes: m.outcomes.map(String),
  };
}

export async function fetchUserBet(user: string, marketId: number): Promise<Bet | null> {
  try {
    const client = getContractClient();
    const tx = await client.get_user_bet({ user, market_id: marketId });
    const b = tx.result;
    return {
      user: b.user,
      market_id: b.market_id,
      outcome: b.outcome,
      amount: Number(b.amount),
    };
  } catch {
    return null;
  }
}

export async function fetchMarketBets(marketId: number): Promise<Bet[]> {
  try {
    const client = getContractClient();
    const tx = await client.get_market_bets({ market_id: marketId });
    return tx.result.map((b) => ({
      user: b.user,
      market_id: b.market_id,
      outcome: b.outcome,
      amount: Number(b.amount),
    }));
  } catch {
    return [];
  }
}

export async function fetchConfig(): Promise<Config> {
  const client = getContractClient();
  const tx = await client.get_config();
  const c = tx.result;
  return {
    platform_fee_bps: c.platform_fee_bps,
    min_bet: Number(c.min_bet),
    max_bet: Number(c.max_bet),
    bet_cooldown_secs: Number(c.bet_cooldown_secs),
  };
}

export async function fetchPaused(): Promise<boolean> {
  const client = getContractClient();
  const tx = await client.get_paused();
  return tx.result;
}

// ── Admin config ───────────────────────────────────────────────────

export async function fetchAdmin(): Promise<string> {
  const client = getContractClient();
  const tx = await client.get_admin();
  return tx.result;
}

export async function fetchOracle(): Promise<string> {
  const client = getContractClient();
  const tx = await client.get_oracle();
  return tx.result;
}

export async function fetchFeeCollector(): Promise<string | null> {
  try {
    const client = getContractClient();
    const tx = await client.get_fee_collector();
    return tx.result ?? null;
  } catch {
    return null;
  }
}

export async function fetchOracleContract(): Promise<string | null> {
  try {
    const client = getContractClient();
    const tx = await client.get_oracle_contract();
    return tx.result ?? null;
  } catch {
    return null;
  }
}
