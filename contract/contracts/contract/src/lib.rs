#![no_std]
use soroban_sdk::{contract, contracterror, contractimpl, contracttype, token, Address, Env, String, Symbol, Vec, panic_with_error};

// Native XLM (Stellar Asset Contract) address on testnet.
const XLM: &str = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    Unauthorized = 3,
    InvalidMarket = 4,
    MarketClosed = 5,
    MarketAlreadyResolved = 6,
    InvalidOutcome = 7,
    InvalidAmount = 8,
    AlreadyClaimed = 9,
    UnauthorizedOracle = 10,
    InvalidTimestamp = 11,
    ContractPaused = 12,
    InvalidFeeCollector = 13,
    CooldownNotElapsed = 14,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    pub platform_fee_bps: u32,
    pub min_bet: i128,
    pub max_bet: i128,
    pub bet_cooldown_secs: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum MarketStatus {
    Open,
    Closed,
    Resolved,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Market {
    pub id: u32,
    pub question: String,
    pub description: String,
    pub creator: Address,
    pub outcomes: Vec<String>,
    pub closes_at: u64,
    pub created_at: u64,
    pub status: MarketStatus,
    pub winning_outcome: u32,
    pub total_bet: i128,
    pub resolved_at: u64,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Bet {
    pub user: Address,
    pub market_id: u32,
    pub outcome: u32,
    pub amount: i128,
}

#[contracttype]
pub enum DataKey {
    Admin,
    Oracle,
    OracleContract,
    Initialized,
    Paused,
    FeeCollector,
    MarketCounter,
    Market(u32),
    UserBet(Address, u32),
    MarketBettors(u32),
    Claimed(Address, u32),
    Config,
    MarketIds,
}

#[contract]
pub struct Contract;

#[contractimpl]
impl Contract {
    pub fn initialize(env: Env, admin: Address, oracle: Address, config: Config) {
        if env.storage().instance().has(&DataKey::Initialized) {
            panic_with_error!(&env, Error::AlreadyInitialized);
        }
        env.storage().instance().set(&DataKey::Initialized, &true);
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Oracle, &oracle);
        env.storage().instance().set(&DataKey::Paused, &false);
        env.storage().instance().set(&DataKey::MarketIds, &Vec::<u32>::new(&env));
        env.storage().instance().set(&DataKey::MarketCounter, &0u32);
        env.storage().persistent().set(&DataKey::Config, &config);
    }

    fn require_initialized(env: &Env) {
        if !env.storage().instance().has(&DataKey::Initialized) {
            panic_with_error!(env, Error::NotInitialized);
        }
    }

    fn require_admin(env: &Env, admin: &Address) {
        Self::require_initialized(env);
        let stored: Address = env.storage().instance().get(&DataKey::Admin).unwrap();
        if stored != *admin {
            panic_with_error!(env, Error::Unauthorized);
        }
        admin.require_auth();
    }

    fn require_oracle(env: &Env, oracle: &Address) {
        Self::require_initialized(env);
        let stored: Address = env.storage().instance().get(&DataKey::Oracle).unwrap();
        if stored != *oracle {
            panic_with_error!(env, Error::UnauthorizedOracle);
        }
        oracle.require_auth();
    }

    fn require_not_paused(env: &Env) {
        let paused: bool = env.storage().instance().get(&DataKey::Paused).unwrap_or(false);
        if paused {
            panic_with_error!(env, Error::ContractPaused);
        }
    }

    fn load_market(env: &Env, id: u32) -> Market {
        env.storage()
            .persistent()
            .get(&DataKey::Market(id))
            .unwrap_or_else(|| panic_with_error!(env, Error::InvalidMarket))
    }

    fn store_market(env: &Env, market: &Market) {
        env.storage().persistent().set(&DataKey::Market(market.id), market);
    }

    fn xlm(env: &Env) -> Address {
        Address::from_str(env, XLM)
    }

    pub fn create_market(
        env: Env,
        creator: Address,
        question: String,
        description: String,
        closes_at: u64,
        outcomes: Vec<String>,
    ) -> u32 {
        creator.require_auth();
        Self::require_initialized(&env);
        Self::require_not_paused(&env);
        if closes_at <= env.ledger().timestamp() {
            panic_with_error!(&env, Error::InvalidTimestamp);
        }
        if outcomes.len() < 2 {
            panic_with_error!(&env, Error::InvalidOutcome);
        }
        let counter: u32 = env.storage().persistent().get(&DataKey::MarketCounter).unwrap_or(0);
        let id = counter + 1;
        let market = Market {
            id,
            question: question.clone(),
            description: description.clone(),
            creator,
            outcomes,
            closes_at,
            created_at: env.ledger().timestamp(),
            status: MarketStatus::Open,
            winning_outcome: 0,
            total_bet: 0,
            resolved_at: 0,
        };
        env.storage().persistent().set(&DataKey::MarketCounter, &id);
        env.storage().persistent().set(&DataKey::Market(id), &market);
        env.storage()
            .persistent()
            .set(&DataKey::MarketBettors(id), &Vec::<Address>::new(&env));
        let mut ids: Vec<u32> = env.storage().instance().get(&DataKey::MarketIds).unwrap_or(Vec::new(&env));
        ids.push_back(id);
        env.storage().instance().set(&DataKey::MarketIds, &ids);
        env.events().publish((Symbol::new(&env, "market_created"),), (id,));
        id
    }

    pub fn place_bet(env: Env, user: Address, market_id: u32, outcome: u32, amount: i128) {
        user.require_auth();
        Self::require_initialized(&env);
        Self::require_not_paused(&env);
        let mut market = Self::load_market(&env, market_id);
        match &market.status {
            MarketStatus::Resolved => panic_with_error!(&env, Error::MarketAlreadyResolved),
            MarketStatus::Closed => panic_with_error!(&env, Error::MarketClosed),
            MarketStatus::Open => {}
        }
        if outcome >= market.outcomes.len() {
            panic_with_error!(&env, Error::InvalidOutcome);
        }
        let cfg: Config = env.storage().persistent().get(&DataKey::Config).unwrap();
        if amount < cfg.min_bet || amount > cfg.max_bet {
            panic_with_error!(&env, Error::InvalidAmount);
        }
        let bet_key = DataKey::UserBet(user.clone(), market_id);
        if env.storage().persistent().has(&bet_key) {
            panic_with_error!(&env, Error::CooldownNotElapsed);
        }
        // Move XLM from user into the contract.
        token::Client::new(&env, &Self::xlm(&env))
            .transfer(&user, &env.current_contract_address(), &amount);
        market.total_bet += amount;
        Self::store_market(&env, &market);
        env.storage()
            .persistent()
            .set(&bet_key, &Bet { user: user.clone(), market_id, outcome, amount });
        let mut bettors: Vec<Address> = env.storage().persistent().get(&DataKey::MarketBettors(market_id)).unwrap_or(Vec::new(&env));
        if !bettors.contains(&user) {
            bettors.push_back(user.clone());
            env.storage().persistent().set(&DataKey::MarketBettors(market_id), &bettors);
        }
        env.events().publish(
            (Symbol::new(&env, "bet_placed"),),
            (user.clone(), market_id, outcome, amount),
        );
    }

    pub fn close_market(env: Env, market_id: u32) {
        Self::require_initialized(&env);
        let market = Self::load_market(&env, market_id);
        if env.ledger().timestamp() < market.closes_at {
            panic_with_error!(&env, Error::InvalidTimestamp);
        }
        match &market.status {
            MarketStatus::Resolved => panic_with_error!(&env, Error::MarketAlreadyResolved),
            MarketStatus::Closed => panic_with_error!(&env, Error::MarketClosed),
            MarketStatus::Open => {}
        }
        let mut m = market;
        m.status = MarketStatus::Closed;
        Self::store_market(&env, &m);
    }

    pub fn resolve_market(env: Env, oracle_addr: Address, market_id: u32, winning_outcome: u32) {
        Self::require_initialized(&env);
        let market = Self::load_market(&env, market_id);
        // Verify the caller is the configured oracle.
        Self::require_oracle(&env, &oracle_addr);
        if winning_outcome >= market.outcomes.len() {
            panic_with_error!(&env, Error::InvalidOutcome);
        }
        match &market.status {
            MarketStatus::Resolved => panic_with_error!(&env, Error::MarketAlreadyResolved),
            MarketStatus::Open => panic_with_error!(&env, Error::MarketClosed),
            MarketStatus::Closed => {}
        }
        let mut m = market;
        m.status = MarketStatus::Resolved;
        m.winning_outcome = winning_outcome;
        m.resolved_at = env.ledger().timestamp();
        Self::store_market(&env, &m);
    }

    pub fn claim_winnings(env: Env, user: Address, market_id: u32) -> i128 {
        user.require_auth();
        Self::require_initialized(&env);
        let market = Self::load_market(&env, market_id);
        if market.status != MarketStatus::Resolved {
            panic_with_error!(&env, Error::MarketAlreadyResolved);
        }
        let bet: Bet = env
            .storage()
            .persistent()
            .get(&DataKey::UserBet(user.clone(), market_id))
            .unwrap_or_else(|| panic_with_error!(&env, Error::InvalidMarket));
        if bet.outcome != market.winning_outcome {
            panic_with_error!(&env, Error::InvalidOutcome);
        }
        let claimed_key = DataKey::Claimed(user.clone(), market_id);
        if env.storage().persistent().has(&claimed_key) {
            panic_with_error!(&env, Error::AlreadyClaimed);
        }
        // Winners split (total_bet - fee) proportional to their winning bet.
        let cfg: Config = env.storage().persistent().get(&DataKey::Config).unwrap();
        let fee = market.total_bet * cfg.platform_fee_bps as i128 / 10000;
        let pool = market.total_bet - fee;
        // Sum winning bets
        let bettors: Vec<Address> = env.storage().persistent().get(&DataKey::MarketBettors(market_id)).unwrap_or(Vec::new(&env));
        let mut winning_total: i128 = 0;
        for b in bettors.iter() {
            let b: Bet = env.storage().persistent().get(&DataKey::UserBet(b.clone(), market_id)).unwrap();
            if b.outcome == market.winning_outcome {
                winning_total += b.amount;
            }
        }
        let winnings = pool * bet.amount / winning_total;
        token::Client::new(&env, &Self::xlm(&env))
            .transfer(&env.current_contract_address(), &user, &winnings);
        env.storage().persistent().set(&claimed_key, &true);
        env.events().publish(
            (Symbol::new(&env, "winnings_claimed"),),
            (user.clone(), market_id, winnings),
        );
        winnings
    }

    // ------------------------------ Admin ------------------------------
    pub fn pause(env: Env, admin: Address) {
        Self::require_admin(&env, &admin);
        env.storage().instance().set(&DataKey::Paused, &true);
    }

    pub fn unpause(env: Env, admin: Address) {
        Self::require_admin(&env, &admin);
        env.storage().instance().set(&DataKey::Paused, &false);
    }

    pub fn update_config(env: Env, admin: Address, config: Config) {
        Self::require_admin(&env, &admin);
        env.storage().persistent().set(&DataKey::Config, &config);
    }

    pub fn configure_oracle(env: Env, admin: Address, new_oracle: Address) {
        Self::require_admin(&env, &admin);
        env.storage().instance().set(&DataKey::Oracle, &new_oracle);
    }

    pub fn configure_fee_collector(env: Env, admin: Address, fee_collector: Address) {
        Self::require_admin(&env, &admin);
        env.storage().instance().set(&DataKey::FeeCollector, &fee_collector);
    }

    pub fn configure_oracle_contract(env: Env, admin: Address, oracle_contract: Address) {
        Self::require_admin(&env, &admin);
        env.storage().instance().set(&DataKey::OracleContract, &oracle_contract);
    }

    // ------------------------------ Getters ------------------------------
    pub fn get_admin(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Admin).unwrap()
    }
    pub fn get_oracle(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Oracle).unwrap()
    }
    pub fn get_paused(env: Env) -> bool {
        env.storage().instance().get(&DataKey::Paused).unwrap_or(false)
    }
    pub fn get_fee_collector(env: Env) -> Option<Address> {
        env.storage().instance().get(&DataKey::FeeCollector).unwrap_or(None)
    }
    pub fn get_oracle_contract(env: Env) -> Option<Address> {
        env.storage().instance().get(&DataKey::OracleContract).unwrap_or(None)
    }
    pub fn get_config(env: Env) -> Config {
        env.storage().persistent().get(&DataKey::Config).unwrap()
    }
    pub fn get_market(env: Env, market_id: u32) -> Market {
        Self::load_market(&env, market_id)
    }
    pub fn get_markets(env: Env) -> Vec<Market> {
        let ids: Vec<u32> = env.storage().instance().get(&DataKey::MarketIds).unwrap_or(Vec::new(&env));
        let mut out = Vec::<Market>::new(&env);
        for id in ids.iter() {
            out.push_back(Self::load_market(&env, id));
        }
        out
    }
    pub fn get_user_bet(env: Env, user: Address, market_id: u32) -> Bet {
        env.storage()
            .persistent()
            .get(&DataKey::UserBet(user, market_id))
            .unwrap_or_else(|| panic_with_error!(&env, Error::InvalidMarket))
    }
    pub fn get_market_bets(env: Env, market_id: u32) -> Vec<Bet> {
        let bettors: Vec<Address> = env.storage().persistent().get(&DataKey::MarketBettors(market_id)).unwrap_or(Vec::new(&env));
        let mut out = Vec::<Bet>::new(&env);
        for a in bettors.iter() {
            out.push_back(
                env.storage().persistent().get(&DataKey::UserBet(a.clone(), market_id)).unwrap(),
            );
        }
        out
    }
}

mod test;
