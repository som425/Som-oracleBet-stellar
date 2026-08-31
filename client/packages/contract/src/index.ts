import { Buffer } from "buffer";
import { Address } from "@stellar/stellar-sdk";
import {
  AssembledTransaction,
  Client as ContractClient,
  ClientOptions as ContractClientOptions,
  MethodOptions,
  Result,
  Spec as ContractSpec,
} from "@stellar/stellar-sdk/contract";
import type {
  u32,
  i32,
  u64,
  i64,
  u128,
  i128,
  u256,
  i256,
  Option,
  Timepoint,
  Duration,
} from "@stellar/stellar-sdk/contract";
export * from "@stellar/stellar-sdk";
export * as contract from "@stellar/stellar-sdk/contract";
export * as rpc from "@stellar/stellar-sdk/rpc";

if (typeof window !== "undefined") {
  //@ts-ignore Buffer exists
  window.Buffer = window.Buffer || Buffer;
}


export const networks = {
  testnet: {
    networkPassphrase: "Test SDF Network ; September 2015",
    contractId: "CCZ5TI5VTS36QTZ57X2FLQCGDNTGDD3WUSI7WK7LDZAMOU6TNIJAIEBZ",
  }
} as const


export interface Bet {
  amount: i128;
  market_id: u32;
  outcome: u32;
  user: string;
}

export const Errors = {
  1: {message:"AlreadyInitialized"},
  2: {message:"NotInitialized"},
  3: {message:"Unauthorized"},
  4: {message:"InvalidMarket"},
  5: {message:"MarketClosed"},
  6: {message:"MarketAlreadyResolved"},
  7: {message:"InvalidOutcome"},
  8: {message:"InvalidAmount"},
  9: {message:"AlreadyClaimed"},
  10: {message:"UnauthorizedOracle"},
  11: {message:"InvalidTimestamp"},
  12: {message:"ContractPaused"},
  13: {message:"InvalidFeeCollector"},
  14: {message:"CooldownNotElapsed"}
}


export interface Config {
  bet_cooldown_secs: u64;
  max_bet: i128;
  min_bet: i128;
  platform_fee_bps: u32;
  token: string;
}


export interface Market {
  closes_at: u64;
  created_at: u64;
  creator: string;
  description: string;
  id: u32;
  outcomes: Array<string>;
  question: string;
  resolved_at: u64;
  status: MarketStatus;
  total_bet: i128;
  winning_outcome: u32;
  winning_pool: i128;
}

export type DataKey = {tag: "Admin", values: void} | {tag: "Oracle", values: void} | {tag: "OracleContract", values: void} | {tag: "Relayer", values: void} | {tag: "Initialized", values: void} | {tag: "Paused", values: void} | {tag: "FeeCollector", values: void} | {tag: "MarketCounter", values: void} | {tag: "Market", values: readonly [u32]} | {tag: "UserBet", values: readonly [string, u32]} | {tag: "MarketBettors", values: readonly [u32]} | {tag: "Claimed", values: readonly [string, u32]} | {tag: "OutcomePool", values: readonly [u32, u32]} | {tag: "Config", values: void} | {tag: "MarketIds", values: void};

export type MarketStatus = {tag: "Open", values: void} | {tag: "Closed", values: void} | {tag: "Resolved", values: void};

export interface Client {
  /**
   * Construct and simulate a pause transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  pause: ({admin}: {admin: string}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a unpause transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  unpause: ({admin}: {admin: string}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a get_admin transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_admin: (options?: MethodOptions) => Promise<AssembledTransaction<string>>

  /**
   * Construct and simulate a place_bet transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  place_bet: ({user, market_id, outcome, amount}: {user: string, market_id: u32, outcome: u32, amount: i128}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a get_config transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_config: (options?: MethodOptions) => Promise<AssembledTransaction<Config>>

  /**
   * Construct and simulate a get_market transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_market: ({market_id}: {market_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Market>>

  /**
   * Construct and simulate a get_oracle transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_oracle: (options?: MethodOptions) => Promise<AssembledTransaction<string>>

  /**
   * Construct and simulate a get_paused transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_paused: (options?: MethodOptions) => Promise<AssembledTransaction<boolean>>

  /**
   * Construct and simulate a initialize transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  initialize: ({admin, oracle, config}: {admin: string, oracle: string, config: Config}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a get_markets transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_markets: (options?: MethodOptions) => Promise<AssembledTransaction<Array<Market>>>

  /**
   * Construct and simulate a get_relayer transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_relayer: (options?: MethodOptions) => Promise<AssembledTransaction<Option<string>>>

  /**
   * Construct and simulate a close_market transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  close_market: ({market_id}: {market_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a get_user_bet transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_user_bet: ({user, market_id}: {user: string, market_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Bet>>

  /**
   * Construct and simulate a create_market transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  create_market: ({creator, question, description, closes_at, outcomes}: {creator: string, question: string, description: string, closes_at: u64, outcomes: Array<string>}, options?: MethodOptions) => Promise<AssembledTransaction<u32>>

  /**
   * Construct and simulate a update_config transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  update_config: ({admin, config}: {admin: string, config: Config}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a claim_winnings transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  claim_winnings: ({user, market_id}: {user: string, market_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<i128>>

  /**
   * Construct and simulate a get_is_claimed transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_is_claimed: ({user, market_id}: {user: string, market_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<boolean>>

  /**
   * Construct and simulate a process_payout transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  process_payout: ({relayer, user, market_id}: {relayer: string, user: string, market_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<i128>>

  /**
   * Construct and simulate a resolve_market transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  resolve_market: ({oracle_addr, market_id, winning_outcome}: {oracle_addr: string, market_id: u32, winning_outcome: u32}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a get_market_bets transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_market_bets: ({market_id}: {market_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Array<Bet>>>

  /**
   * Construct and simulate a configure_oracle transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  configure_oracle: ({admin, new_oracle}: {admin: string, new_oracle: string}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a get_outcome_pool transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_outcome_pool: ({market_id, outcome}: {market_id: u32, outcome: u32}, options?: MethodOptions) => Promise<AssembledTransaction<i128>>

  /**
   * Construct and simulate a configure_relayer transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  configure_relayer: ({admin, new_relayer}: {admin: string, new_relayer: string}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a get_fee_collector transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_fee_collector: (options?: MethodOptions) => Promise<AssembledTransaction<Option<string>>>

  /**
   * Construct and simulate a get_oracle_contract transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_oracle_contract: (options?: MethodOptions) => Promise<AssembledTransaction<Option<string>>>

  /**
   * Construct and simulate a configure_fee_collector transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  configure_fee_collector: ({admin, fee_collector}: {admin: string, fee_collector: string}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a configure_oracle_contract transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  configure_oracle_contract: ({admin, oracle_contract}: {admin: string, oracle_contract: string}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
    /** Options for initializing a Client as well as for calling a method, with extras specific to deploying. */
    options: MethodOptions &
      Omit<ContractClientOptions, "contractId"> & {
        /** The hash of the Wasm blob, which must already be installed on-chain. */
        wasmHash: Buffer | string;
        /** Salt used to generate the contract's ID. Passed through to {@link Operation.createCustomContract}. Default: random. */
        salt?: Buffer | Uint8Array;
        /** The format used to decode `wasmHash`, if it's provided as a string. */
        format?: "hex" | "base64";
      }
  ): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy(null, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "AAAAAQAAAAAAAAAAAAAAA0JldAAAAAAEAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAACW1hcmtldF9pZAAAAAAAAAQAAAAAAAAAB291dGNvbWUAAAAABAAAAAAAAAAEdXNlcgAAABM=",
        "AAAABAAAAAAAAAAAAAAABUVycm9yAAAAAAAADgAAAAAAAAASQWxyZWFkeUluaXRpYWxpemVkAAAAAAABAAAAAAAAAA5Ob3RJbml0aWFsaXplZAAAAAAAAgAAAAAAAAAMVW5hdXRob3JpemVkAAAAAwAAAAAAAAANSW52YWxpZE1hcmtldAAAAAAAAAQAAAAAAAAADE1hcmtldENsb3NlZAAAAAUAAAAAAAAAFU1hcmtldEFscmVhZHlSZXNvbHZlZAAAAAAAAAYAAAAAAAAADkludmFsaWRPdXRjb21lAAAAAAAHAAAAAAAAAA1JbnZhbGlkQW1vdW50AAAAAAAACAAAAAAAAAAOQWxyZWFkeUNsYWltZWQAAAAAAAkAAAAAAAAAElVuYXV0aG9yaXplZE9yYWNsZQAAAAAACgAAAAAAAAAQSW52YWxpZFRpbWVzdGFtcAAAAAsAAAAAAAAADkNvbnRyYWN0UGF1c2VkAAAAAAAMAAAAAAAAABNJbnZhbGlkRmVlQ29sbGVjdG9yAAAAAA0AAAAAAAAAEkNvb2xkb3duTm90RWxhcHNlZAAAAAAADg==",
        "AAAAAQAAAAAAAAAAAAAABkNvbmZpZwAAAAAABQAAAAAAAAARYmV0X2Nvb2xkb3duX3NlY3MAAAAAAAAGAAAAAAAAAAdtYXhfYmV0AAAAAAsAAAAAAAAAB21pbl9iZXQAAAAACwAAAAAAAAAQcGxhdGZvcm1fZmVlX2JwcwAAAAQAAAAAAAAABXRva2VuAAAAAAAAEw==",
        "AAAAAQAAAAAAAAAAAAAABk1hcmtldAAAAAAADAAAAAAAAAAJY2xvc2VzX2F0AAAAAAAABgAAAAAAAAAKY3JlYXRlZF9hdAAAAAAABgAAAAAAAAAHY3JlYXRvcgAAAAATAAAAAAAAAAtkZXNjcmlwdGlvbgAAAAAQAAAAAAAAAAJpZAAAAAAABAAAAAAAAAAIb3V0Y29tZXMAAAPqAAAAEAAAAAAAAAAIcXVlc3Rpb24AAAAQAAAAAAAAAAtyZXNvbHZlZF9hdAAAAAAGAAAAAAAAAAZzdGF0dXMAAAAAB9AAAAAMTWFya2V0U3RhdHVzAAAAAAAAAAl0b3RhbF9iZXQAAAAAAAALAAAAAAAAAA93aW5uaW5nX291dGNvbWUAAAAABAAAAAAAAAAMd2lubmluZ19wb29sAAAACw==",
        "AAAAAgAAAAAAAAAAAAAAB0RhdGFLZXkAAAAADwAAAAAAAAAAAAAABUFkbWluAAAAAAAAAAAAAAAAAAAGT3JhY2xlAAAAAAAAAAAAAAAAAA5PcmFjbGVDb250cmFjdAAAAAAAAAAAAAAAAAAHUmVsYXllcgAAAAAAAAAAAAAAAAtJbml0aWFsaXplZAAAAAAAAAAAAAAAAAZQYXVzZWQAAAAAAAAAAAAAAAAADEZlZUNvbGxlY3RvcgAAAAAAAAAAAAAADU1hcmtldENvdW50ZXIAAAAAAAABAAAAAAAAAAZNYXJrZXQAAAAAAAEAAAAEAAAAAQAAAAAAAAAHVXNlckJldAAAAAACAAAAEwAAAAQAAAABAAAAAAAAAA1NYXJrZXRCZXR0b3JzAAAAAAAAAQAAAAQAAAABAAAAAAAAAAdDbGFpbWVkAAAAAAIAAAATAAAABAAAAAEAAAAAAAAAC091dGNvbWVQb29sAAAAAAIAAAAEAAAABAAAAAAAAAAAAAAABkNvbmZpZwAAAAAAAAAAAAAAAAAJTWFya2V0SWRzAAAA",
        "AAAAAgAAAAAAAAAAAAAADE1hcmtldFN0YXR1cwAAAAMAAAAAAAAAAAAAAARPcGVuAAAAAAAAAAAAAAAGQ2xvc2VkAAAAAAAAAAAAAAAAAAhSZXNvbHZlZA==",
        "AAAAAAAAAAAAAAAFcGF1c2UAAAAAAAABAAAAAAAAAAVhZG1pbgAAAAAAABMAAAAA",
        "AAAAAAAAAAAAAAAHdW5wYXVzZQAAAAABAAAAAAAAAAVhZG1pbgAAAAAAABMAAAAA",
        "AAAAAAAAAAAAAAAJZ2V0X2FkbWluAAAAAAAAAAAAAAEAAAAT",
        "AAAAAAAAAAAAAAAJcGxhY2VfYmV0AAAAAAAABAAAAAAAAAAEdXNlcgAAABMAAAAAAAAACW1hcmtldF9pZAAAAAAAAAQAAAAAAAAAB291dGNvbWUAAAAABAAAAAAAAAAGYW1vdW50AAAAAAALAAAAAA==",
        "AAAAAAAAAAAAAAAKZ2V0X2NvbmZpZwAAAAAAAAAAAAEAAAfQAAAABkNvbmZpZwAA",
        "AAAAAAAAAAAAAAAKZ2V0X21hcmtldAAAAAAAAQAAAAAAAAAJbWFya2V0X2lkAAAAAAAABAAAAAEAAAfQAAAABk1hcmtldAAA",
        "AAAAAAAAAAAAAAAKZ2V0X29yYWNsZQAAAAAAAAAAAAEAAAAT",
        "AAAAAAAAAAAAAAAKZ2V0X3BhdXNlZAAAAAAAAAAAAAEAAAAB",
        "AAAAAAAAAAAAAAAKaW5pdGlhbGl6ZQAAAAAAAwAAAAAAAAAFYWRtaW4AAAAAAAATAAAAAAAAAAZvcmFjbGUAAAAAABMAAAAAAAAABmNvbmZpZwAAAAAH0AAAAAZDb25maWcAAAAAAAA=",
        "AAAAAAAAAAAAAAALZ2V0X21hcmtldHMAAAAAAAAAAAEAAAPqAAAH0AAAAAZNYXJrZXQAAA==",
        "AAAAAAAAAAAAAAALZ2V0X3JlbGF5ZXIAAAAAAAAAAAEAAAPoAAAAEw==",
        "AAAAAAAAAAAAAAAMY2xvc2VfbWFya2V0AAAAAQAAAAAAAAAJbWFya2V0X2lkAAAAAAAABAAAAAA=",
        "AAAAAAAAAAAAAAAMZ2V0X3VzZXJfYmV0AAAAAgAAAAAAAAAEdXNlcgAAABMAAAAAAAAACW1hcmtldF9pZAAAAAAAAAQAAAABAAAH0AAAAANCZXQA",
        "AAAAAAAAAAAAAAANY3JlYXRlX21hcmtldAAAAAAAAAUAAAAAAAAAB2NyZWF0b3IAAAAAEwAAAAAAAAAIcXVlc3Rpb24AAAAQAAAAAAAAAAtkZXNjcmlwdGlvbgAAAAAQAAAAAAAAAAljbG9zZXNfYXQAAAAAAAAGAAAAAAAAAAhvdXRjb21lcwAAA+oAAAAQAAAAAQAAAAQ=",
        "AAAAAAAAAAAAAAANdXBkYXRlX2NvbmZpZwAAAAAAAAIAAAAAAAAABWFkbWluAAAAAAAAEwAAAAAAAAAGY29uZmlnAAAAAAfQAAAABkNvbmZpZwAAAAAAAA==",
        "AAAAAAAAAAAAAAAOY2xhaW1fd2lubmluZ3MAAAAAAAIAAAAAAAAABHVzZXIAAAATAAAAAAAAAAltYXJrZXRfaWQAAAAAAAAEAAAAAQAAAAs=",
        "AAAAAAAAAAAAAAAOZ2V0X2lzX2NsYWltZWQAAAAAAAIAAAAAAAAABHVzZXIAAAATAAAAAAAAAAltYXJrZXRfaWQAAAAAAAAEAAAAAQAAAAE=",
        "AAAAAAAAAAAAAAAOcHJvY2Vzc19wYXlvdXQAAAAAAAMAAAAAAAAAB3JlbGF5ZXIAAAAAEwAAAAAAAAAEdXNlcgAAABMAAAAAAAAACW1hcmtldF9pZAAAAAAAAAQAAAABAAAACw==",
        "AAAAAAAAAAAAAAAOcmVzb2x2ZV9tYXJrZXQAAAAAAAMAAAAAAAAAC29yYWNsZV9hZGRyAAAAABMAAAAAAAAACW1hcmtldF9pZAAAAAAAAAQAAAAAAAAAD3dpbm5pbmdfb3V0Y29tZQAAAAAEAAAAAA==",
        "AAAAAAAAAAAAAAAPZ2V0X21hcmtldF9iZXRzAAAAAAEAAAAAAAAACW1hcmtldF9pZAAAAAAAAAQAAAABAAAD6gAAB9AAAAADQmV0AA==",
        "AAAAAAAAAAAAAAAQY29uZmlndXJlX29yYWNsZQAAAAIAAAAAAAAABWFkbWluAAAAAAAAEwAAAAAAAAAKbmV3X29yYWNsZQAAAAAAEwAAAAA=",
        "AAAAAAAAAAAAAAAQZ2V0X291dGNvbWVfcG9vbAAAAAIAAAAAAAAACW1hcmtldF9pZAAAAAAAAAQAAAAAAAAAB291dGNvbWUAAAAABAAAAAEAAAAL",
        "AAAAAAAAAAAAAAARY29uZmlndXJlX3JlbGF5ZXIAAAAAAAACAAAAAAAAAAVhZG1pbgAAAAAAABMAAAAAAAAAC25ld19yZWxheWVyAAAAABMAAAAA",
        "AAAAAAAAAAAAAAARZ2V0X2ZlZV9jb2xsZWN0b3IAAAAAAAAAAAAAAQAAA+gAAAAT",
        "AAAAAAAAAAAAAAATZ2V0X29yYWNsZV9jb250cmFjdAAAAAAAAAAAAQAAA+gAAAAT",
        "AAAAAAAAAAAAAAAXY29uZmlndXJlX2ZlZV9jb2xsZWN0b3IAAAAAAgAAAAAAAAAFYWRtaW4AAAAAAAATAAAAAAAAAA1mZWVfY29sbGVjdG9yAAAAAAAAEwAAAAA=",
        "AAAAAAAAAAAAAAAZY29uZmlndXJlX29yYWNsZV9jb250cmFjdAAAAAAAAAIAAAAAAAAABWFkbWluAAAAAAAAEwAAAAAAAAAPb3JhY2xlX2NvbnRyYWN0AAAAABMAAAAA" ]),
      options
    )
  }
  public readonly fromJSON = {
    pause: this.txFromJSON<null>,
        unpause: this.txFromJSON<null>,
        get_admin: this.txFromJSON<string>,
        place_bet: this.txFromJSON<null>,
        get_config: this.txFromJSON<Config>,
        get_market: this.txFromJSON<Market>,
        get_oracle: this.txFromJSON<string>,
        get_paused: this.txFromJSON<boolean>,
        initialize: this.txFromJSON<null>,
        get_markets: this.txFromJSON<Array<Market>>,
        get_relayer: this.txFromJSON<Option<string>>,
        close_market: this.txFromJSON<null>,
        get_user_bet: this.txFromJSON<Bet>,
        create_market: this.txFromJSON<u32>,
        update_config: this.txFromJSON<null>,
        claim_winnings: this.txFromJSON<i128>,
        get_is_claimed: this.txFromJSON<boolean>,
        process_payout: this.txFromJSON<i128>,
        resolve_market: this.txFromJSON<null>,
        get_market_bets: this.txFromJSON<Array<Bet>>,
        configure_oracle: this.txFromJSON<null>,
        get_outcome_pool: this.txFromJSON<i128>,
        configure_relayer: this.txFromJSON<null>,
        get_fee_collector: this.txFromJSON<Option<string>>,
        get_oracle_contract: this.txFromJSON<Option<string>>,
        configure_fee_collector: this.txFromJSON<null>,
        configure_oracle_contract: this.txFromJSON<null>
  }
}