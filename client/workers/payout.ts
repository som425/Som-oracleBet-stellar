/**
 * Automatic Payout Worker (server-side).
 *
 * Detects resolved markets, discovers winners via the contract's existing bet
 * indexing (get_market_bets), and triggers an idempotent payout for each winner
 * using the dedicated server-side relayer account.
 *
 * Security:
 *  - Uses a dedicated relayer secret key (server-only env var, NEVER exposed to
 *    the frontend). There is no NEXT_PUBLIC_* secret.
 *  - The contract's `process_payout` requires `relayer.require_auth()`, pays the
 *    recorded bettor from storage (the relayer cannot redirect the payout), and
 *    is idempotent (returns 0 if already paid), so running the worker repeatedly
 *    can never double-pay — even across retries.
 *  - No contract loop: the worker discovers bettors via `get_market_bets`
 *    (existing storage/indexing) and iterates on the server side.
 *
 * Run once:        bun run payout-worker
 * Watch mode:      bun run payout-worker:watch
 * Run one market:  bun run payout-worker --market <ID>
 *
 * Environment variables (server-side only):
 *   STELLAR_RELAYER_SECRET_KEY   - secret key of the relayer account
 *   STELLAR_RPC_URL              - Soroban RPC endpoint (default testnet)
 *   STELLAR_NETWORK_PASSPHRASE   - network passphrase (default testnet)
 *   CONTRACT_ADDRESS             - deployed contract id (C...)
 */
import {
  Account,
  Address,
  Contract,
  Keypair,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";

type ScVal = xdr.ScVal;

const RELAYER_SECRET = process.env.STELLAR_RELAYER_SECRET_KEY;
const RPC_URL = process.env.STELLAR_RPC_URL || "https://soroban-testnet.stellar.org";
const CONTRACT_ID = process.env.CONTRACT_ADDRESS;
const NETWORK_PASSPHRASE =
  process.env.STELLAR_NETWORK_PASSPHRASE || "Test SDF Network ; September 2015";
const POLL_INTERVAL_MS = Number(process.env.POLL_INTERVAL_MS || 60000); // watch mode
const TX_CONFIRMATION_TIMEOUT_MS = 60000;

class WorkerError extends Error {}

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new WorkerError(`Missing required environment variable: ${name}`);
  return v;
}

let server: rpc.Server;
let relayer: Keypair;

const toAddr = (address: string) => new Address(address).toScVal();

// ---------------------------------------------------------------------------
// RPC / transaction helpers
// ---------------------------------------------------------------------------

/** Build + simulate a read-only call and return the native result. */
async function simulateRead(method: string, args: ScVal[] = []): Promise<unknown> {
  const source = new Account(relayer.publicKey(), "0");
  const contract = new Contract(CONTRACT_ID!);
  const tx = new TransactionBuilder(source, {
    fee: "100",
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(0)
    .build();

  const sim = await server.simulateTransaction(tx);
  if ("error" in sim) throw new WorkerError(`RPC error reading ${method}: ${sim.error}`);
  if (!sim.result) throw new WorkerError(`No simulation result for ${method}`);
  return scValToNative(sim.result.retval);
}

/** Build, simulate, sign with the relayer key, submit, and await confirmation. */
async function signAndSubmit(method: string, args: ScVal[]): Promise<string> {
  const publicKey = relayer.publicKey();
  let source: Account;
  try {
    const acct = await server.getAccount(publicKey);
    source = new Account(publicKey, acct.sequenceNumber());
  } catch (err) {
    throw new WorkerError(
      `Could not load relayer account ${publicKey}. Is it created and funded on this network? (${(err as Error).message})`
    );
  }
  const contract = new Contract(CONTRACT_ID!);
  const tx = new TransactionBuilder(source, {
    fee: "100",
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(0)
    .build();

  const sim = await server.simulateTransaction(tx);
  if ("error" in sim)
    throw new WorkerError(
      `Simulation error for ${method}: ${typeof sim.error === "string" ? sim.error : "unknown"}`
    );
  if (!sim.result) throw new WorkerError(`No simulation result for ${method}`);

  const assembled = rpc.assembleTransaction(tx, sim).build();
  assembled.sign(relayer);

  const response = await server.sendTransaction(assembled);
  if (response.status === "ERROR") {
    throw new WorkerError(
      `Transaction rejected by network (${method}): ${(response as { error?: string }).error || "see transaction status"}`
    );
  }

  // Poll for on-chain confirmation (never report success without it).
  const started = Date.now();
  while (Date.now() - started < TX_CONFIRMATION_TIMEOUT_MS) {
    const status = await server.getTransaction(response.hash);
    if (status.status === "SUCCESS") return response.hash;
    if (status.status === "FAILED") {
      throw new WorkerError(`Transaction FAILED on-chain (${method})`);
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new WorkerError(
    `Transaction (${method}) confirmation timed out. It may still land; the next run is safe because payouts are idempotent (no double-pay).`
  );
}

// ---------------------------------------------------------------------------
// Contract helpers
// ---------------------------------------------------------------------------

interface MarketView {
  id: number;
  question: string;
  winning_outcome: number;
  status: { tag: string };
}

interface BetView {
  user: string;
  outcome: number;
}

async function fetchMarkets(): Promise<MarketView[]> {
  return (await simulateRead("get_markets")) as MarketView[];
}

async function fetchBettors(marketId: number): Promise<BetView[]> {
  return (await simulateRead("get_market_bets", [nativeToScVal(marketId, { type: "u32" })])) as BetView[];
}

/** Trigger process_payout(relayer, user, marketId) — idempotent on-chain. */
async function processPayout(user: string, marketId: number): Promise<string> {
  return signAndSubmit("process_payout", [
    toAddr(relayer.publicKey()),
    toAddr(user),
    nativeToScVal(marketId, { type: "u32" }),
  ]);
}

// ---------------------------------------------------------------------------
// Worker logic
// ---------------------------------------------------------------------------

async function processMarket(market: MarketView) {
  console.log(`Market found: ${market.id} (${market.question})`);
  console.log("Checking pending payouts...");

  const bettors = await fetchBettors(market.id);
  const winners = bettors.filter((b) => b.outcome === market.winning_outcome);
  if (winners.length === 0) {
    console.log(`Market ${market.id}: no winners to pay.`);
    return;
  }

  for (const w of winners) {
    console.log(`Processing payout for user: ${w.user} (outcome ${w.outcome})`);
    try {
      const hash = await processPayout(w.user, market.id);
      // The contract is idempotent: if the winner was already paid it simply
      // returns 0 and still succeeds, so this tx hash is proof the record is
      // now settled (never double-paid). A confirmed hash means the payout was
      // either just made or was already processed — both are safe outcomes.
      console.log(`Payout successful (market ${market.id}, user ${w.user}) tx=${hash}`);
    } catch (err) {
      // Do NOT retry in-band: the next run (or watch interval) retries safely
      // because process_payout is idempotent — no double-pay risk.
      console.error(`Payout failed (market ${market.id}, user ${w.user}):`, (err as Error).message);
    }
  }
}

async function runOnce(marketFilter?: number) {
  console.log("Checking resolved markets...");
  const markets = await fetchMarkets();
  const resolved = markets.filter((m) => m.status.tag === "Resolved");

  if (marketFilter !== undefined) {
    const target = resolved.find((m) => m.id === marketFilter);
    if (!target) {
      console.log(`Market ${marketFilter} is not resolved (or not found). Skipping.`);
      return;
    }
    await processMarket(target);
    console.log("Worker run complete.");
    return;
  }

  if (resolved.length === 0) {
    console.log("No resolved markets to process.");
    return;
  }
  for (const market of resolved) {
    await processMarket(market);
  }
  console.log("Worker run complete.");
}

async function main() {
  try {
    requireEnv("STELLAR_RELAYER_SECRET_KEY");
    requireEnv("CONTRACT_ADDRESS");
    relayer = Keypair.fromSecret(process.env.STELLAR_RELAYER_SECRET_KEY!);
  } catch (err) {
    console.error((err as Error).message);
    console.error("The relayer secret must be a server-side env var only (never NEXT_PUBLIC_*).");
    process.exit(1);
  }
  server = new rpc.Server(RPC_URL);

  const args = process.argv.slice(2);
  const marketIdx = args.indexOf("--market");
  const marketFilter = marketIdx !== -1 ? Number(args[marketIdx + 1]) : undefined;

  console.log(`Payout worker starting (relayer: ${relayer.publicKey()})...`);
  console.log(`Contract: ${CONTRACT_ID}`);
  console.log(`Network: ${RPC_URL}`);

  if (args.includes("--watch")) {
    console.log(`Watch mode enabled — running every ${POLL_INTERVAL_MS / 1000}s.`);
    for (;;) {
      try {
        await runOnce(marketFilter);
      } catch (err) {
        console.error("Worker run error:", (err as Error).message);
      }
      await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
    }
  } else {
    await runOnce(marketFilter);
  }
}

main().catch((err) => {
  console.error("Fatal worker error:", (err as Error).message);
  process.exit(1);
});
