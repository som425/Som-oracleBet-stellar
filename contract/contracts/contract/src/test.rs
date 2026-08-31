#![cfg(test)]
use super::*;
use soroban_sdk::testutils::{Address as _, Events, Ledger};
use soroban_sdk::{vec, xdr, Address, Env, String, Symbol};

fn config(env: &Env) -> Config {
    Config {
        platform_fee_bps: 250,
        min_bet: 1,
        max_bet: 1000000,
        bet_cooldown_secs: 0,
    }
}

fn setup(env: &Env) -> (Address, Address, Address) {
    let admin = Address::generate(env);
    let oracle = Address::generate(env);
    let user = Address::generate(env);
    (admin, oracle, user)
}

fn init(env: &Env, client: &ContractClient, admin: &Address, oracle: &Address) {
    client.initialize(admin, oracle, &config(env));
}

fn create_market(env: &Env, client: &ContractClient, creator: &Address) -> u32 {
    client.create_market(
        creator,
        &String::from_str(env, "Test Market?"),
        &String::from_str(env, "A test market description"),
        &(env.ledger().timestamp() + 1000),
        &vec![&env, String::from_str(env, "Yes"), String::from_str(env, "No")],
    )
}

#[test]
fn test_initialize() {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);
    let (admin, oracle, _) = setup(&env);
    client.initialize(&admin, &oracle, &config(&env));
    assert_eq!(client.get_admin(), admin);
    assert_eq!(client.get_oracle(), oracle);
    assert_eq!(client.get_paused(), false);
    assert!(client.get_markets().is_empty());
}

#[test]
#[should_panic(expected = "HostError: Error(Contract, #1)")]
fn test_already_initialized() {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);
    let (admin, oracle, _) = setup(&env);
    client.initialize(&admin, &oracle, &config(&env));
    client.initialize(&admin, &oracle, &config(&env));
}

#[test]
fn test_create_market() {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);
    let (admin, oracle, user) = setup(&env);
    init(&env, &client, &admin, &oracle);
    let id = create_market(&env, &client, &user);
    assert_eq!(id, 1);
    let m = client.get_market(&1);
    assert_eq!(m.question, String::from_str(&env, "Test Market?"));
    assert_eq!(m.status, MarketStatus::Open);
    assert_eq!(m.outcomes.len(), 2);
}

#[test]
fn test_create_market_increments_id() {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);
    let (admin, oracle, user) = setup(&env);
    init(&env, &client, &admin, &oracle);
    assert_eq!(create_market(&env, &client, &user), 1);
    assert_eq!(create_market(&env, &client, &user), 2);
    assert_eq!(create_market(&env, &client, &user), 3);
    assert_eq!(client.get_markets().len(), 3);
}

#[test]
fn test_get_markets() {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);
    let (admin, oracle, user) = setup(&env);
    init(&env, &client, &admin, &oracle);
    create_market(&env, &client, &user);
    create_market(&env, &client, &user);
    assert_eq!(client.get_markets().len(), 2);
}

#[test]
#[should_panic(expected = "HostError: Error(Contract, #11)")]
fn test_create_market_invalid_timestamp() {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);
    let (admin, oracle, user) = setup(&env);
    init(&env, &client, &admin, &oracle);
    client.create_market(
        &user,
        &String::from_str(&env, "Q"),
        &String::from_str(&env, "D"),
        &0u64,
        &vec![&env, String::from_str(&env, "A"), String::from_str(&env, "B")],
    );
}

#[test]
#[should_panic(expected = "HostError: Error(Contract, #4)")]
fn test_get_market_invalid() {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);
    let (admin, oracle, _) = setup(&env);
    init(&env, &client, &admin, &oracle);
    client.get_market(&999);
}

#[test]
fn test_place_bet() {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);
    let (admin, oracle, user) = setup(&env);
    init(&env, &client, &admin, &oracle);
    let id = create_market(&env, &client, &user);
    client.place_bet(&user, &id, &0, &100);
    let m = client.get_market(&id);
    assert_eq!(m.total_bet, 100);
    let bet = client.get_user_bet(&user, &id);
    assert_eq!(bet.amount, 100);
    assert_eq!(bet.outcome, 0);
}

#[test]
#[should_panic(expected = "HostError: Error(Contract, #8)")]
fn test_place_bet_below_min() {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);
    let (admin, oracle, user) = setup(&env);
    init(&env, &client, &admin, &oracle);
    let id = create_market(&env, &client, &user);
    client.place_bet(&user, &id, &0, &0);
}

#[test]
#[should_panic(expected = "HostError: Error(Contract, #7)")]
fn test_place_bet_invalid_outcome() {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);
    let (admin, oracle, user) = setup(&env);
    init(&env, &client, &admin, &oracle);
    let id = create_market(&env, &client, &user);
    client.place_bet(&user, &id, &5, &100);
}

#[test]
#[should_panic(expected = "HostError: Error(Contract, #14)")]
fn test_double_bet_same_market() {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);
    let (admin, oracle, user) = setup(&env);
    init(&env, &client, &admin, &oracle);
    let id = create_market(&env, &client, &user);
    client.place_bet(&user, &id, &0, &100);
    client.place_bet(&user, &id, &0, &100);
}

#[test]
fn test_close_market() {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);
    let (admin, oracle, user) = setup(&env);
    init(&env, &client, &admin, &oracle);
    // market closes in the past relative to a future ledger
    client.create_market(
        &user,
        &String::from_str(&env, "Q"),
        &String::from_str(&env, "D"),
        &(env.ledger().timestamp() + 1),
        &vec![&env, String::from_str(&env, "A"), String::from_str(&env, "B")],
    );
    env.ledger().set_timestamp(env.ledger().timestamp() + 2);
    client.close_market(&1);
    assert_eq!(client.get_market(&1).status, MarketStatus::Closed);
}

#[test]
fn test_resolve_market() {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);
    let (admin, oracle, user) = setup(&env);
    init(&env, &client, &admin, &oracle);
    client.create_market(
        &user,
        &String::from_str(&env, "Q"),
        &String::from_str(&env, "D"),
        &(env.ledger().timestamp() + 1),
        &vec![&env, String::from_str(&env, "A"), String::from_str(&env, "B")],
    );
    env.ledger().set_timestamp(env.ledger().timestamp() + 2);
    client.close_market(&1);
    client.resolve_market(&oracle, &1, &0);
    let m = client.get_market(&1);
    assert_eq!(m.status, MarketStatus::Resolved);
    assert_eq!(m.winning_outcome, 0);
}

#[test]
fn test_claim_winnings() {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);
    let (admin, oracle, user) = setup(&env);
    init(&env, &client, &admin, &oracle);
    client.create_market(
        &user,
        &String::from_str(&env, "Q"),
        &String::from_str(&env, "D"),
        &(env.ledger().timestamp() + 1),
        &vec![&env, String::from_str(&env, "A"), String::from_str(&env, "B")],
    );
    // second bettor bets against
    let loser = Address::generate(&env);
    client.place_bet(&user, &1, &0, &100);
    client.place_bet(&loser, &1, &1, &100);
    env.ledger().set_timestamp(env.ledger().timestamp() + 2);
    client.close_market(&1);
    client.resolve_market(&oracle, &1, &0);
    let winnings = client.claim_winnings(&user, &1);
    // pool = 200 - fee(5) = 195, user bet 100 of winning 100 => 195
    assert_eq!(winnings, 195);
}

#[test]
#[should_panic(expected = "HostError: Error(Contract, #9)")]
fn test_double_claim() {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);
    let (admin, oracle, user) = setup(&env);
    init(&env, &client, &admin, &oracle);
    client.create_market(
        &user,
        &String::from_str(&env, "Q"),
        &String::from_str(&env, "D"),
        &(env.ledger().timestamp() + 1),
        &vec![&env, String::from_str(&env, "A"), String::from_str(&env, "B")],
    );
    client.place_bet(&user, &1, &0, &100);
    env.ledger().set_timestamp(env.ledger().timestamp() + 2);
    client.close_market(&1);
    client.resolve_market(&oracle, &1, &0);
    client.claim_winnings(&user, &1);
    client.claim_winnings(&user, &1);
}

#[test]
fn test_pause_unpause() {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);
    let (admin, oracle, _) = setup(&env);
    init(&env, &client, &admin, &oracle);
    client.pause(&admin);
    assert_eq!(client.get_paused(), true);
    client.unpause(&admin);
    assert_eq!(client.get_paused(), false);
}

#[test]
#[should_panic(expected = "HostError: Error(Contract, #12)")]
fn test_create_market_while_paused() {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);
    let (admin, oracle, user) = setup(&env);
    init(&env, &client, &admin, &oracle);
    client.pause(&admin);
    create_market(&env, &client, &user);
}

#[test]
fn test_get_user_bet() {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);
    let (admin, oracle, user) = setup(&env);
    init(&env, &client, &admin, &oracle);
    let id = create_market(&env, &client, &user);
    client.place_bet(&user, &id, &1, &50);
    let bet = client.get_user_bet(&user, &id);
    assert_eq!(bet.outcome, 1);
    assert_eq!(bet.amount, 50);
}

#[test]
fn test_get_market_bets() {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);
    let (admin, oracle, user) = setup(&env);
    init(&env, &client, &admin, &oracle);
    let id = create_market(&env, &client, &user);
    let u2 = Address::generate(&env);
    client.place_bet(&user, &id, &0, &100);
    client.place_bet(&u2, &id, &1, &200);
    assert_eq!(client.get_market_bets(&id).len(), 2);
}

#[test]
fn test_configure_oracle() {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);
    let (admin, oracle, _) = setup(&env);
    init(&env, &client, &admin, &oracle);
    let new_o = Address::generate(&env);
    client.configure_oracle(&admin, &new_o);
    assert_eq!(client.get_oracle(), new_o);
}

#[test]
fn test_update_config() {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);
    let (admin, oracle, _) = setup(&env);
    init(&env, &client, &admin, &oracle);
    let mut cfg = config(&env);
    cfg.platform_fee_bps = 100;
    client.update_config(&admin, &cfg);
    assert_eq!(client.get_config().platform_fee_bps, 100);
}

#[test]
fn test_events_emitted() {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);
    let (admin, oracle, user) = setup(&env);
    init(&env, &client, &admin, &oracle);
    let id = create_market(&env, &client, &user);
    client.place_bet(&user, &id, &0, &100);

    let events = env.events().all();
    let raw = events.events();
    assert_eq!(raw.len(), 2);
    let xdr::ContractEventBody::V0(ev0) = &raw[0].body;
    let sym0: Symbol = match ev0.topics.get(0).unwrap() {
        xdr::ScVal::Symbol(s) => Symbol::new(&env, &s.to_utf8_string().unwrap()),
        _ => panic!("expected symbol"),
    };
    assert_eq!(sym0, Symbol::new(&env, "market_created"));
    let xdr::ContractEventBody::V0(ev1) = &raw[1].body;
    let sym1: Symbol = match ev1.topics.get(0).unwrap() {
        xdr::ScVal::Symbol(s) => Symbol::new(&env, &s.to_utf8_string().unwrap()),
        _ => panic!("expected symbol"),
    };
    assert_eq!(sym1, Symbol::new(&env, "bet_placed"));
}
