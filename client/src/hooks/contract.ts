"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Account,
  Contract,
  rpc,
  scValToNative,
  StrKey,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";
import {
  getAddress,
  requestAccess,
} from "@stellar/freighter-api";
import { toScValString, toScValU32, toScValU64, toScValI128, toScValAddress, toScValBool } from "@/lib/utils";
import type { Bet, Config, ContractEvent, Market, Portfolio, UserBetResult, TransactionState, LoadingState } from "@/types/contract";
import { checkFreighterConnection, signAndSendTransaction } from "@/lib/wallet";
import { buildUserBetResult, computePortfolio } from "@/lib/payout";
import {
  fetchMarkets,
  fetchMarket,
  fetchUserBet,
  fetchIsClaimed,
  fetchOutcomePool,
  fetchConfig,
} from "@/lib/contract";

// Set this to the deployed contract address (C...) after running:
//   stellar contract deploy --wasm target/wasm32v1-none/release/contract.wasm --source-account dev --network testnet
export const CONTRACT_ADDRESS =
  process.env.NEXT_PUBLIC_CONTRACT_ADDRESS || "";

export const RPC_URL =
  process.env.NEXT_PUBLIC_RPC_URL || "https://soroban-testnet.stellar.org";
export const NETWORK_PASSPHRASE =
  "Test SDF Network ; September 2015";
export const NETWORK = "testnet";

/* ---------------------------------- Wallet --------------------------------- */

export async function connectWallet(): Promise<string> {
  const allowed = await isAllowed();
  if (allowed.error) throw new Error(`${allowed.error.code}: ${allowed.error.message}`);
  if (!allowed.isAllowed) {
    const res = await requestAccess();
    if (res.error) throw new Error(`${res.error.code}: ${res.error.message}`);
    return res.address;
  }
  const res = await getAddress();
  if (res.error || !res.address) throw new Error(res.error ? `${res.error.code}: ${res.error.message}` : "No address found");
  return res.address;
}

async function isAllowed() {
  const { isAllowed } = await import("@stellar/freighter-api");
  return isAllowed();
}

export async function getConnectedAddress(): Promise<string | null> {
  const res = await getAddress();
  if (res.error || !res.address) return null;
  return res.address;
}

export function useWallet() {
  const [state, setState] = useState<LoadingState>("idle");
  const [address, setAddress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const connect = useCallback(async () => {
    setState("loading");
    setError(null);
    try {
      const result = await checkFreighterConnection();
      if (result.isConnected && result.address) {
        setAddress(result.address);
        setState("success");
      } else {
        setError(result.error || "Failed to connect wallet");
        setState("error");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to connect wallet");
      setState("error");
    }
  }, []);

  const disconnect = useCallback(() => {
    setAddress(null);
    setState("idle");
  }, []);

  useEffect(() => {
    connect();
  }, [connect]);

  return { state, address, error, connect, disconnect };
}

/* ---------------------------------- Core ----------------------------------- */

// Map contract error codes (Error(Contract, #N)) to friendly, human-readable
// messages so users never see a raw HostError trace.
const CONTRACT_ERROR_MESSAGES: Record<number, string> = {
  1: "Contract is already initialized",
  2: "Contract has not been initialized",
  3: "Unauthorized",
  4: "Invalid market",
  5: "This market has closed and is no longer accepting bets",
  6: "This market has already been resolved",
  7: "Invalid outcome selected",
  8: "Bet amount is outside the allowed range",
  9: "Winnings have already been claimed",
  10: "Unauthorized oracle",
  11: "Invalid timestamp",
  12: "The contract is currently paused",
  13: "Invalid fee collector",
  14: "You must wait before holding more than one position in a market",
};

export function parseContractError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  // Match the Soroban contract error code, e.g. "Error(Contract, #5)".
  const m = raw.match(/Error\(Contract,\s*#(\d+)\)/);
  if (m) {
    const code = Number(m[1]);
    const friendly = CONTRACT_ERROR_MESSAGES[code];
    if (friendly) return `${friendly} (#${code})`;
  }
  return raw;
}

async function buildTransaction(sourcePk: string, method: string, args: xdr.ScVal[]) {
  const server = new rpc.Server(RPC_URL);
  // Use the account's real on-chain sequence number so the signed transaction
  // is accepted by the network. A hardcoded "0" works for simulation but is
  // rejected when the transaction is actually submitted.
  let seq = "0";
  try {
    const acct = await server.getAccount(sourcePk);
    seq = acct.sequenceNumber();
  } catch {
    // Account may not exist yet (fresh/read-only calls) — fall back to "0",
    // which is fine for simulation.
  }
  const source = new Account(sourcePk, seq);
  const contract = new Contract(CONTRACT_ADDRESS);
  return new TransactionBuilder(source, {
    fee: "100",
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(0)
    .build();
}

export async function readContract<T = unknown>(
  method: string,
  args: xdr.ScVal[],
  caller?: string
): Promise<T> {
  if (!CONTRACT_ADDRESS) throw new Error("Contract is not configured");
  const server = new rpc.Server(RPC_URL);
  const sourcePk = caller ?? StrKey.encodeEd25519PublicKey(new Uint8Array(32));
  const tx = await buildTransaction(sourcePk, method, args);
  const sim = await server.simulateTransaction(tx);
  if ("error" in sim) throw new Error(parseContractError(sim.error));
  if (!sim.result) throw new Error("Simulation returned no result");
  return scValToNative(sim.result.retval) as T;
}

// Builds and simulates a state-changing transaction, returning the XDR string
// ready to be signed by Freighter and submitted.
async function buildTxXdr(method: string, args: xdr.ScVal[], caller: string): Promise<string> {
  if (!CONTRACT_ADDRESS) throw new Error("Contract is not configured");
  const server = new rpc.Server(RPC_URL);
  const tx = await buildTransaction(caller, method, args);
  const sim = await server.simulateTransaction(tx);
  if ("error" in sim)
    throw new Error(parseContractError(typeof sim.error === "string" ? sim.error : "Simulation failed"));
  if (!sim.result) throw new Error("Simulation returned no result");
  const assembled = rpc.assembleTransaction(tx, sim).build();
  return assembled.toXDR();
}

/* ------------------------------ Contract methods --------------------------- */

// hello(env, to: String) -> Vec<String>
export async function sayHello(to: string, caller?: string): Promise<string[]> {
  return readContract<string[]>("hello", [toScValString(to)], caller);
}

export type ContractStatus = "configured" | "not_configured";

export function contractStatus(): ContractStatus {
  return CONTRACT_ADDRESS ? "configured" : "not_configured";
}

/* ----------------------------- Transaction hook ---------------------------- */

export function useTransaction() {
  const [txState, setTxState] = useState<TransactionState>({
    status: "idle",
  });

  const execute = useCallback(async (xdr: string) => {
    setTxState({ status: "loading" });
    try {
      const hash = await signAndSendTransaction(xdr);
      setTxState({ status: "success", hash });
      return hash;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Transaction failed";
      setTxState({ status: "error", error: message });
      throw new Error(message);
    }
  }, []);

  const reset = useCallback(() => {
    setTxState({ status: "idle" });
  }, []);

  return { txState, execute, reset };
}

/* --------------------------- Market list / detail -------------------------- */

export function useMarkets(opts?: { refreshMs?: number }) {
  const [markets, setMarkets] = useState<Market[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const hasDataRef = useRef(false);

  // `silent` keeps existing data on screen (no skeleton flash) for background /
  // periodic refreshes so market status transitions (Open → Closed → Resolved)
  // appear automatically without flicker.
  const refetch = useCallback(
    async (silent?: boolean) => {
      if (!silent) {
        setLoading(true);
      }
      setError(null);
      try {
        const data = await fetchMarkets();
        setMarkets(data);
        hasDataRef.current = true;
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to fetch markets");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    refetch(false);
  }, [refetch]);

  // Optional background auto-refresh so the market lifecycle advances on its own.
  useEffect(() => {
    if (!opts?.refreshMs || opts.refreshMs <= 0) return;
    const id = setInterval(() => refetch(true), opts.refreshMs);
    return () => clearInterval(id);
  }, [opts?.refreshMs, refetch]);

  return { markets, loading, error, refetch, hasData: hasDataRef.current };
}

export function useMarket(marketId: number | null) {
  const [market, setMarket] = useState<Market | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    if (marketId === null) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchMarket(marketId);
      setMarket(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch market");
    } finally {
      setLoading(false);
    }
  }, [marketId]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { market, loading, error, refetch };
}

export function useUserBet(user: string | null, marketId: number | null) {
  const [bet, setBet] = useState<Bet | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!user || marketId === null) return;
      setLoading(true);
      setError(null);
      try {
        const data = await fetchUserBet(user, marketId);
        if (!cancelled) setBet(data);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to fetch bet");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [user, marketId]);

  const refetch = useCallback(async () => {
    if (!user || marketId === null) return;
    try {
      const data = await fetchUserBet(user, marketId);
      setBet(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch bet");
    }
  }, [user, marketId]);

  return { bet, loading, error, refetch };
}

export function useConfig() {
  const [config, setConfig] = useState<Config | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchConfig()
      .then(setConfig)
      .catch(() => setConfig(null))
      .finally(() => setLoading(false));
  }, []);

  return { config, loading };
}

/**
 * Derive a single user's bet result (win/loss + payout status) for a market.
 * Reads only public contract state: the user's bet, the market, the fee config,
 * and whether their winnings have been claimed. Never fakes a payout status.
 */
export function useUserBetResult(user: string | null, market: Market | null) {
  const marketId = market?.id ?? null;
  const { bet, loading: betLoading, refetch: refetchBet } = useUserBet(user, marketId);
  const { config } = useConfig();
  const [isClaimed, setIsClaimed] = useState(false);
  const [claimLoading, setClaimLoading] = useState(false);

  const loadClaimed = useCallback(
    async (silent = false) => {
      if (!user || marketId === null) return;
      if (!silent) setClaimLoading(true);
      // Only winners on resolved markets can ever be paid; skip claim checks
      // elsewhere to keep RPC calls minimal.
      const shouldCheck =
        market?.status === "Resolved" && bet?.outcome === market?.winning_outcome;
      try {
        if (shouldCheck) {
          const claimed = await fetchIsClaimed(user, marketId);
          setIsClaimed(claimed);
        } else {
          setIsClaimed(false);
        }
      } catch {
        // leave previous value; payout stays visible as-is
      } finally {
        setClaimLoading(false);
      }
    },
    [user, marketId, market?.status, market?.winning_outcome, bet?.outcome]
  );

  useEffect(() => {
    if (!user || marketId === null) return;
    if (!betLoading) loadClaimed();
  }, [user, marketId, bet, betLoading, loadClaimed]);

  const refetch = useCallback(async () => {
    await refetchBet();
    await loadClaimed(true);
  }, [refetchBet, loadClaimed]);

  // Recompute the result whenever its inputs change.
  const result: UserBetResult | null = useMemo(() => {
    if (!market || !bet) return null;
    return buildUserBetResult(market, bet, isClaimed, config?.platform_fee_bps ?? 0);
  }, [market, bet, isClaimed, config?.platform_fee_bps]);

  return {
    result,
    loading: betLoading || claimLoading,
    isClaimed,
    refetch,
  };
}

/**
 * Fetch per-outcome pool sizes (stroops) for a market. Used to show YES/NO pools
 * when a market is OPEN or CLOSED. Reads public contract state only.
 */
export function useOutcomePools(market: Market | null) {
  const [pools, setPools] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!market) {
      setPools([]);
      return;
    }
    setLoading(true);
    try {
      const out = await Promise.all(
        market.outcomes.map((_, i) => fetchOutcomePool(market.id, i))
      );
      setPools(out);
    } catch {
      // leave pools empty — safe fallback shown as 0
    } finally {
      setLoading(false);
    }
  }, [market]);

  useEffect(() => {
    load();
  }, [load]);

  return { pools, loading, refetch: load };
}

/**
 * Aggregate the connected user's whole portfolio from public contract state.
 * Iterates the user's markets on the frontend (not in the contract) and only
 * checks claim status for resolved markets where the user is a winner.
 */
export function usePortfolio(user: string | null, markets: Market[]) {
  const { config } = useConfig();
  const [results, setResults] = useState<UserBetResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!user) return;
      if (!silent) setLoading(true);
      setError(null);
      try {
        const out: UserBetResult[] = [];
        for (const market of markets) {
          const bet = await fetchUserBet(user, market.id);
          if (!bet) continue; // user didn't participate in this market
          const isWinner =
            market.status === "Resolved" && bet.outcome === market.winning_outcome;
          const claimed = isWinner ? await fetchIsClaimed(user, market.id) : false;
          out.push(
            buildUserBetResult(market, bet, claimed, config?.platform_fee_bps ?? 0)
          );
        }
        setResults(out.sort((a, b) => b.market.id - a.market.id));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load portfolio");
      } finally {
        setLoading(false);
      }
    },
    [user, markets, config?.platform_fee_bps]
  );

  useEffect(() => {
    load(true);
  }, [load]);

  const portfolio = useMemo<Portfolio>(() => computePortfolio(results), [results]);
  const refetch = useCallback(() => load(true), [load]);

  return { portfolio, results, loading, error, refetch };
}

/* ----------------------------- Transaction XDR ----------------------------- */

export async function createMarketTx(
  creator: string,
  question: string,
  description: string,
  closesAt: number, // unix seconds
  outcomes: string[]
): Promise<string> {
  return buildTxXdr(
    "create_market",
    [
      toScValAddress(creator),
      toScValString(question),
      toScValString(description),
      toScValU64(BigInt(closesAt)),
      xdr.ScVal.scvVec(outcomes.map((o) => toScValString(o))),
    ],
    creator
  );
}

export async function placeBetTx(
  user: string,
  marketId: number,
  outcome: number,
  amount: number // stroops
): Promise<string> {
  if (
    typeof outcome !== "number" ||
    !Number.isInteger(outcome) ||
    outcome < 0
  ) {
    throw new Error("Please select an outcome before placing a bet");
  }
  return buildTxXdr(
    "place_bet",
    [
      toScValAddress(user),
      toScValU32(marketId),
      toScValU32(outcome),
      toScValI128(BigInt(amount)),
    ],
    user
  );
}

export async function claimWinningsTx(user: string, marketId: number): Promise<string> {
  return buildTxXdr(
    "claim_winnings",
    [toScValAddress(user), toScValU32(marketId)],
    user
  );
}

export async function closeMarketTx(caller: string, marketId: number): Promise<string> {
  return buildTxXdr("close_market", [toScValU32(marketId)], caller);
}

/* ---------------------------------- Events --------------------------------- */

const EVENT_NOT_FOUND = (topic: xdr.ScVal[]): string => {
  const name = topic[0] ? scValToNative(topic[0]) : "";
  return typeof name === "string" ? name : String(name);
};

export function useEvents(pollIntervalMs = 15000, refreshKey = 0) {
  const [events, setEvents] = useState<ContractEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const lastLedgerRef = useRef<number | null>(null);

  const fetchEvents = useCallback(async () => {
    if (!CONTRACT_ADDRESS) {
      setLoading(false);
      setEvents([]);
      return;
    }
    try {
      const server = new rpc.Server(RPC_URL);
      const latest = await server.getLatestLedger();
      const toLedger = latest.sequence;

      // Backfill on first load so freshly-created markets appear immediately.
      const fromLedger =
        lastLedgerRef.current === null
          ? Math.max(1, toLedger - 2000)
          : lastLedgerRef.current + 1;

      if (fromLedger > toLedger) return;

      const res = await server.getEvents({
        startLedger: fromLedger,
        filters: [{ type: "contract", contractIds: [CONTRACT_ADDRESS] }],
      });

      const decoded = res.events
        .map((e) => {
          const topic = e.topic;
          const name = topic[0] ? EVENT_NOT_FOUND(topic) : "unknown";
          let data: unknown;
          try {
            const value = e.value;
            data = value ? scValToNative(value) : null;
          } catch {
            data = null;
          }
          return {
            type: name,
            timestamp: Number(e.ledgerClosedAt ? Date.parse(e.ledgerClosedAt) / 1000 : 0),
            data,
          } as ContractEvent;
        })
        .reverse();

      setEvents((prev) => {
        const map = new Map<string, ContractEvent>();
        [...decoded, ...prev].forEach((ev, i) => {
          map.set(`${ev.type}-${ev.timestamp}-${i}`, ev);
        });
        return Array.from(map.values()).slice(0, 100);
      });

      lastLedgerRef.current = toLedger;
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch events");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents, refreshKey]);

  useEffect(() => {
    const id = setInterval(fetchEvents, pollIntervalMs);
    return () => clearInterval(id);
  }, [fetchEvents, pollIntervalMs]);

  return { events, loading, error, refetch: fetchEvents };
}
