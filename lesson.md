# Discoveries / Lessons

## 2026-08-31 — "Bets not placing" = contract deployed but never initialized (CCZ5T...)

**Symptom:** UI showed the app but bets would not place; contract calls failed with
`HostError: Error(WasmVm, InvalidAction)` / `VM call trapped: UnreachableCodeReached`.

**Root cause:** the frontend's `NEXT_PUBLIC_CONTRACT_ADDRESS` was `CCZ5T...` — a deployment of
the current full code (process_payout, get_is_claimed, get_outcome_pool) that was **never
`initialize()`d**. On an uninitialized instance:
- getters that read instance/persistent storage with `.unwrap()` (e.g. `get_config`,
  `get_admin`, `get_user_bet`) panic → surfaced as `UnreachableCodeReached`.
- getters that use `.unwrap_or(...)` (e.g. `get_paused` → false, `get_markets` → `[]`) return
  defaults, hiding the fact the contract is uninitialized.
- every state-changing call (`place_bet`, `create_market`, ...) calls `require_initialized`
  → fails.

**Distinguishing a broken contract from an uninitialized one:** check a `.unwrap()` getter
vs a `.unwrap_or()` getter. If the `unwrap` one traps while the `unwrap_or` one works, it is
almost certainly NOT initialized (not corrupt WASM). The current `get_config` needs the
native XLM token contract (`stellar contract id asset --asset native` →
`CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`).

**Fix applied on testnet:** `stellar contract invoke --id CCZ5T... --source-account dev --network testnet -- initialize --admin <dev> --oracle GC5ZKD5Z... --config '{"platform_fee_bps":250,"min_bet":"100000","max_bet":"10000000000","bet_cooldown_secs":0,"token":"CDLZFC3..."}'`.
Verified end-to-end: `create_market` (returned id 1) and `place_bet` (XLM transfer +
`bet_placed` event) both succeed now.

**Client hardening:** `fetchUserBet` now treats the bindings' error-result shape (`{error:...}`)
for a "no bet" as `null` (was returning a malformed Bet with `undefined` fields). This prevents
`user.outcome === undefined` from being serialized to `SCV_VOID`, which traps `place_bet`.

**Note:** the OLD contract `CBX2ZCAC...6FBC` (previous deployment) does NOT contain
`get_is_claimed`, `get_outcome_pool`, `process_payout`, or `get_relayer`, and its `Config` has
no `token` field. Calling those newer methods there returns "trying to invoke non-existent
contract function". `CCZ5T...` (current code, now initialized) is the correct contract.

## 2026-08-31 — Multiple bets per user per market (OracleBet)

**Goal:** a user can place MULTIPLE bets on the same market before it closes, all
accumulating into ONE aggregated position per (user, market_id). Same-outcome bets add up;
changing outcome is rejected.

Contract change (`place_bet` in `lib.rs`):
- Previously: if a `UserBet` existed for `(user, market_id)` it panicked
  `CooldownNotElapsed (#14)` — a user could only bet ONCE per market.
- Now: reads the existing `Bet` (ONE record per `(user, market_id)` — no separate Bet
  records). If it exists:
  - same outcome → `new_amount = existing.amount + amount` (accumulate, NOT overwrite).
  - different outcome → `panic InvalidOutcome (#7)` (prevents becoming both winner+loser).
- Added closing-time guard even when status is still Open:
  `if env.ledger().timestamp() >= market.closes_at { panic MarketClosed (#5) }`.
- OutcomePool per (market, outcome) and `market.total_bet` both already accumulated by
  `+ amount` — unchanged and correct.
- max_bet is enforced PER TRANSACTION (`amount > cfg.max_bet`), NOT as a cumulative cap.
  min_bet/max_bet still apply to each individual bet.
- Payout path unchanged: `claim_winnings`/`process_payout` use the single stored
  `Bet.amount` (now aggregated), so payout uses the TOTAL, and `Claimed(user, market_id)`
  still gives one payout total regardless of how many bets were placed.

Storage model: one aggregated `Bet` per `(user, market_id)` with
`{ user, market_id, outcome, amount_accumulated }`. Bettors index (`MarketBettors`) still
has one entry per user, so `get_market_bets` returns one Bet per user.

Frontend (`MarketDetail.tsx`):
- If the connected user already has a bet (Open market): show a "YOUR POSITION" panel
  (selected outcome + TOTAL INVESTED = aggregated `userBet.amount`) and an "ADD TO BET"
  section with `[Add 1/5/10 XLM]` quick buttons + [ Add N XLM to Your YES Bet ] button.
  Outcome is LOCKED to the user's existing outcome (no switching UI); the contract also
  rejects switching. No "already placed a bet" error.
- `handlePlaceBet` resolves `outcome = userBet ? userBet.outcome : selectedOutcome`.
- On success it calls `refetchMarket()` + `refetchPools()` + `refetchResult()`
  (`useUserBetResult.refetch`, which refreshes `useUserBet`'s bet and re-memos result) so
  the aggregated Total Invested, pools, and payout update immediately.
- Portfolio (`usePortfolio` + `computePortfolio`) already reads the aggregated
  `fetchUserBet(...).amount` → Total Wagered / Active&Locked / Payouts / Net all use the
  aggregated total. The dashboard's 30s `useMarkets` auto-refresh also re-triggers
  `usePortfolio`.

Testing gotcha:
- `fetchUserBet` in `lib/contract.ts` reads `get_user_bet` → `amount: Number(b.amount)`.
  Since `get_user_bet` returns the single aggregated `Bet`, no frontend change was needed
  for the amount to be the running total.
- The stale `#14` error mapping in `hooks/contract.ts` ("must wait before holding more than
  one position") is now dead (never thrown) but left in place.

Tests added (contract `test.rs`):
- `test_multiple_bets_accumulate` (2+3 XLM → stored 5 XLM; YES pool +5; total_bet updated;
  one bettor).
- `test_three_bets_cumulative_amount` (1+2+3 → 6 XLM).
- `test_changing_outcome_rejected` (#7).
- `test_second_bet_after_closing_time_rejected` (#5, even though status still Open).
- `test_multiple_bets_payout_uses_aggregated_amount` (A: 2+3 YES, B: 5 YES, C: 10 NO;
  A payout = 198M*50M/100M = 99M, confirms aggregated 50M used).
- `test_relayer_multiple_bets_single_aggregated_payout_no_double` (3 tranches → one 60M
  payout; worker run #2 returns 0).

Verification: `cargo test` = 19 pass; `bun run test` = 36 pass; `bun run build` passes.

## 2026-08-31 — PHASE 3: Frontend market lifecycle + "My Portfolio" + payout status (OracleBet)

**Goal:** the UI automatically reflects the market lifecycle (Open → Betting Closed →
Waiting for Result → Resolved → Paid/Lost), adds a "My Portfolio" section, payout status
display, auto-refresh, safe error handling, and zero NaN/undefined. No deploy; contract
tests + frontend tests/build all green.

Contract-side (Phase 3 part):
- Added public getter `get_is_claimed(env, user, market_id) -> bool` in `lib.rs` that reads
  the existing `DataKey::Claimed` storage. Added `test_get_is_claimed_status` and updated
  `test_relayer_full_flow` with claim assertions. Contract tests: 13/13 pass.

Principle — "do not fake a payout status":
- After a market resolves, payout states are DERIVED from on-chain `Claimed` storage via
  `get_is_claimed`: PENDING if the resolved winner has not claimed, PAID if claimed.
- Losers / unresolved markets → "NONE".
- `PROCESSING`/`FAILED` badge variants exist in `PayoutStatusBadge` but are never
  synthesized from chain data — only local in-flight/manual claim context could show them.
  `buildUserBetResult` only ever returns NONE/PENDING/PAID.

Payout math (client mirrors contract EXACTLY, integer arithmetic):
- `fee = floor(total_bet * fee_bps / 10000)`, `pool = total_bet - fee`
- `payout = floor(pool * bet.amount / winning_pool)`
- `winning_pool` is only valid on RESOLVED markets (pre-computed at resolve).
- 1 XLM = 10,000,000 stroops (`STROOPS_PER_XLM`).

Key frontend decisions:
- `winning_pool` was added to the frontend `Market` type, but the OLD generated bindings do
  not include it and lack `get_is_claimed`/`get_outcome_pool`. So these are read via manual
  `@stellar/stellar-sdk` wrappers in `src/lib/contract.ts`:
  - `readWinningPool(marketId)` — casts + safe fallback to 0.
  - `fetchIsClaimed(user, marketId)` and `fetchOutcomePool(marketId, outcome)` — use
    `rpc.Server` + `Contract.call(...)` + `simulateTransaction`, with a zeroed public-key
    source (`StrKey.encodeEd25519PublicKey(new Uint8Array(32))`). Docs note: switch to the
    typed client after rebinding.
- New pure helpers in `src/lib/payout.ts`:
  - `buildUserBetResult(market, bet, isClaimed, feeBps)` → `UserBetResult` (isWinner,
    estimatedPayout, payoutStatus).
  - `computePortfolio(results)` → `Portfolio` (Total Wagered, Active/Locked, Total Payouts,
    Net Profit/Loss, Active/Pending/Won/Lost/Total markets).
- New safe helpers in `src/lib/utils.ts`: `toStroops()`, `formatXlm()` — never
  return NaN/undefined for garbage input (fall back to 0 → "0.00").
- New hooks in `src/hooks/contract.ts`:
  - `useMarkets({ refreshMs })` — silent background refresh (`refetch(true)`) keeps existing
    data on screen (no skeleton flash); returns `hasData` so `page.tsx` only shows the
    skeleton when `loading && !hasData`.
  - `useUserBetResult`, `useOutcomePools`, `usePortfolio` — all read public chain data only.
- `usePortfolio` and `useUserBetResult` iterate the user's markets on the FRONTEND (not in
  the contract — no contract loop through users), only checking claim status for resolved
  winner markets.

Components:
- `Portfolio.tsx` (NEW): money stats grid (Total Wagered, Active/Locked, Total Payouts,
  Net Profit/Loss with +green/-red tone) + Market Statistics (Active/Pending/Won/Lost/
  Total participated). Handles loading (skeleton), error, and empty states. Uses `usePortfolio`
  and `formatXlm`.
- `MyBets.tsx` (enhanced): per-bet WIN/LOSS badge, `PayoutStatusBadge` reuse, `formatXlm`
  formatting. Computes result inline via `buildUserBetResult` + `fetchIsClaimed`.
- `MarketDetail.tsx` (rewritten in Phase 3): full lifecycle UI:
  - OPEN → closing time + per-outcome bet UI.
  - CLOSED → "BETTING CLOSED / Waiting for market result..." + per-outcome pools + total pool.
  - RESOLVED → "MARKET RESULT" (Winning Outcome, per-outcome WINNER/LOST, Total/Winning Pool,
    resolution time) + connected user's bet result (WIN/LOSS, Estimated Payout,
    PayoutStatusBadge, claim button when PENDING).
  - Exports `PayoutStatusBadge` so MyBets/Portfolio reuse it.
- `page.tsx`: `useMarkets({ refreshMs: 30000 })` for auto-refresh, added `<Portfolio>`
  section for the connected user, skeleton only when `loading && !hasData`, and
  `onClick={() => refetch()}` (the retry button) because `refetch` now takes an optional
  `silent` param (not directly compatible with onClick).

Testing gotcha:
- `src/__tests__/hooks.test.ts` mocks `@/lib/contract` via `mock.module`; the hooks import
  `fetchIsClaimed`/`fetchOutcomePool`/`readWinningPool` from that module, so the mock MUST
  provide all of them or `bun test` throws "Export named 'fetchOutcomePool' not found".
  Added them to the mock.
- Added `src/__tests__/payout.test.ts` (pure unit tests for `formatXlm`, `toStroops`,
  `computePayout`, `buildUserBetResult`, `computePortfolio`) — no mocks needed since these
  are pure functions.

Verification: `cargo test` in `contract/` = 13 pass; `bun run test` in `client/` = 36 pass;
`bun run build` passes. Next phase: rebind `packages/contract` to the deployed (updated)
contract so `winning_pool`/`get_is_claimed`/`get_outcome_pool` come from the typed client.

## 2026-08-31 — Automatic Payout System (relayer + idempotent process_payout)

**Goal:** winners get paid automatically after a market resolves, via a server-side
automation worker, without weakening security.

**Authorization analysis of `claim_winnings`:** it calls `user.require_auth()` (line ~287).
So a third-party relayer CANNOT trigger it on a winner's behalf — the winner must sign.
This is secure but blocks automation. Its payout always goes to the address that signs
(same as the recipient), so it can't be stolen by a relayer, but it also can't be automated.

**Payout architecture used:** added a NEW relayer-authorized, idempotent function
`process_payout(env, relayer: Address, user: Address, market_id: u32) -> i128`:
- `Self::require_relayer(env, &relayer)` — only the configured relayer (server-side
  account set via new `configure_relayer(admin, new_relayer)`) may trigger. Guards with
  `Error::UnauthorizedOracle` (#10).
- Pays the **recorded bettor** `bet.user` from storage (NOT a caller-supplied recipient),
  so the relayer cannot redirect/steal.
- Looks up `DataKey::UserBet(user, market_id)`; if the bet's `outcome != winning_outcome`
  → `Error::InvalidOutcome` (#7) (relayer can't pay losers).
- Idempotent double-payout protection: checks `DataKey::Claimed(bet.user, market_id)`;
  if already paid → returns `0` (no-op), so repeated runs never double-pay. Manual
  `claim_winnings` after automation is blocked by the same `Claimed` key.
- Reuses the existing pre-computed `winning_pool`/`total_bet`/`platform_fee_bps` payout
  math and publishes a `winnings_claimed` event. No loop through bettors in the contract.

**Worker (`client/workers/payout.ts`):** standalone bun script, signed by the server-side
relayer key.
- Discovery via the existing contract indexing: `get_markets()` → filter
  `status.tag === "Resolved"` → `get_market_bets(market_id)` → filter
  `outcome === market.winning_outcome`. Iteration is server-side, never a contract loop.
- Calls `process_payout` with raw stellar-sdk (build → simulate → assemble → sign relayer
  → submit → poll). Manual ScVal is used because the NEW `process_payout` isn't in the
  deployed contract yet, so the generated bindings don't have it.
- Retry-safe: does NOT retry in-band; the next run/interval is safe because the contract
  is idempotent (returns 0 if already paid). No double-pay even if a tx lands after a
  timeout.
- Flags/modes: `--watch`, `--market <ID>`; `bun run payout-worker` (once),
  `bun run payout-worker:watch`, `bun run payout-worker:dev`.
- Env vars (server-only, never `NEXT_PUBLIC_*`): `STELLAR_RELAYER_SECRET_KEY`,
  `STELLAR_RPC_URL`, `STELLAR_NETWORK_PASSPHRASE`, `CONTRACT_ADDRESS`, `POLL_INTERVAL_MS`.

**Key gotchas learned:**
- `Address` from `@stellar/stellar-sdk` root: `new Address(addr).toScVal()` → `ScVal`
  (for contract Address args). In v17 it's re-exported via `export * from "./base/index.js"`.
- `contract.call(method, ...args)` requires `args` typed as `xdr.ScVal[]` — a bare
  `unknown[]` fails `next build` type-check ("Argument of type 'unknown' is not assignable
  to parameter of type 'ScVal'").
- Worker file located in `client/workers/` is type-checked by `next build` (`**/*.ts` in
  tsconfig) but not bundled (not imported by any page). Must compile cleanly.
- `try_`-prefixed client calls return `Result<Result<T, ContractError>, HostError>`; a
  contract panic surfaces as the OUTER `Err(HostError)`. Use `assert!(x.try_foo(...).is_err())`
  or `#[should_panic]`, not `assert_eq!(..., Err(Ok(Error::X)))`, which mismatches types.
- `Keypair.fromSecret(process.env.X!)` + `relayer.publicKey()` for server-side auth.
- worker `simulateRead`/`signAndSubmit` need the relayer's REAL on-chain sequence number
  (from `server.getAccount`) for write txs, or they're rejected on submit.

**Test status:** `cargo test` 12/12 (added test_relayer_full_flow, loser, non-relayer,
before-resolution, and full A+B/C-loser flow); `bun test` 26/26; `bun run build` green.
The old deployed contract (CBX2ZCAC...6FBC) predated `process_payout`. It has since been
superseded by a full redeploy at
`CCZ5TI5VTS36QTZ57X2FLQCGDNTGDD3WUSI7WK7LDZAMOU6TNIJAIEBZ`
(contains process_payout + get_is_claimed + multi-bet aggregation + configure_relayer).

## (previous entries below)

## 2026-08-29 — "Preview not showing": entire scaffold set reverted (globals.css + layout + page + Navbar)

**Symptom:** preview rendered only a broken hello-world page ("Stellar App / Say hello") —
after the `contract` module fix, the build passed but the app was not the OracleBet app.

**Root cause:** not just `hooks/contract.ts` — the create-next-app scaffold reversion had
replaced FOUR files while every OracleBet component/hook/test survived:
1. `src/app/globals.css` — bare scaffold. All OracleBet CSS was missing: `@custom-variant
   dark (&:where(.dark, .dark *))`, `.font-pixel`, `.mc-btn` + color modifiers
   (`.mc-green`/`.mc-stone`/`.mc-dirt`/`.mc-wood`/`.mc-gold`/`.mc-grass`), `.mc-panel`,
   `.mc-square`, `.mc-grid`/`.mc-grid-light`, `.view-enter`, `.theme-transition`, the
   animated character (`.mc-char*` + keyframes `mc-walk-x`/`mc-bob`/`mc-swing`/
   `mc-swing-leg`) and the `--mc-*` palette tokens. Result: components rendered unstyled
   and `dark:` variants were dead (no `.dark` class variant → every `dark:` class was
   compiled against `prefers-color-scheme` only, invisible to the toggle).
2. `src/app/layout.tsx` — no `--font-mc-pixel` (Press_Start_2P), no pre-hydration
   dark-mode script, title "Stellar App".
3. `src/app/page.tsx` — scaffold `<Navbar/> + <Contract/>` hello-world instead of the
   LoginScreen-gated OracleBet dashboard (StatsBar/SearchFilter/MarketCard grid/
   MarketDetail/CreateMarket/EventFeed/MyBets).
4. `src/components/Navbar.tsx` — scaffold "Stellar App" nav instead of the OracleBet
   navbar (logo, WalletButton, NetworkBadge, DarkModeToggle, + New Market).

**Fixes (all restored):**
1. Rewrote `globals.css` (Tailwind v4): `@custom-variant dark` for class-based dark
   mode, full `.mc-*` component set, character keyframes, `--mc-*` tokens, smooth
   `.theme-transition`. Verified compiled output contains `.mc-btn`, `.font-pixel`,
   `mc-walk-x` and `:where(.dark,.dark *)` variant rules.
2. `layout.tsx`: `Press_Start_2P` → `--font-mc-pixel`; inline pre-hydration script that
   adds `.dark` to `<html>` from `localStorage["theme"]` (fallback system scheme);
   metadata title "OracleBet".
3. `page.tsx`: full OracleBet dashboard — hidden behind `LoginScreen` until
   `wallet.address && wallet.state === "success"`; view state machine
   (dashboard/detail/create); `handleMarketCreated` = goHome + `refetch()` +
   `refreshKey++` so the new market + event feed update immediately; filter/sort via
   SearchFilter; loading skeletons + error/retry + empty states.
4. `Navbar.tsx`: OracleBet brand, `WalletButton` (shared wallet), `NetworkBadge`,
   `DarkModeToggle`, `+ New Market` button.
5. NetworkBadge: `text-white` was being overridden by `.mc-gold`'s `color` (defined after
   the Tailwind import) — added `color: "#fff"` inline (per earlier convention).
6. `Contract.tsx` (scaffold hello-world) left in place, harmless and unreferenced.

**Verification:** `bun run build` green; `bun test` 26/26; served HTML now contains
`<title>OracleBet</title>`, "Connect your wallet", "Bet on the outcome of…" and no
trace of the scaffold ("Say hello"/"Stellar App").

## 2026-08-29 — "Module not found: Can't resolve 'contract'" + 5 flaky hooks tests (final fixes)

**Error 1 (build):** `Module not found: Can't resolve 'contract'` from
`src/lib/contract.ts` — the `contract` file: dependency copy in
`node_modules/contract` was missing `dist/`. Bun COPIES (not symlinks) `file:`
deps into node_modules at install time, so if `packages/contract/dist/` doesn't
exist when `bun install` runs, the copy never gets built output.

**Fixes:**
1. `rm -rf node_modules/contract && bun install` re-materializes the copy. A plain
   re-run `bun install` ALSO refreshes the copy when the source changed (verified) —
   no `rm` needed for repeat refreshes.
2. Self-healing scripts in `client/package.json`: `predev`/`prebuild` =
   `test -d node_modules/contract/dist || (bunx tsc -p packages/contract && bun install)` —
   stale/missing dist is rebuilt and the copy refreshed automatically before
   `next dev`/`next build`.
3. Gotcha: Bun does NOT run the root package's `preinstall`/`prepare`/`postinstall`
   lifecycle scripts on `bun install` — do not rely on them for this. Use the
   predev/prebuild trick above instead.
4. Build the package with `bunx tsc -p packages/contract` from the client root
   (plain `tsc` fails here: no `node` binary).

**Error 2 (tests):** full `bun test` failed 5 `hooks.test.ts` cases (useWallet
connect/error, useMarkets init/fetch, useMarket null) that each pass in isolation.
Root cause is NOT `mock.module` "leaking by value" — it's **inheritance of mock
registrations**: when test files share one process (bare `bun test` = shared
global, since bunfig `[test] isolate = true` is NOT supported — Bun #38215, fixed
CLI-side only), a file that does NOT register its own
`mock.module("@/hooks/contract")` INHERITS the registration another file made. So
components.test.tsx's hooks mock silently replaced the real hooks in hooks.test.ts
(`useMarkets` became `() => ({})` → `loading` undefined; `useWallet` stuck at
"idle"). Verified empirically with minimal repros: per-file re-registration wins,
but never-registered paths inherit from other files.

**Fixes:**
1. `hooks.test.ts` now imports the real module via a query-suffixed specifier:
   `await import("@/hooks/contract?real")` — a different specifier creates a fresh,
   un-mocked module instance, so the file works in BOTH shared and isolated runs,
   order-independently.
2. Added `"test": "bun test --isolate"` script (documented isolation mode) for a
   robust default entrypoint.
3. Result: `bun test` (bare) 26/26 and `bun run test` 26/26; `bun run build` green
   even from a fresh-install stale state.

## 2026-08-28 — "Type error: Module has no exported member 'useTransaction'" + build fixes

**Root cause:** `src/hooks/contract.ts` had been reverted to the minimal create-next-app
scaffold (only `sayHello`, `contractStatus`, `connectWallet`, …) while the rest of the
OracleBet UI still imports a rich hook API from `@/hooks/contract`, so `next build`
("Running TypeScript") failed with `Module '"@/hooks/contract"' has no exported member
'useTransaction'` for every component. Navbar/Contract used the scaffold exports, but
CreateMarket/WalletButton/MarketDetail/EventFeed needed the full API — so `next build`
type-checks the whole include set, not just the page tree.

**Fixes:**
1. Rebuilt `src/hooks/contract.ts` with the full OracleBet surface:
   `useWallet` (state/address/error/connect/disconnect via `@/lib/wallet`
   `checkFreighterConnection`), `useMarkets`, `useMarket`, `useUserBet`, `useConfig`,
   `useTransaction` (txState/execute/reset via `@/lib/wallet` `signAndSendTransaction`),
   `useEvents`, and XDR builders `createMarketTx`/`placeBetTx`/`claimWinningsTx`/
   `closeMarketTx` that return an XDR string for `execute()` to sign.
   XDR is produced manually (not via generated client): `Contract.call` + simulate +
   `rpc.assembleTransaction(...).build().toXDR()`. Event names decoded via
   `scValToNative(topic[0])`; first-load backfill lookback = 2000 ledgers.
2. `src/lib/contract.ts` imports `"contract"` (the generated OracleBet bindings), but the
   package was neither a dependency nor built. Added `"contract": "file:packages/contract"`
   to `client/package.json`, then `bun install`. Bun copies (not symlinks) `file:` deps, so
   build `packages/contract` (via `bunx tsc`, since plain `tsc` fails with `node: No such
   file or directory` in this env) BEFORE `bun install`, otherwise the copy lacks `dist/`.
3. `test-setup.ts` lives at project root and is preloaded by `bunfig.toml` for `bun test`,
   but `next build` type-checks it too (tsconfig includes `**/*.ts`) and failed on
   `Cannot find module 'happy-dom'`. Installed `happy-dom` as a devDependency.
4. Tests also needed `@testing-library/react`, `@testing-library/jest-dom`, `@types/bun`
   (all devDeps) — they were absent from lock/node_modules.

**Test env gotcha (unchanged):** full `bun test` still fails 5 `hooks.test.ts` cases because
`components.test.tsx`'s `mock.module("@/hooks/contract", …)` leaks across files; each file
passes in isolation (`hooks.test.ts` 6/6, `components.test.tsx` 20/20). Pre-existing, not
caused by this change.

## 2026-08-27 — Market created but not visible on dashboard (OracleBet client)

**Root cause:** `@stellar/stellar-sdk/contract` Client builds transactions with a
`NULL_ACCOUNT` source when no `publicKey` is provided in `ClientOptions` or per-call
`MethodOptions` (see `lib/minimal/contract/utils.js` `getAccount`). `getContractClient()`
in `client/src/lib/contract.ts` passed no `publicKey`, so every write tx
(`create_market`, `place_bet`, `claim_winnings`, `close_market`) was built with the
NULL account as source. Freighter signed it, but the tx was invalid on-chain
(unfunded/unknown source), so the RPC rejected it — no market ever reached the contract
(`get_markets` returned `[]`, counter never advanced).

**Compounding bug:** `signAndSendTransaction` in `client/src/lib/wallet.ts` swallowed
failures — after polling `getTransaction` without SUCCESS/FAILED for 30s it returned the
hash anyway, so the UI showed "Market created successfully!" for a tx that never landed.

**Fixes:**
1. Pass `{ publicKey: <wallet-address> }` as MethodOptions to every state-changing
   generated client call in `client/src/hooks/contract.ts` (source must equal the
   address that `require_auth()`s).
2. Hardened `signAndSendTransaction`: throws on `sendTransaction` ERROR status and on
   unconfirmed timeout; only returns hash on confirmed SUCCESS.
3. `client/src/app/page.tsx`: `handleMarketCreated` = goHome + `refetch()` so the new
   market appears on the dashboard immediately.
4. `useMarket` now exposes `refetch`; MarketDetail refreshes pool/distribution after
   bet and claim.

**Verification note:** the deployed contract at CBX2ZCAC4BLWWYILUY6OQTOHEJKFKVWM6CGYJP2HTAQI2DCQ7ION6FBC
was initialized (config readable, testnet) but had never received any market (get_market(0) → Error #4).
This older instance was replaced by the 2026-08-31 redeploy at
`CCZ5TI5VTS36QTZ57X2FLQCGDNTGDD3WUSI7WK7LDZAMOU6TNIJAIEBZ`.

## 2026-08-27 — "Market created but not in Live Events feed" + dark mode + login (OracleBet client)

**1) Live Events feed missed markets/events.** Two bugs in `useEvents` (`hooks/contract.ts`):
- On first load `startLedger` was `latest.sequence` (the RPC tip), so it only scanned the
  current ledger and never found historical events (incl. freshly-created markets).
  FIX: initial "backfill" scan over a lookback window (`EVENT_HISTORY_LEDGERS = 2000`),
  then poll forward from `lastLedgerRef`.
- It compared `event.type` (always the raw RPC `"contract"`) against the friendly labels
  (`market_created`, `bet_placed`, …), so no event ever matched → generic fallback.
  FIX: decode the real Soroban event topic — `getEvents` returns `topic: xdr.ScVal[]` and
  `value: xdr.ScVal`; first topic elem is the event-name symbol. `scValToNative(topic[0])`
  gives the name string used by `EVENT_CONFIG`.
- `EventFeed` now takes a `refreshKey` prop; page increments it in `handleMarketCreated`
  so the feed refreshes immediately after creating a market.

**2) Dark/light toggle did nothing.** Tailwind v4 (`@import "tailwindcss"`) `dark:` variant
defaults to `prefers-color-scheme` media query, NOT the `.dark` class — toggling the class
had no effect. FIX: added `@custom-variant dark (&:where(.dark, .dark *));` to
`globals.css` and an inline pre-hydration <script> in `layout.tsx` that applies the stored/
system theme to `<html>` (avoids flash, persists choice). `DarkModeToggle` now reads the
class applied by that script.

**3) Login page gating.** New `LoginScreen.tsx`; `page.tsx` renders it whenever the wallet
isn't connected (`!wallet.address && wallet.state !== "success"`), so signing in with
Freighter happens up front before the dashboard.

**Test env gotcha:** In `hooks/contract.ts`, import `xdr`/`scValToNative` from
`@stellar/stellar-sdk` (NOT re-exported through the `contract` package). `bun test` mocks
`mock.module("contract", ...)` and fails to resolve named re-exports (`export * from
"@stellar/stellar-sdk"`) there → "Export named 'scValToNative' not found" + cascading hook
test failures. Running the SDK import directly avoids it.

**Pre-existing test flakiness (not caused by this change):** `bun test` (full suite) fails
5 `hooks.test.ts` cases because `components.test.tsx`'s `mock.module("@/hooks/contract", …)`
leaks across files. Each file passes in isolation (`bun test src/__tests__/hooks.test.ts`
→ 6/6, `components.test.tsx` → 20/20). Confirmed by restoring original code — same 5 fail
in the full suite.

## 2026-08-27 — Freighter "is not currently connected to Freighter" on tx confirm

**Error:** `preview-…-cloud.morph.so is not currently connected to Freighter` when
`signAndSendTransaction` ran. Root cause in `client/src/lib/wallet.ts`:
- `checkFreighterConnection` returned `"Freighter not installed"` whenever
  `isConnected()` was false — but `isConnected()` is false for ANY host not yet in
  Freighter's allowlist (first visit / new hostname), not only when Freighter is absent.
  So it bailed out and never called `requestAccess()` to prompt/authorize.
- `signAndSendTransaction` called `Freighter.signTransaction(...)` without first ensuring
  the site was authorized, and ignored the `{ signedTxXdr, signerAddress, error }` payload
  `signTransaction` returns — if signing failed, `signedTxXdr` is `""` (not a throw), which
  then failed confusingly downstream when building the `Transaction` from empty XDR.

**Fixes (wallet.ts):**
1. Added `ensureFreighterConnected()`: on `isConnected().error` → "Freighter not installed";
   on `isConnected()===false` → call `requestAccess()` (shows consent prompt) and verify it
   returned an account; on already-connected → `getAddress()`. Throws readable error.
2. `signAndSendTransaction` now calls `ensureFreighterConnected()` before signing, checks
   `signedTx.error`/empty `signedTxXdr`, and re-prompts once via `requestAccess()` + retries
   if the message matches `/not currently connected|not allowed|declined/i`. Only the
   confirmed rest of the submit/poll logic unchanged.
3. `@stellar/freighter-api` v6 `signTransaction`/`getAddress`/`requestAccess` return
   `{ … , error?: FreighterApiError }` (code+message) — they do NOT throw. Always check
   `.error`/empty fields. `isConnected()` returns `{ isConnected, error? }`.
4. `useWallet` auto-connections on mount still work; now genuinely prompts on first visit.

**Test impact:** none new — `hooks.test.ts` mocks `@/lib/wallet` entirely; the pre-existing
5 cross-file failures are unchanged and unrelated.

## 2026-08-27 — "Failed to read Freighter account" (next iteration of the same fix)

**Trigger:** `Freighter.getAddress()` returned `{ address: "", error: undefined }` (no error,
no address). My previous `ensureFreighterConnected` reached the added fallback after
`isConnected()` returned `true` (stale `window.freighter` static), skipped `requestAccess()`,
then `getAddress()` came back empty → vague "Failed to read Freighter account".

**Key SDK facts:**
- `Freighter.isConnected()` is unreliable: if `window.freighter` (a static bool set by the
  extension) is truthy it returns `{ isConnected: true }` with NO live extension check.
- `Freighter.getAddress()` → `requestPublicKey()`; when the content script/extension isn't
  actually reachable it can resolve to `{ publicKey: "", error: undefined }` — empty + no
  error, not a throw.
- So "is Connected" ≠ "can return an account". Use `getAddress()` as the authoritative read.

**Refined `ensureFreighterConnected()`:**
1. Call `Freighter.getAddress()` FIRST (authoritative). If it returns an address → done.
2. If empty: if there is an `error` and it is NOT an authorization error
   (`/not currently connected|not allowed|declined/`) → throw that raw error (don't prompt).
3. Otherwise (auth error OR empty-no-error) → call `Freighter.requestAccess()` to re-establish
   authorisation AND read the account; verify it returns an address, else throw an actionable
   message ("Freighter is installed, unlocked, and has a funded account selected").

Also note `requestPublicKey` needs the extension reachable — in this preview/iframe setup an
empty read usually means the content script isn't injected or the extension is locked, so the
`requestAccess()` re-establish step is what recovers the session.

## 2026-08-27 — Minecraft UI theme + animated character (OracleBet client)

Rethemed the whole OracleBet UI to a Minecraft-inspired look and added an animated character.
Conventions established (reusable, keep consistent):
- `globals.css`: pixel font helper `.font-pixel`; beveled Minecraft-GUI controls `.mc-btn`
  (hover brighten / active press-down / :disabled) + color modifiers `.mc-green`/`.mc-stone`/
  `.mc-dirt`/`.mc-wood`/`.mc-gold`; beveled panel `.mc-panel`; `.mc-square`; blocky grids
  `.mc-grid`/`.mc-grid-light`. Palette tokens in `:root` (`--mc-*`). Character + keyframes
  (`mc-walk-x`, `mc-bob`, `mc-swing`, `mc-swing-leg`) also live here.
- `layout.tsx`: loaded `Press_Start_2P` as `--font-mc-pixel` (add to `<html>` className).
- `MinecraftCharacter.tsx`: blocky Steve-like figure built from divs; walks across screen via
  the CSS `mc-walk-x` animation. Purely presentational. Rendered in the page hero and the
  LoginScreen hero.
- Theme recipe used across all components: dashed stone borders
  `border-[3px] border-dashed border-stone-500/40` for cards/panels; `mc-btn <color>` for all
  buttons; `font-pixel` on headings/badges/labels; replace blue/indigo/violet accents with the
  green/stone/amber/gold palette; beveled status badges via inline
  `boxShadow: inset 0 2px 0 0 #f0e6d2, ... inset 0 -2px 0 0 #4a3d2c` (light top/left, dark
  bottom/right).
- Gotcha: `mc-gold` sets `color:#3d2b00`; a `text-white` class may be overridden because the
  `.mc-gold` rule is defined AFTER the Tailwind import in globals.css. For white-on-gold
  badges prefer an inline `style={{ color:"#fff", ... }}`.
- Only className/style changed — no behavior/TS changed. `bun run build` and the 20
  `components.test.tsx` tests still pass.