# 🎲 OracleBet — Stellar Soroban Prediction Market

[![CI](https://github.com/som425/Som-oracleBet-stellar/actions/workflows/ci.yml/badge.svg)](https://github.com/som425/Som-oracleBet-stellar/actions)
![Soroban SDK](https://img.shields.io/badge/soroban--sdk-v25-purple)
![License](https://img.shields.io/badge/license-MIT-blue)

A **prediction-market dApp** built on the Stellar Soroban smart-contract platform.

## 🎥 Demo Video

Watch the full OracleBet demo here:

👉 [Watch Demo Video on Google Drive](https://drive.google.com/file/d/19pQOxX5smpesjdPq7zUlyJSHQYgA8wvh/view?usp=sharing)

Users **create markets** with multiple predicted outcomes, **place bets** with XLM on the
outcome they think will happen, and — once an oracle **resolves** the market — **claim winnings**.
Admin functions let the deployment owner configure fees, pause the platform, and manage the
oracle and relayer.

The project has two halves:

- **`contract/`** — the Soroban smart contract (Rust, `soroban-sdk` v25)
- **`client/`** — a Next.js frontend that talks to the deployed contract via the Freighter wallet

## ✨ Features

- **Multiple-outcome markets** — any number of outcomes per market, with per-outcome pools
- **XLM-native betting** — no separate token contract required
- **Aggregated positions** — repeated bets on the same market accumulate into one payout
- **Idempotent payouts** — a server-side relayer can pay out safely without ever double-paying
- **Pausable platform** — admin can halt betting during incidents
- **Configurable fees** — platform fee sets as basis points
- **Oracle-driven resolution** — external oracle designates the winning outcome

---

## Contract (`contract/`)

A Soroban contract implementing the OracleBet prediction-market logic. It uses XLM
(native asset) for betting, so no token deploy is required.

### Project structure

```text
contract/
├── Cargo.toml                    # Workspace root (soroban-sdk 25)
└── contracts/contract/
    ├── Cargo.toml
    └── src/
        ├── lib.rs                # Contract implementation
        └── test.rs               # TDD unit tests
```

### Contract interface

| Method | Auth | Description |
| --- | --- | --- |
| `initialize(admin, oracle, config)` | deployer | One-time setup: fee config, min/max bet, cooldown |
| `create_market(...)` → `u32` | caller | Create a market with a question, outcomes, and close time; returns market id |
| `place_bet(user, market_id, outcome, amount)` | caller | Bet XLM on an outcome; a user may bet **multiple times** on the same market before it closes — same-outcome bets **accumulate** into one aggregated position guaranteeing one payout |
| `close_market(market_id)` | oracle | Close a market once betting has ended |
| `resolve_market(oracle_addr, market_id, winning_outcome)` | oracle | Resolve with the winning outcome (pre-computes `winning_pool` in O(1)) |
| `claim_winnings(user, market_id)` → `i128` | caller | Payout winnings for a resolved market (uses the aggregated bet amount; one payout only) |
| `process_payout(relayer, user, market_id)` → `i128` | relayer | Server-side idempotent payout — safe to run repeatedly, never double-pays |
| `get_markets()` / `get_market(market_id)` | read | Read market data |
| `get_user_bet(user, market_id)` / `get_market_bets(market_id)` | read | Read bets (aggregated per user) |
| `get_outcome_pool(market_id, outcome)` | read | Per-outcome pool size |
| `get_is_claimed(user, market_id)` | read | Whether a winner has been paid (PAID vs PENDING) |
| `get_config()` / `get_admin()` / `get_oracle()` / `get_relayer()` / `get_paused()` | read | Read admin/config state |
| `update_config(admin, config)` | admin | Update fee/min/max/cooldown settings |
| `pause(admin)` / `unpause(admin)` | admin | Pause/unpause the platform |
| `configure_oracle(admin, new_oracle)` | admin | Swap the oracle account |
| `configure_relayer(admin, new_relayer)` | admin | Set the payout relayer |
| `configure_fee_collector(admin, ...)` | admin | Set the fee collector |
| `configure_oracle_contract(admin, ...)` | admin | Set an external oracle contract |

> **Current on-chain deployment (testnet):** `CCZ5TI5VTS36QTZ57X2FLQCGDNTGDD3WUSI7WK7LDZAMOU6TNIJAIEBZ`
>
> This is the current full-featured contract (process_payout, get_is_claimed,
> get_outcome_pool, multi-bet aggregation) and is **initialized** on testnet.
> View it on the
> [testnet explorer](https://stellar.expert/explorer/testnet/contract/CCZ5TI5VTS36QTZ57X2FLQCGDNTGDD3WUSI7WK7LDZAMOU6TNIJAIEBZ).

> **Betting rules:** `min_bet <= amount <= max_bet` is enforced **per transaction** (not as a
> cumulative cap). A user may place many bets on the same market **before** `closes_at`;
> bets are rejected once `ledger.timestamp() >= closes_at` even if the stored status is still
> `Open`. Switching outcome for the same market after a first bet is rejected.

### Workflow (TDD)

```bash
cd contract

# Write tests in contracts/contract/src/test.rs, then implement in lib.rs
cargo test                          # All tests must pass

stellar contract build              # Produces target/wasm32v1-none/release/*.wasm
```

### Deploy

Uses the `stellar` CLI. See `scripts/deploy.sh` for a full guided deployment (build →
test → size check → key generation → deploy → initialize → generate bindings).

```bash
stellar keys generate dev --network testnet --fund
CONTRACT_ID=$(stellar contract deploy \
  --wasm target/wasm32v1-none/release/hello_world.wasm \
  --source-account dev --network testnet)

stellar contract invoke --id "$CONTRACT_ID" --source-account dev --network testnet \
  -- initialize \
  --admin <ADMIN_ADDRESS> \
  --oracle <ORACLE_ADDRESS> \
  --config '{"platform_fee_bps":250,"min_bet":1000000,"max_bet":1000000000,"bet_cooldown_secs":0}'
```

---

## Client (`client/`)

A Next.js 16 + React 19 app connected to the deployed contract through the
Freighter wallet and the generated TypeScript bindings.

### Stack

- **Next.js 16** (App Router) + **React 19**
- **Tailwind CSS v4**
- **@stellar/stellar-sdk** (contract client + RPC)
- **@stellar/freighter-api** (wallet connect & sign)
- **Bun** — package manager, test runner, build

### Structure

```text
client/
├── src/
│   ├── app/                 # layout, page, global styles
│   ├── components/          # market cards, create market, bets, portfolio, wallet UI, …
│   ├── hooks/contract.ts    # wallet + contract helpers
│   ├── lib/                 # wallet, contract client, config, utils, payout math
│   └── types/contract.ts    # shared TS types for contract data
├── packages/contract/       # GENERATED typed client from the deployed contract
├── workers/payout.ts        # relayer-style idempotent payout worker
└── package.json
```

### Configuration

Copy `.env.example` to `.env.local` and set (current testnet values):

```bash
NEXT_PUBLIC_RPC_URL=https://soroban-testnet.stellar.org
NEXT_PUBLIC_NETWORK_PASSPHRASE="Test SDF Network ; September 2015"
NEXT_PUBLIC_CONTRACT_ADDRESS=CCZ5TI5VTS36QTZ57X2FLQCGDNTGDD3WUSI7WK7LDZAMOU6TNIJAIEBZ
NEXT_PUBLIC_EXPLORER_URL=https://stellar.expert/explorer/testnet
```

### Run

```bash
cd client
bun install
bun run dev          # http://localhost:3000
bun run build        # production build
bun test --isolate   # run the frontend tests
```

### Regenerating bindings

After deploying a fresh contract, regenerate the typed client so the UI matches the
on-chain interface:

```bash
bash scripts/generate-bindings.sh <CONTRACT_ADDRESS> testnet
cd client && bun install
```

---

## Scripts (`scripts/`)

| Script | Purpose |
| --- | --- |
| `deploy.sh [testnet\|mainnet]` | Full build → test → deploy → init → bindings pipeline |
| `generate-bindings.sh <ADDR> [net]` | Regenerate TS bindings for a deployed contract |
| `test-all.sh` | Run contract tests, frontend tests, typecheck, and build |

## Testing

The project ships with a thorough automated test suite:

| Layer | Tooling | Location |
| --- | --- | --- |
| Contract unit tests | `cargo test` + snapshot testing | `contract/contracts/contract/src/test.rs`, `test_snapshots/` |
| Frontend hooks/components | Jest + React Testing Library | `client/src/__tests__/` |
| Payout math | Jest property/edge-case tests | `client/src/__tests__/payout.test.ts` |

Key contract scenarios covered: full A/B winner vs. loser flow, aggregated multi-bet positions
with single payout, double-payout prevention, relayer idempotency, pause/unpause, time-locked
betting, and fee logic.

Run everything with a single command:

```bash
bash scripts/test-all.sh
```

## CI/CD (`.github/workflows/`)

- **`ci.yml`** — on push/PR to `main`: contract tests + WASM build, frontend lint/typecheck/build/test, and a lightweight contract audit.
- **`deploy.yml`** — manual workflow dispatch to deploy to testnet or mainnet, then regenerate bindings.

## Getting started (end-to-end)

```bash
# 1. Build & test the contract
cd contract
cargo test

# 2. Deploy + initialize + generate bindings (interactive)
bash ../scripts/deploy.sh testnet

# 3. Run the client
cd ../client
bun install
bun run dev
```

## Architecture notes

- All bets are in **XLM** (the native asset) — no separate token contract is needed.
- Sources of truth: `contract/contracts/contract/src/lib.rs` (logic) and the generated
  `client/packages/contract/src/index.ts` (typed interface the frontend consumes).
- The Stellar account used as `caller` in any state-changing call must be a **funded**,
  Freighter-authorized account, since it must both sign the transaction and satisfy
  `require_auth()` in the contract.
