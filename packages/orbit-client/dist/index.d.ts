import { Buffer } from "buffer";
import { AssembledTransaction, Client as ContractClient, ClientOptions as ContractClientOptions, MethodOptions } from "@stellar/stellar-sdk/contract";
import type { u32, u64, i128 } from "@stellar/stellar-sdk/contract";
export * from "@stellar/stellar-sdk";
export * as contract from "@stellar/stellar-sdk/contract";
export * as rpc from "@stellar/stellar-sdk/rpc";
export declare const networks: {
    readonly testnet: {
        readonly networkPassphrase: "Test SDF Network ; September 2015";
        readonly contractId: "CD5QVMKXU6H2WWHTKVIIWABG6JE7OVVHXO6R6SDOSBIBJ2FLSXWTB2FO";
    };
};
export declare const Errors: {
    1: {
        message: string;
    };
    2: {
        message: string;
    };
    3: {
        message: string;
    };
    4: {
        message: string;
    };
    5: {
        message: string;
    };
    6: {
        message: string;
    };
    7: {
        message: string;
    };
    8: {
        message: string;
    };
    9: {
        message: string;
    };
    10: {
        message: string;
    };
    11: {
        message: string;
    };
    12: {
        message: string;
    };
    13: {
        message: string;
    };
    14: {
        message: string;
    };
    15: {
        message: string;
    };
    16: {
        message: string;
    };
    17: {
        message: string;
    };
    18: {
        message: string;
    };
    19: {
        message: string;
    };
    20: {
        message: string;
    };
};
export interface Round {
    /**
   * Members who contributed themselves, on time.
   */
    contributed: Array<string>;
    /**
   * Members whose missed contribution was covered by their collateral.
   */
    covered: Array<string>;
    deadline: u64;
    index: u32;
    paid_out: boolean;
    /**
   * Tokens collected for this round so far.
   */
    pot: i128;
    recipient: string;
    /**
   * Members who missed and had no collateral left (blocks payout).
   */
    uncovered: Array<string>;
}
export interface Circle {
    /**
   * Contribution per member per round, in token base units (USDC: 7 dp).
   */
    amount: i128;
    created_at: u64;
    creator: string;
    /**
   * 0-based index of the round in progress (== number of payouts done).
   */
    current_round: u32;
    /**
   * Deposit each member locks on join, as a number of contributions
   * (1..=max_members-1). Covers that many missed rounds. At max_members-1 an
   * early recipient who stops paying is fully covered, so nobody is short.
   */
    deposit_rounds: u32;
    /**
   * Tokens this contract holds on behalf of this circle (collateral + pot).
   */
    held: i128;
    id: u32;
    max_members: u32;
    members: Array<string>;
    name: string;
    round_deadline: u64;
    round_secs: u64;
    status: Status;
    /**
   * Cultural term chosen by the creator, e.g. "ajo", "tanda", "chit fund".
   */
    term: string;
    token: string;
}
export interface Member {
    address: string;
    /**
   * Deposit still locked. Starts at amount * deposit_rounds; each missed
   * round consumes exactly `amount`.
   */
    collateral: i128;
    /**
   * Money this member is entitled to but a push transfer failed (e.g. their
   * account was frozen). Withdraw with `claim`. Never blocks other members.
   */
    owed: i128;
    /**
   * Payout position (0-based, join order).
   */
    position: u32;
    received_payout: boolean;
    refunded: boolean;
    rounds_on_time: u32;
    strikes: u32;
}
export declare enum Status {
    Forming = 0,
    Active = 1,
    Completed = 2,
    Defaulted = 3,
    Closed = 4,
    Cancelled = 5
}
export interface Reputation {
    circles_completed: u32;
    circles_joined: u32;
    rounds_on_time: u32;
    strikes: u32;
}
export interface Client {
    /**
     * Construct and simulate a join transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
     * Join a forming circle, locking one contribution as collateral.
     */
    join: ({ circle_id, member }: {
        circle_id: u32;
        member: string;
    }, options?: MethodOptions) => Promise<AssembledTransaction<null>>;
    /**
     * Construct and simulate a claim transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
     * Withdraw money that couldn't be pushed to you earlier (see `owed`).
     */
    claim: ({ circle_id, member }: {
        circle_id: u32;
        member: string;
    }, options?: MethodOptions) => Promise<AssembledTransaction<i128>>;
    /**
     * Construct and simulate a leave transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
     * Leave an orbit that hasn't started, getting the deposit back. Members
     * behind you move up one place. The creator can't leave; they cancel.
     */
    leave: ({ circle_id, member }: {
        circle_id: u32;
        member: string;
    }, options?: MethodOptions) => Promise<AssembledTransaction<null>>;
    /**
     * Construct and simulate a start transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
     * Creator starts the circle (needs at least 3 members). Payout order is
     * join order. First deadline = now + round duration.
     */
    start: ({ circle_id, caller }: {
        circle_id: u32;
        caller: string;
    }, options?: MethodOptions) => Promise<AssembledTransaction<null>>;
    /**
     * Construct and simulate a token transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
     */
    token: (options?: MethodOptions) => Promise<AssembledTransaction<string>>;
    /**
     * Construct and simulate a payout transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
     * Anyone may call. If the round is fully funded, pay the recipient.
     * If the deadline has passed, first cover every missed contribution from
     * that member's collateral (recording a strike). If collateral can't
     * cover everyone, the circle moves to `Defaulted` and nothing is paid.
     * Returns the status after the call.
     */
    payout: ({ circle_id }: {
        circle_id: u32;
    }, options?: MethodOptions) => Promise<AssembledTransaction<Status>>;
    /**
     * Construct and simulate a get_round transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
     */
    get_round: ({ circle_id, round }: {
        circle_id: u32;
        round: u32;
    }, options?: MethodOptions) => Promise<AssembledTransaction<Round>>;
    /**
     * Construct and simulate a contribute transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
     * Pay this round's contribution. Must be a member, the current round, on
     * or before the deadline, and not already paid.
     */
    contribute: ({ circle_id, member, round }: {
        circle_id: u32;
        member: string;
        round: u32;
    }, options?: MethodOptions) => Promise<AssembledTransaction<null>>;
    /**
     * Construct and simulate a get_circle transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
     */
    get_circle: ({ circle_id }: {
        circle_id: u32;
    }, options?: MethodOptions) => Promise<AssembledTransaction<Circle>>;
    /**
     * Construct and simulate a get_member transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
     */
    get_member: ({ circle_id, member }: {
        circle_id: u32;
        member: string;
    }, options?: MethodOptions) => Promise<AssembledTransaction<Member>>;
    /**
     * Construct and simulate a circle_count transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
     */
    circle_count: (options?: MethodOptions) => Promise<AssembledTransaction<u32>>;
    /**
     * Construct and simulate a close_circle transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
     * Settle a circle and return funds. Anyone may call once it is
     * `Completed` or `Defaulted`; only the creator may cancel a `Forming`
     * circle (`caller` must be the creator in that case).
     * - Completed: unused collateral refunded, `circles_completed` +1 each.
     * - Defaulted: current-round contributions returned to payers and unused
     * collateral refunded. Consumed collateral is never refunded.
     * - Forming: every member's collateral refunded (Cancelled).
     */
    close_circle: ({ circle_id, caller }: {
        circle_id: u32;
        caller: string;
    }, options?: MethodOptions) => Promise<AssembledTransaction<Status>>;
    /**
     * Construct and simulate a create_circle transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
     * Create a circle. The creator joins at position 0 and locks one
     * contribution as collateral.
     */
    create_circle: ({ creator, name, term, amount, max_members, deposit_rounds, round_secs }: {
        creator: string;
        name: string;
        term: string;
        amount: i128;
        max_members: u32;
        deposit_rounds: u32;
        round_secs: u64;
    }, options?: MethodOptions) => Promise<AssembledTransaction<u32>>;
    /**
     * Construct and simulate a get_reputation transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
     */
    get_reputation: ({ who }: {
        who: string;
    }, options?: MethodOptions) => Promise<AssembledTransaction<Reputation>>;
}
export declare class Client extends ContractClient {
    readonly options: ContractClientOptions;
    static deploy<T = Client>(
    /** Constructor/Initialization Args for the contract's `__constructor` method */
    { token }: {
        token: string;
    }, 
    /** Options for initializing a Client as well as for calling a method, with extras specific to deploying. */
    options: MethodOptions & Omit<ContractClientOptions, "contractId"> & {
        /** The hash of the Wasm blob, which must already be installed on-chain. */
        wasmHash: Buffer | string;
        /** Salt used to generate the contract's ID. Passed through to {@link Operation.createCustomContract}. Default: random. */
        salt?: Buffer | Uint8Array;
        /** The format used to decode `wasmHash`, if it's provided as a string. */
        format?: "hex" | "base64";
    }): Promise<AssembledTransaction<T>>;
    constructor(options: ContractClientOptions);
    readonly fromJSON: {
        join: (json: string) => AssembledTransaction<null>;
        claim: (json: string) => AssembledTransaction<bigint>;
        leave: (json: string) => AssembledTransaction<null>;
        start: (json: string) => AssembledTransaction<null>;
        token: (json: string) => AssembledTransaction<string>;
        payout: (json: string) => AssembledTransaction<Status>;
        get_round: (json: string) => AssembledTransaction<Round>;
        contribute: (json: string) => AssembledTransaction<null>;
        get_circle: (json: string) => AssembledTransaction<Circle>;
        get_member: (json: string) => AssembledTransaction<Member>;
        circle_count: (json: string) => AssembledTransaction<number>;
        close_circle: (json: string) => AssembledTransaction<Status>;
        create_circle: (json: string) => AssembledTransaction<number>;
        get_reputation: (json: string) => AssembledTransaction<Reputation>;
    };
}
