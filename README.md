# OracleBet

A **prediction-market dApp** built on the Stellar Soroban smart-contract platform.

Users create markets with multiple predicted outcomes, place bets with XLM on the outcome
they think will happen, and — once an oracle resolves the market — claim winnings. Admin
functions let the deployment owner configure fees, pause the platform, and manage the oracle.

The project has two halves:

- **`contract/`** — the Soroban smart contract (Rust, `soroban-sdk` v25)
- **`client/`** — a Next.js frontend that talks to the deployed contract via Freighter wallet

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
| `place_bet(user, market_id, outcome, amount)` | caller | Bet XLM on an outcome |
| `close_market(market_id)` | oracle | Close a market once betting has ended |
| `resolve_market(oracle_addr, market_id, winning_outcome)` | oracle | Resolve with the winning outcome |
| `claim_winnings(user, market_id)` → `i128` | caller | Payout winnings for a resolved market |
| `get_markets()` / `get_market(market_id)` | read | Read market data |
| `get_user_bet(user, market_id)` / `get_market_bets(market_id)` | read | Read bets |
| `get_config()` / `get_admin()` / `get_oracle()` / `get_paused()` | read | Read admin/config state |
| `update_config(admin, config)` | admin | Update fee/min/max/cooldown settings |
| `pause(admin)` / `unpause(admin)` | admin | Pause/unpause the platform |
| `configure_oracle(admin, new_oracle)` | admin | Swap the oracle account |
| `configure_fee_collector(admin, ...)` | admin | Set the fee collector |
| `configure_oracle_contract(admin, ...)` | admin | Set an external oracle contract |

> **Note on state:** the client, deploy scripts, CI, and generated TypeScript bindings are
> already fully built for this interface, but `lib.rs` currently contains only the sample
> `hello()` placeholders. The OracleBet contract itself needs to be written (TDD:
> tests first in `test.rs`, then the implementation in `lib.rs`), tested with
> `cargo test`, built, and deployed before the app becomes fully functional.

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
  --wasm target/wasm32v1-none/release/contract.wasm \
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
│   ├── components/          # UI (market cards, create market, bets, login, …)
│   ├── hooks/contract.ts    # wallet + contract helpers
│   ├── lib/                 # wallet, contract client, config, utils
│   └── types/contract.ts    # shared TS types for contract data
├── packages/contract/       # GENERATED typed client from the deployed contract
└── package.json
```

### Configuration

Copy `.env.example` to `.env.local` and set:

```bash
NEXT_PUBLIC_RPC_URL=https://soroban-testnet.stellar.org
NEXT_PUBLIC_NETWORK_PASSPHRASE="Test SDF Network ; September 2015"
NEXT_PUBLIC_CONTRACT_ADDRESS=<DEPLOYED_C..._ADDRESS>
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

## CI/CD (`.github/workflows/`)

- **`ci.yml`** — on push/PR to `main`: contract tests + WASM build, frontend lint/typecheck/build/test, and a lightweight contract audit.
- **`deploy.yml`** — manual workflow dispatch to deploy to testnet or mainnet, then regenerate bindings.

## Architecture notes

- All bets are in **XLM** (the native asset) — no separate token contract is needed.
- Sources of truth: `contract/contracts/contract/src/lib.rs` (logic) and the generated
  `client/packages/contract/src/index.ts` (typed interface the frontend consumes).
- The Stellar account used as `caller` in any state-changing call must be a **funded**,
  Freighter-authorized account, since it must both sign the transaction and satisfy
  `require_auth()` in the contract.
