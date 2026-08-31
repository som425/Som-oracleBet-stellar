import { Account, Contract, rpc, StrKey, TransactionBuilder, nativeToScVal, scValToNative } from "@stellar/stellar-sdk";
import { Client as ContractClient } from "contract";
import type { Market, Bet, Config } from "@/types/contract";
import { CONTRACT_ADDRESS } from "@/lib/config";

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

// Read the winning-pool field defensively. `winning_pool` exists in the UPDATED
// contract source but the current generated bindings (from the old deployed
// contract) do not include it in the Market type. After redeployment +
// rebinding, the typed field will be available; until then it safely falls back.
function readWinningPool(m: { winning_pool?: unknown }): number {
  const v = m.winning_pool;
  const n = typeof v === "number" ? v : typeof v === "bigint" ? Number(v) : Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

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
    winning_pool: readWinningPool(m as { winning_pool?: unknown }),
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
    winning_pool: readWinningPool(m as { winning_pool?: unknown }),
    outcomes: m.outcomes.map(String),
  };
}

export async function fetchUserBet(user: string, marketId: number): Promise<Bet | null> {
  try {
    const client = getContractClient();
    const tx = await client.get_user_bet({ user, market_id: marketId });
    const b = tx.result as
      | { user: string; market_id: number; outcome: number; amount: bigint }
      | { error?: unknown };
    // When the user has no bet, the contract panics with InvalidMarket and the
    // binding surfaces the error as a result object ({"error":{...}}) rather than
    // throwing. Treat that, or any missing-field result, as "no bet" -> null.
    if (
      !b ||
      "error" in b ||
      typeof (b as { user?: unknown }).user !== "string"
    ) {
      return null;
    }
    return {
      user: (b as { user: string }).user,
      market_id: (b as { market_id: number }).market_id,
      outcome: (b as { outcome: number }).outcome,
      amount: Number((b as { amount: bigint }).amount),
    };
  } catch {
    return null;
  }
}

/**
 * Read boolean flag for whether a user has been paid on a resolved market.
 * `get_is_claimed` is a NEW getter added in Phase 3 and is NOT yet present in the
 * generated bindings (which were produced against the old deployed contract), so it
 * is called via a manual read. After the updated contract is deployed you can
 * regenerate the bindings and switch `fetchIsClaimed` to the typed client:
 *   const tx = await getContractClient().get_is_claimed({ user, market_id });
 */
export async function fetchIsClaimed(user: string, marketId: number): Promise<boolean> {
  if (!CONTRACT_ADDRESS) return false;
  try {
    const server = new rpc.Server(getRpcUrl());
    const contract = new Contract(CONTRACT_ADDRESS);
    const source = new Account(
      StrKey.encodeEd25519PublicKey(new Uint8Array(32)),
      "0"
    );
    const tx = new TransactionBuilder(source, {
      fee: "100",
      networkPassphrase: getNetworkPassphrase(),
    })
      .addOperation(
        contract.call(
          "get_is_claimed",
          nativeToScVal(user, { type: "address" }),
          nativeToScVal(marketId, { type: "u32" })
        )
      )
      .setTimeout(0)
      .build();
    const sim = await server.simulateTransaction(tx);
    if ("error" in sim || !sim.result) return false;
    return Boolean(scValToNative(sim.result.retval));
  } catch {
    return false;
  }
}

/**
 * Read an individual outcome pool (stroops) for a market.
 * `get_outcome_pool` is NOT yet present in the generated bindings (old deployed
 * contract), so it is read via a manual read. After redeployment + rebinding you
 * can switch to:  `await getContractClient().get_outcome_pool({ market_id, outcome })`.
 */
export async function fetchOutcomePool(marketId: number, outcome: number): Promise<number> {
  if (!CONTRACT_ADDRESS) return 0;
  try {
    const server = new rpc.Server(getRpcUrl());
    const contract = new Contract(CONTRACT_ADDRESS);
    const source = new Account(
      StrKey.encodeEd25519PublicKey(new Uint8Array(32)),
      "0"
    );
    const tx = new TransactionBuilder(source, {
      fee: "100",
      networkPassphrase: getNetworkPassphrase(),
    })
      .addOperation(
        contract.call(
          "get_outcome_pool",
          nativeToScVal(marketId, { type: "u32" }),
          nativeToScVal(outcome, { type: "u32" })
        )
      )
      .setTimeout(0)
      .build();
    const sim = await server.simulateTransaction(tx);
    if ("error" in sim || !sim.result) return 0;
    const v = scValToNative(sim.result.retval);
    const n = typeof v === "number" ? v : typeof v === "bigint" ? Number(v) : Number(v);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function getRpcUrl(): string {
  return process.env.NEXT_PUBLIC_RPC_URL || "https://soroban-testnet.stellar.org";
}

function getNetworkPassphrase(): string {
  return "Test SDF Network ; September 2015";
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
