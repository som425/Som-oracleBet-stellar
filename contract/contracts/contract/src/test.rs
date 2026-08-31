#![cfg(test)]
use super::*;
use soroban_sdk::testutils::{Address as _, Ledger};
use soroban_sdk::token::StellarAssetClient;
use soroban_sdk::{Env, String, Vec as SorobanVec};

/// Registers the contract and a test token, returns (env, contract_id, admin, oracle, u1, u2).
fn setup() -> (Env, Address, Address, Address, Address, Address) {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let oracle = Address::generate(&env);
    let user1 = Address::generate(&env);
    let user2 = Address::generate(&env);
    let token_addr = env.register_stellar_asset_contract(admin.clone());
    let config = Config {
        platform_fee_bps: 100, // 1 %
        min_bet: 100,
        max_bet: 10_000_000_000_000,
        bet_cooldown_secs: 0,
        token: token_addr.clone(),
    };
    let contract_id = env.register(Contract, ());
    // Move funds: users and the contract need balance to transfer between them.
    StellarAssetClient::new(&env, &token_addr).mint(&user1, &1_000_000_000_000);
    StellarAssetClient::new(&env, &token_addr).mint(&user2, &1_000_000_000_000);
    StellarAssetClient::new(&env, &token_addr).mint(&contract_id, &1_000_000_000_000);
    // Initialize the contract (admin, oracle, config).
    let client = ContractClient::new(&env, &contract_id);
    client.initialize(&admin, &oracle, &config);
    (env, contract_id, admin, oracle, user1, user2)
}

fn outcomes(env: &Env) -> SorobanVec<String> {
    SorobanVec::from_array(env, [String::from_str(env, "YES"), String::from_str(env, "NO")])
}

/// Create market, place bets as specified, then close + resolve.
fn setup_market(
    env: &Env,
    client: &ContractClient<'_>,
    creator: &Address,
    oracle: &Address,
    yes_amount: i128,
    no_amount: i128,
    user1: &Address,
    user2: &Address,
    winning: u32,
) -> u32 {
    let close = env.ledger().timestamp() + 100;
    let market_id = client.create_market(
        creator,
        &String::from_str(env, "Will it rain?"),
        &String::from_str(env, "Desc"),
        &close,
        &outcomes(env),
    );
    if yes_amount > 0 {
        client.place_bet(user1, &market_id, &0, &yes_amount);
    }
    if no_amount > 0 {
        client.place_bet(user2, &market_id, &1, &no_amount);
    }
    // Advance ledger past closing time.
    env.ledger().with_mut(|l| l.timestamp = close + 1);
    client.close_market(&market_id);
    client.resolve_market(oracle, &market_id, &winning);
    market_id
}

// ──────────────────────────────────────────────
// Payout tests
// ──────────────────────────────────────────────

#[test]
fn test_winner_payout() {
    let (env, contract_id, admin, oracle, user1, user2) = setup();
    let client = ContractClient::new(&env, &contract_id);
    // YES pool = 30_000_000, NO pool = 70_000_000, total = 100_000_000
    // Fee = 100_000_000 * 100 / 10_000 = 1_000_000
    // Pool  = 99_000_000
    // user1 bet 30_000_000 on YES (winning) => payout = 99_000_000 * 30_000_000 / 30_000_000 = 99_000_000
    let mid = setup_market(
        &env, &client, &admin, &oracle,
        30_000_000, 70_000_000, &user1, &user2, 0,
    );
    let payout = client.claim_winnings(&user1, &mid);
    assert_eq!(payout, 99_000_000);

    let market = client.get_market(&mid);
    assert_eq!(market.winning_pool, 30_000_000);
    assert_eq!(market.status, MarketStatus::Resolved);
}

#[test]
#[should_panic(expected = "HostError: Error(Contract, #7)")]
fn test_loser_no_payout() {
    let (env, contract_id, admin, oracle, user1, user2) = setup();
    let client = ContractClient::new(&env, &contract_id);
    let mid = setup_market(
        &env, &client, &admin, &oracle,
        30_000_000, 70_000_000, &user1, &user2, 0,
    );
    // user2 bet on NO (outcome 1) but YES (0) won — should panic InvalidOutcome.
    client.claim_winnings(&user2, &mid);
}

#[test]
fn test_multiple_winners() {
    let (env, contract_id, admin, oracle, user1, user2) = setup();
    let client = ContractClient::new(&env, &contract_id);
    // user1 bets 10_000_000 on YES
    // user2 bets 20_000_000 on YES
    // total YES pool = 30_000_000, total pool = 30_000_000
    // Fee = 30_000_000 * 100 / 10_000 = 300_000
    // Pool = 29_700_000
    let close = env.ledger().timestamp() + 100;
    let mid = client.create_market(
        &admin,
        &String::from_str(&env, "Both on YES"),
        &String::from_str(&env, "Desc"),
        &close,
        &outcomes(&env),
    );
    client.place_bet(&user1, &mid, &0, &10_000_000);
    client.place_bet(&user2, &mid, &0, &20_000_000);

    env.ledger().with_mut(|l| l.timestamp = close + 1);
    client.close_market(&mid);
    client.resolve_market(&oracle, &mid, &0); // YES wins

    let p1 = client.claim_winnings(&user1, &mid);
    let p2 = client.claim_winnings(&user2, &mid);
    // user1: 29_700_000 * 10_000_000 / 30_000_000 = 9_900_000
    assert_eq!(p1, 9_900_000);
    // user2: 29_700_000 * 20_000_000 / 30_000_000 = 19_800_000
    assert_eq!(p2, 19_800_000);
}

#[test]
#[should_panic(expected = "HostError: Error(Contract, #9)")]
fn test_double_payout_prevention() {
    let (env, contract_id, admin, oracle, user1, user2) = setup();
    let client = ContractClient::new(&env, &contract_id);
    let mid = setup_market(
        &env, &client, &admin, &oracle,
        30_000_000, 70_000_000, &user1, &user2, 0,
    );
    client.claim_winnings(&user1, &mid);
    // Second claim should panic AlreadyClaimed (#9).
    client.claim_winnings(&user1, &mid);
}

#[test]
fn test_outcome_pool_tracking() {
    let (env, contract_id, admin, oracle, user1, user2) = setup();
    let client = ContractClient::new(&env, &contract_id);
    let mid = setup_market(
        &env, &client, &admin, &oracle,
        30_000_000, 70_000_000, &user1, &user2, 0,
    );
    assert_eq!(client.get_outcome_pool(&mid, &0), 30_000_000);
    assert_eq!(client.get_outcome_pool(&mid, &1), 70_000_000);
}

#[test]
#[should_panic(expected = "HostError: Error(Contract, #6)")]
fn test_claim_before_resolution() {
    let (env, contract_id, admin, _oracle, user1, _user2) = setup();
    let client = ContractClient::new(&env, &contract_id);
    // Only close, don't resolve.
    let close = env.ledger().timestamp() + 100;
    let mid = client.create_market(
        &admin,
        &String::from_str(&env, "Q"),
        &String::from_str(&env, "D"),
        &close,
        &outcomes(&env),
    );
    client.place_bet(&user1, &mid, &0, &10_000_000);
    env.ledger().with_mut(|l| l.timestamp = close + 1);
    client.close_market(&mid);
    // Market is Closed, not Resolved — should panic MarketAlreadyResolved (#6).
    client.claim_winnings(&user1, &mid);
}

#[test]
fn test_zero_fee_payout() {
    let (env, contract_id, admin, oracle, user1, user2) = setup();
    let client = ContractClient::new(&env, &contract_id);
    // Update config to 0 % fee.
    let cfg = client.get_config();
    let zero_fee = Config {
        platform_fee_bps: 0,
        min_bet: 100,
        max_bet: 10_000_000_000_000,
        bet_cooldown_secs: 0,
        token: cfg.token,
    };
    client.update_config(&admin, &zero_fee);

    let mid = setup_market(
        &env, &client, &admin, &oracle,
        50_000_000, 50_000_000, &user1, &user2, 0,
    );
    // 0 % fee => pool = 100_000_000, user1 gets full proportional share.
    let payout = client.claim_winnings(&user1, &mid);
    assert_eq!(payout, 100_000_000);
}

// ──────────────────────────────────────────────
// Automation / relayer payout tests
// ──────────────────────────────────────────────

#[test]
fn test_relayer_full_flow() {
    let (env, contract_id, admin, oracle, user1, user2) = setup();
    let client = ContractClient::new(&env, &contract_id);
    // Dedicated server-side relayer account.
    let relayer = Address::generate(&env);
    client.configure_relayer(&admin, &relayer);

    // Market: A and B both bet YES (weighted). Both are winners (test the
    // "two winners both receive correct payout" case directly).
    let close = env.ledger().timestamp() + 100;
    let mid = client.create_market(
        &admin,
        &String::from_str(&env, "Automation YES market"),
        &String::from_str(&env, "Desc"),
        &close,
        &outcomes(&env),
    );
    // A bets 10,000,000 on YES; B bets 20,000,000 on YES.
    client.place_bet(&user1, &mid, &0, &10_000_000);
    client.place_bet(&user2, &mid, &0, &20_000_000);

    env.ledger().with_mut(|l| l.timestamp = close + 1);
    client.close_market(&mid);
    client.resolve_market(&oracle, &mid, &0); // YES wins

    // Worker discovers bettors via existing storage indexing (get_market_bets).
    let bets = client.get_market_bets(&mid);
    assert_eq!(bets.len(), 2);

    // Worker processes payout for A.
    let pa = client.process_payout(&relayer, &user1, &mid);
    // Fee 1% = 300,000; pool 29,700,000; A: 29_700_000 * 10M / 30M = 9,900,000
    assert_eq!(pa, 9_900_000);

    // Worker processes payout for B.
    let pb = client.process_payout(&relayer, &user2, &mid);
    // B: 29_700_000 * 20M / 30M = 19,800,000
    assert_eq!(pb, 19_800_000);

    // Worker Run #2 — must NOT double-pay (idempotent skip returns 0).
    assert_eq!(client.process_payout(&relayer, &user1, &mid), 0);
    assert_eq!(client.process_payout(&relayer, &user2, &mid), 0);

    // A manual claim after automation is also blocked (AlreadyClaimed).
    assert!(client.try_claim_winnings(&user1, &mid).is_err());

    // Payout status getter: winner A is now claimed (paid).
    assert!(client.get_is_claimed(&user1, &mid));
    assert!(client.get_is_claimed(&user2, &mid));
}

#[test]
fn test_get_is_claimed_status() {
    let (env, contract_id, admin, oracle, user1, user2) = setup();
    let client = ContractClient::new(&env, &contract_id);
    let mid = setup_market(
        &env, &client, &admin, &oracle,
        30_000_000, 70_000_000, &user1, &user2, 0, // YES wins; user1 = winner
    );
    // Not claimed yet → false (winner payout is PENDING).
    assert!(!client.get_is_claimed(&user1, &mid));
    // Loser is never "claimed" → false.
    assert!(!client.get_is_claimed(&user2, &mid));

    client.claim_winnings(&user1, &mid);
    // After claiming → true (PAID).
    assert!(client.get_is_claimed(&user1, &mid));
}

#[test]
#[should_panic(expected = "HostError: Error(Contract, #7)")]
fn test_relayer_cannot_pay_loser() {
    let (env, contract_id, admin, oracle, user1, user2) = setup();
    let client = ContractClient::new(&env, &contract_id);
    let relayer = Address::generate(&env);
    client.configure_relayer(&admin, &relayer);

    let mid = setup_market(
        &env, &client, &admin, &oracle,
        30_000_000, 70_000_000, &user1, &user2, 0, // YES wins, user2 on NO
    );
    // Relayer passing a loser panics InvalidOutcome (#7) — cannot pay losers.
    client.process_payout(&relayer, &user2, &mid);
}

#[test]
#[should_panic(expected = "HostError: Error(Contract, #10)")]
fn test_non_relayer_cannot_trigger_payout() {
    let (env, contract_id, admin, oracle, user1, user2) = setup();
    let client = ContractClient::new(&env, &contract_id);
    let relayer = Address::generate(&env);
    client.configure_relayer(&admin, &relayer);

    let mid = setup_market(
        &env, &client, &admin, &oracle,
        30_000_000, 70_000_000, &user1, &user2, 0,
    );
    // A random account is not the relayer — UnauthorizedOracle (#10).
    let mallory = Address::generate(&env);
    client.process_payout(&mallory, &user1, &mid);
}

#[test]
fn test_full_flow_a_b_paid_c_loser() {
    let (env, contract_id, admin, oracle, user1, user2) = setup();
    let client = ContractClient::new(&env, &contract_id);
    let relayer = Address::generate(&env);
    client.configure_relayer(&admin, &relayer);
    // Third bettor C bets on NO (loser).
    let user_c = Address::generate(&env);
    let token_addr = client.get_config().token;
    StellarAssetClient::new(&env, &token_addr).mint(&user_c, &1_000_000_000_000);

    // User A bets 10M YES, B bets 20M YES, C bets 30M NO.
    let close = env.ledger().timestamp() + 100;
    let mid = client.create_market(
        &admin,
        &String::from_str(&env, "A+B+C flow"),
        &String::from_str(&env, "Desc"),
        &close,
        &outcomes(&env),
    );
    client.place_bet(&user1, &mid, &0, &10_000_000);
    client.place_bet(&user2, &mid, &0, &20_000_000);
    client.place_bet(&user_c, &mid, &1, &30_000_000);

    env.ledger().with_mut(|l| l.timestamp = close + 1);
    client.close_market(&mid);
    client.resolve_market(&oracle, &mid, &0); // YES wins

    // Worker discovers bettors via get_market_bets (existing indexing).
    let bets = client.get_market_bets(&mid);
    assert_eq!(bets.len(), 3);

    // A and B each get correct proportional payout.
    // total = 60M, fee 1% = 600k, pool 59.4M, winning_pool = 30M
    assert_eq!(client.process_payout(&relayer, &user1, &mid), 19_800_000); // 59.4M*10/30
    assert_eq!(client.process_payout(&relayer, &user2, &mid), 39_600_000); // 59.4M*20/30

    // C is a loser — worker must skip; process_payout panics → HostError.
    assert!(client.try_process_payout(&relayer, &user_c, &mid).is_err());

    // Worker Run #2: A and B already paid — idempotent skip, no double payout.
    assert_eq!(client.process_payout(&relayer, &user1, &mid), 0);
    assert_eq!(client.process_payout(&relayer, &user2, &mid), 0);
}

#[test]
#[should_panic(expected = "HostError: Error(Contract, #6)")]
fn test_relayer_payout_before_resolution_blocked() {
    let (env, contract_id, admin, _oracle, user1, _user2) = setup();
    let client = ContractClient::new(&env, &contract_id);
    let relayer = Address::generate(&env);
    client.configure_relayer(&admin, &relayer);

    let close = env.ledger().timestamp() + 100;
    let mid = client.create_market(
        &admin,
        &String::from_str(&env, "Q"),
        &String::from_str(&env, "D"),
        &close,
        &outcomes(&env),
    );
    client.place_bet(&user1, &mid, &0, &10_000_000);
    env.ledger().with_mut(|l| l.timestamp = close + 1);
    client.close_market(&mid);
    // Closed, not resolved — process_payout panics (#6).
    client.process_payout(&relayer, &user1, &mid);
}

// ──────────────────────────────────────────────
// Multiple bets on the same market
// ──────────────────────────────────────────────

/// Helper: create an OPEN market and return (env-independent uses client).
fn open_market(env: &Env, client: &ContractClient<'_>, creator: &Address) -> u32 {
    let close = env.ledger().timestamp() + 1000;
    client.create_market(
        creator,
        &String::from_str(env, "Multi-bet market"),
        &String::from_str(env, "Desc"),
        &close,
        &outcomes(env),
    )
}

#[test]
fn test_multiple_bets_accumulate() {
    let (env, contract_id, admin, _oracle, user1, _user2) = setup();
    let client = ContractClient::new(&env, &contract_id);
    let mid = open_market(&env, &client, &admin);

    // User A: 2 XLM on YES then 3 XLM on YES (20M + 30M stroops).
    client.place_bet(&user1, &mid, &0, &20_000_000);
    client.place_bet(&user1, &mid, &0, &30_000_000);

    // Stored user bet is aggregated: 50_000_000 (NOT overwritten to 30M).
    let bet = client.get_user_bet(&user1, &mid);
    assert_eq!(bet.amount, 50_000_000);
    assert_eq!(bet.outcome, 0);

    // YES pool increased by both bets.
    assert_eq!(client.get_outcome_pool(&mid, &0), 50_000_000);

    // Market total_bet increased by both bets.
    let market = client.get_market(&mid);
    assert_eq!(market.total_bet, 50_000_000);

    // Only ONE bettor is recorded (single aggregated position).
    assert_eq!(client.get_market_bets(&mid).len(), 1);
}

#[test]
fn test_three_bets_cumulative_amount() {
    let (env, contract_id, admin, _oracle, user1, _user2) = setup();
    let client = ContractClient::new(&env, &contract_id);
    let mid = open_market(&env, &client, &admin);

    // 1 XLM + 2 XLM + 3 XLM on YES.
    client.place_bet(&user1, &mid, &0, &10_000_000);
    client.place_bet(&user1, &mid, &0, &20_000_000);
    client.place_bet(&user1, &mid, &0, &30_000_000);

    let bet = client.get_user_bet(&user1, &mid);
    assert_eq!(bet.amount, 60_000_000); // 6 XLM
    assert_eq!(client.get_outcome_pool(&mid, &0), 60_000_000);
    assert_eq!(client.get_market(&mid).total_bet, 60_000_000);
}

#[test]
#[should_panic(expected = "HostError: Error(Contract, #7)")]
fn test_changing_outcome_rejected() {
    let (env, contract_id, admin, _oracle, user1, _user2) = setup();
    let client = ContractClient::new(&env, &contract_id);
    let mid = open_market(&env, &client, &admin);

    // User A bets 5 XLM on YES (outcome 0).
    client.place_bet(&user1, &mid, &0, &50_000_000);
    // Attempting to switch to NO (outcome 1) must be rejected (InvalidOutcome #7).
    client.place_bet(&user1, &mid, &1, &20_000_000);
}

#[test]
#[should_panic(expected = "HostError: Error(Contract, #5)")]
fn test_second_bet_after_closing_time_rejected() {
    let (env, contract_id, admin, _oracle, user1, _user2) = setup();
    let client = ContractClient::new(&env, &contract_id);
    let close = env.ledger().timestamp() + 100;
    let mid = client.create_market(
        &admin,
        &String::from_str(&env, "Q"),
        &String::from_str(&env, "D"),
        &close,
        &outcomes(&env),
    );

    // First bet before close is allowed.
    client.place_bet(&user1, &mid, &0, &10_000_000);

    // Advance past closing_time — status is still OPEN (nobody closed it).
    env.ledger().with_mut(|l| l.timestamp = close + 1);

    // A second bet after closing_time must be rejected (MarketClosed #5),
    // even though stored status is still Open.
    client.place_bet(&user1, &mid, &0, &20_000_000);
}

#[test]
fn test_multiple_bets_payout_uses_aggregated_amount() {
    let (env, contract_id, admin, oracle, user1, user2) = setup();
    let client = ContractClient::new(&env, &contract_id);
    // Third bettor C on NO (loser).
    let user_c = Address::generate(&env);
    let token_addr = client.get_config().token;
    StellarAssetClient::new(&env, &token_addr).mint(&user_c, &1_000_000_000_000);

    let close = env.ledger().timestamp() + 100;
    let mid = client.create_market(
        &admin,
        &String::from_str(&env, "Payout multi-bet"),
        &String::from_str(&env, "Desc"),
        &close,
        &outcomes(&env),
    );
    // User A: YES 2 + YES 3 = 5 XLM aggregated (20M + 30M).
    client.place_bet(&user1, &mid, &0, &20_000_000);
    client.place_bet(&user1, &mid, &0, &30_000_000);
    // User B: YES 5 XLM (50M).
    client.place_bet(&user2, &mid, &0, &50_000_000);
    // User C: NO 10 XLM (100M).
    client.place_bet(&user_c, &mid, &1, &100_000_000);

    assert_eq!(client.get_user_bet(&user1, &mid).amount, 50_000_000);

    env.ledger().with_mut(|l| l.timestamp = close + 1);
    client.close_market(&mid);
    client.resolve_market(&oracle, &mid, &0); // YES wins

    // total = 200M, fee 1% = 2M, pool = 198M, winning_pool (YES) = 100M.
    // User A payout = 198M * 50M / 100M = 99M — uses the AGGREGATED 50M,
    // not the first (20M) or last (30M) bet alone.
    let payout_a = client.claim_winnings(&user1, &mid);
    assert_eq!(payout_a, 99_000_000);

    // User B = 198M * 50M / 100M = 99M.
    assert_eq!(client.claim_winnings(&user2, &mid), 99_000_000);
}

#[test]
fn test_relayer_multiple_bets_single_aggregated_payout_no_double() {
    let (env, contract_id, admin, oracle, user1, user2) = setup();
    let client = ContractClient::new(&env, &contract_id);
    let relayer = Address::generate(&env);
    client.configure_relayer(&admin, &relayer);

    let close = env.ledger().timestamp() + 100;
    let mid = client.create_market(
        &admin,
        &String::from_str(&env, "Relayer multi-bet"),
        &String::from_str(&env, "Desc"),
        &close,
        &outcomes(&env),
    );
    // User A bet in 3 tranches on YES: 1M + 2M + 3M = 6M stroops aggregated.
    client.place_bet(&user1, &mid, &0, &10_000_000);
    client.place_bet(&user1, &mid, &0, &20_000_000);
    client.place_bet(&user1, &mid, &0, &30_000_000);
    // User B: YES 4M.
    client.place_bet(&user2, &mid, &0, &40_000_000);

    env.ledger().with_mut(|l| l.timestamp = close + 1);
    client.close_market(&mid);
    client.resolve_market(&oracle, &mid, &0); // YES wins

    // Only ONE aggregated bet per user in the bettors index.
    let bets = client.get_market_bets(&mid);
    assert_eq!(bets.len(), 2);
    assert_eq!(client.get_user_bet(&user1, &mid).amount, 60_000_000);

    // total = 100M, fee 1% = 1M, pool = 99M, winning_pool (YES) = 100M.
    // User A payout = 99M * 60M / 100M = 59.4M.
    let p1 = client.process_payout(&relayer, &user1, &mid);
    assert_eq!(p1, 59_400_000);

    // Worker run #2 must NOT double-pay.
    assert_eq!(client.process_payout(&relayer, &user1, &mid), 0);
    assert!(client.get_is_claimed(&user1, &mid));
}
