"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
import { toScValString, toScValU32, toScValU64, toScValI128, toScValAddress } from "@/lib/utils";
import type { Bet, Config, ContractEvent, Market, TransactionState, LoadingState } from "@/types/contract";
import { checkFreighterConnection, signAndSendTransaction } from "@/lib/wallet";
import {
  fetchMarkets,
  fetchMarket,
  fetchUserBet,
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
  const initializedRef = useRef(false);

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
    if (!initializedRef.current) {
      connect();
      initializedRef.current = true;
    }
  }, [connect]);

  return { state, address, error, connect, disconnect };
}

/* ---------------------------------- Core ----------------------------------- */

async function buildTransaction(
  server: rpc.Server,
  sourcePk: string,
  method: string,
  args: xdr.ScVal[]
) {
  let account: Account;
  try {
    account = await server.getAccount(sourcePk);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Unable to load wallet account: ${message}`);
  }

  const contract = new Contract(CONTRACT_ADDRESS);
  return new TransactionBuilder(account, {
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
  const tx = await buildTransaction(server, sourcePk, method, args);
  const sim = await server.simulateTransaction(tx);
  if ("error" in sim) {
    console.error("[v0] Contract read simulation failed", { method, error: sim.error });
    throw new Error(`Simulation failed: ${String(sim.error)}`);
  }
  if (!sim.result) throw new Error("Simulation returned no result");
  return scValToNative(sim.result.retval) as T;
}

// Builds and simulates a state-changing transaction, returning the XDR string
// ready to be signed by Freighter and submitted.
async function buildTxXdr(method: string, args: xdr.ScVal[], caller: string): Promise<string> {
  if (!CONTRACT_ADDRESS) throw new Error("Contract is not configured");
  const server = new rpc.Server(RPC_URL);
  const tx = await buildTransaction(server, caller, method, args);
  const sim = await server.simulateTransaction(tx);
  if ("error" in sim) {
    console.error("[v0] Contract transaction simulation failed", { method, error: sim.error });
    throw new Error(`Simulation failed: ${String(sim.error)}`);
  }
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

export function useMarkets() {
  const [markets, setMarkets] = useState<Market[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const initializedRef = useRef(false);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchMarkets();
      setMarkets(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch markets");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!initializedRef.current) {
      refetch();
      initializedRef.current = true;
    }
  }, [refetch]);

  return { markets, loading, error, refetch };
}

export function useMarket(marketId: number | null) {
  const [market, setMarket] = useState<Market | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const initializedRef = useRef(false);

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
    if (!initializedRef.current) {
      refetch();
      initializedRef.current = true;
    }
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
