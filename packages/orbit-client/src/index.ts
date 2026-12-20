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
    contractId: "CCZSBF3BZLNF4WGSIGN2TVLOTWLTE3R44DAV3A5SDQBGJ7HR5KOSREOU",
  }
} as const


export const Errors = {
  1: {message:"CircleNotFound"},
  2: {message:"NotMember"},
  3: {message:"AlreadyMember"},
  4: {message:"CircleFull"},
  5: {message:"NotForming"},
  6: {message:"NotActive"},
  7: {message:"NotCreator"},
  8: {message:"TooFewMembers"},
  9: {message:"WrongRound"},
  10: {message:"DeadlinePassed"},
  11: {message:"AlreadyContributed"},
  12: {message:"NotFunded"},
  13: {message:"InvalidAmount"},
  14: {message:"InvalidMemberCount"},
  15: {message:"InvalidDuration"},
  16: {message:"InvalidText"},
  17: {message:"NotClosable"},
  18: {message:"Overflow"},
  /**
   * Unused since position-priced deposits. Kept so error codes don't shift.
   */
  19: {message:"InvalidDeposit"},
  20: {message:"NothingOwed"}
}


export interface Round {
  /**
 * Members who contributed themselves, on time.
 */
contributed: Array<string>;
  /**
 * Members (already paid out) whose missed payment came from their deposit.
 */
covered: Array<string>;
  deadline: u64;
  /**
 * Members (not yet paid out) whose missed payment became an IOU to this
 * round's recipient.
 */
deferred: Array<string>;
  index: u32;
  paid_out: boolean;
  /**
 * Tokens collected for this round so far.
 */
pot: i128;
  recipient: string;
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
 * Tokens this contract holds on behalf of this circle (collateral + pot).
 */
held: i128;
  id: u32;
  /**
 * Seats. Drops by one when a member leaves before start, so the deposit
 * everyone locked still covers their final position.
 */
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
 * Deposit still locked. `amount * (seats - 1 - position)` at join, trimmed
 * at start to `amount * (members - 1 - position)`. Each payment missed
 * after this member's payout consumes exactly `amount`.
 */
collateral: i128;
  creditors: Array<string>;
  /**
 * Payments this member missed before their payout. Repaid from their
 * payout to `creditors` (one entry per missed round).
 */
debt: i128;
  /**
 * IOUs other members owe this member, paid when each of them is paid out.
 */
due_in: i128;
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

export enum Status {
  Forming = 0,
  Active = 1,
  Completed = 2,
  Defaulted = 3,
  Closed = 4,
  Cancelled = 5,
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
   * Join a forming circle at the back of the line, locking
   * `seats - 1 - position` payments.
   */
  join: ({circle_id, member}: {circle_id: u32, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a claim transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Withdraw money that couldn't be pushed to you earlier (see `owed`).
   */
  claim: ({circle_id, member}: {circle_id: u32, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<i128>>

  /**
   * Construct and simulate a leave transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Leave an orbit that hasn't started, getting the deposit back. Members
   * behind you move up one place. The creator can't leave; they cancel.
   */
  leave: ({circle_id, member}: {circle_id: u32, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a start transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Creator starts the circle (needs at least 3 members). Payout order is
   * join order. First deadline = now + round duration.
   */
  start: ({circle_id, caller}: {circle_id: u32, caller: string}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a token transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  token: (options?: MethodOptions) => Promise<AssembledTransaction<string>>

  /**
   * Construct and simulate a payout transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Anyone may call. Pays this round's recipient once everyone has paid,
   * or after the deadline. For each missed payment:
   * - the member was already paid out: their deposit pays it;
   * - the member wasn't paid out yet: it becomes an IOU to this round's
   * recipient, repaid from that member's own payout later;
   * - the recipient missed their own payment: they get one payment less.
   * Before the recipient is paid, any IOUs they owe are repaid from their
   * payout. Every miss is a strike. Returns the status after the call.
   */
  payout: ({circle_id}: {circle_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Status>>

  /**
   * Construct and simulate a get_round transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_round: ({circle_id, round}: {circle_id: u32, round: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Round>>

  /**
   * Construct and simulate a contribute transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Pay this round's contribution. Must be a member, the current round, on
   * or before the deadline, and not already paid.
   */
  contribute: ({circle_id, member, round}: {circle_id: u32, member: string, round: u32}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a get_circle transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_circle: ({circle_id}: {circle_id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Circle>>

  /**
   * Construct and simulate a get_member transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_member: ({circle_id, member}: {circle_id: u32, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<Member>>

  /**
   * Construct and simulate a circle_count transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  circle_count: (options?: MethodOptions) => Promise<AssembledTransaction<u32>>

  /**
   * Construct and simulate a close_circle transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Settle a circle and return deposits. Anyone may call once it is
   * `Completed`; only the creator may cancel a `Forming` circle (`caller`
   * must be the creator in that case).
   * - Completed: unused deposits refunded, `circles_completed` +1 each.
   * - Forming: every deposit refunded (Cancelled).
   */
  close_circle: ({circle_id, caller}: {circle_id: u32, caller: string}, options?: MethodOptions) => Promise<AssembledTransaction<Status>>

  /**
   * Construct and simulate a create_circle transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Create a circle. The creator joins at position 0 and locks
   * `max_members - 1` payments.
   */
  create_circle: ({creator, name, term, amount, max_members, round_secs}: {creator: string, name: string, term: string, amount: i128, max_members: u32, round_secs: u64}, options?: MethodOptions) => Promise<AssembledTransaction<u32>>

  /**
   * Construct and simulate a get_reputation transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get_reputation: ({who}: {who: string}, options?: MethodOptions) => Promise<AssembledTransaction<Reputation>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
        /** Constructor/Initialization Args for the contract's `__constructor` method */
        {token}: {token: string},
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
    return ContractClient.deploy({token}, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "AAAABQAAAAAAAAAAAAAABE93ZWQAAAABAAAABG93ZWQAAAADAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAI=",
        "AAAABAAAAAAAAAAAAAAABUVycm9yAAAAAAAAFAAAAAAAAAAOQ2lyY2xlTm90Rm91bmQAAAAAAAEAAAAAAAAACU5vdE1lbWJlcgAAAAAAAAIAAAAAAAAADUFscmVhZHlNZW1iZXIAAAAAAAADAAAAAAAAAApDaXJjbGVGdWxsAAAAAAAEAAAAAAAAAApOb3RGb3JtaW5nAAAAAAAFAAAAAAAAAAlOb3RBY3RpdmUAAAAAAAAGAAAAAAAAAApOb3RDcmVhdG9yAAAAAAAHAAAAAAAAAA1Ub29GZXdNZW1iZXJzAAAAAAAACAAAAAAAAAAKV3JvbmdSb3VuZAAAAAAACQAAAAAAAAAORGVhZGxpbmVQYXNzZWQAAAAAAAoAAAAAAAAAEkFscmVhZHlDb250cmlidXRlZAAAAAAACwAAAAAAAAAJTm90RnVuZGVkAAAAAAAADAAAAAAAAAANSW52YWxpZEFtb3VudAAAAAAAAA0AAAAAAAAAEkludmFsaWRNZW1iZXJDb3VudAAAAAAADgAAAAAAAAAPSW52YWxpZER1cmF0aW9uAAAAAA8AAAAAAAAAC0ludmFsaWRUZXh0AAAAABAAAAAAAAAAC05vdENsb3NhYmxlAAAAABEAAAAAAAAACE92ZXJmbG93AAAAEgAAAEdVbnVzZWQgc2luY2UgcG9zaXRpb24tcHJpY2VkIGRlcG9zaXRzLiBLZXB0IHNvIGVycm9yIGNvZGVzIGRvbid0IHNoaWZ0LgAAAAAOSW52YWxpZERlcG9zaXQAAAAAABMAAAAAAAAAC05vdGhpbmdPd2VkAAAAABQ=",
        "AAAAAQAAAAAAAAAAAAAABVJvdW5kAAAAAAAACAAAACxNZW1iZXJzIHdobyBjb250cmlidXRlZCB0aGVtc2VsdmVzLCBvbiB0aW1lLgAAAAtjb250cmlidXRlZAAAAAPqAAAAEwAAAEhNZW1iZXJzIChhbHJlYWR5IHBhaWQgb3V0KSB3aG9zZSBtaXNzZWQgcGF5bWVudCBjYW1lIGZyb20gdGhlaXIgZGVwb3NpdC4AAAAHY292ZXJlZAAAAAPqAAAAEwAAAAAAAAAIZGVhZGxpbmUAAAAGAAAAWE1lbWJlcnMgKG5vdCB5ZXQgcGFpZCBvdXQpIHdob3NlIG1pc3NlZCBwYXltZW50IGJlY2FtZSBhbiBJT1UgdG8gdGhpcwpyb3VuZCdzIHJlY2lwaWVudC4AAAAIZGVmZXJyZWQAAAPqAAAAEwAAAAAAAAAFaW5kZXgAAAAAAAAEAAAAAAAAAAhwYWlkX291dAAAAAEAAAAnVG9rZW5zIGNvbGxlY3RlZCBmb3IgdGhpcyByb3VuZCBzbyBmYXIuAAAAAANwb3QAAAAACwAAAAAAAAAJcmVjaXBpZW50AAAAAAAAEw==",
        "AAAAAQAAAAAAAAAAAAAABkNpcmNsZQAAAAAADgAAAERDb250cmlidXRpb24gcGVyIG1lbWJlciBwZXIgcm91bmQsIGluIHRva2VuIGJhc2UgdW5pdHMgKFVTREM6IDcgZHApLgAAAAZhbW91bnQAAAAAAAsAAAAAAAAACmNyZWF0ZWRfYXQAAAAAAAYAAAAAAAAAB2NyZWF0b3IAAAAAEwAAAEMwLWJhc2VkIGluZGV4IG9mIHRoZSByb3VuZCBpbiBwcm9ncmVzcyAoPT0gbnVtYmVyIG9mIHBheW91dHMgZG9uZSkuAAAAAA1jdXJyZW50X3JvdW5kAAAAAAAABAAAAEdUb2tlbnMgdGhpcyBjb250cmFjdCBob2xkcyBvbiBiZWhhbGYgb2YgdGhpcyBjaXJjbGUgKGNvbGxhdGVyYWwgKyBwb3QpLgAAAAAEaGVsZAAAAAsAAAAAAAAAAmlkAAAAAAAEAAAAeFNlYXRzLiBEcm9wcyBieSBvbmUgd2hlbiBhIG1lbWJlciBsZWF2ZXMgYmVmb3JlIHN0YXJ0LCBzbyB0aGUgZGVwb3NpdApldmVyeW9uZSBsb2NrZWQgc3RpbGwgY292ZXJzIHRoZWlyIGZpbmFsIHBvc2l0aW9uLgAAAAttYXhfbWVtYmVycwAAAAAEAAAAAAAAAAdtZW1iZXJzAAAAA+oAAAATAAAAAAAAAARuYW1lAAAAEAAAAAAAAAAOcm91bmRfZGVhZGxpbmUAAAAAAAYAAAAAAAAACnJvdW5kX3NlY3MAAAAAAAYAAAAAAAAABnN0YXR1cwAAAAAH0AAAAAZTdGF0dXMAAAAAAEZDdWx0dXJhbCB0ZXJtIGNob3NlbiBieSB0aGUgY3JlYXRvciwgZS5nLiAiYWpvIiwgInRhbmRhIiwgImNoaXQgZnVuZCIuAAAAAAAEdGVybQAAABAAAAAAAAAABXRva2VuAAAAAAAAEw==",
        "AAAAAQAAAAAAAAAAAAAABk1lbWJlcgAAAAAACwAAAAAAAAAHYWRkcmVzcwAAAAATAAAAw0RlcG9zaXQgc3RpbGwgbG9ja2VkLiBgYW1vdW50ICogKHNlYXRzIC0gMSAtIHBvc2l0aW9uKWAgYXQgam9pbiwgdHJpbW1lZAphdCBzdGFydCB0byBgYW1vdW50ICogKG1lbWJlcnMgLSAxIC0gcG9zaXRpb24pYC4gRWFjaCBwYXltZW50IG1pc3NlZAphZnRlciB0aGlzIG1lbWJlcidzIHBheW91dCBjb25zdW1lcyBleGFjdGx5IGBhbW91bnRgLgAAAAAKY29sbGF0ZXJhbAAAAAAACwAAAAAAAAAJY3JlZGl0b3JzAAAAAAAD6gAAABMAAAB2UGF5bWVudHMgdGhpcyBtZW1iZXIgbWlzc2VkIGJlZm9yZSB0aGVpciBwYXlvdXQuIFJlcGFpZCBmcm9tIHRoZWlyCnBheW91dCB0byBgY3JlZGl0b3JzYCAob25lIGVudHJ5IHBlciBtaXNzZWQgcm91bmQpLgAAAAAABGRlYnQAAAALAAAAR0lPVXMgb3RoZXIgbWVtYmVycyBvd2UgdGhpcyBtZW1iZXIsIHBhaWQgd2hlbiBlYWNoIG9mIHRoZW0gaXMgcGFpZCBvdXQuAAAAAAZkdWVfaW4AAAAAAAsAAACPTW9uZXkgdGhpcyBtZW1iZXIgaXMgZW50aXRsZWQgdG8gYnV0IGEgcHVzaCB0cmFuc2ZlciBmYWlsZWQgKGUuZy4gdGhlaXIKYWNjb3VudCB3YXMgZnJvemVuKS4gV2l0aGRyYXcgd2l0aCBgY2xhaW1gLiBOZXZlciBibG9ja3Mgb3RoZXIgbWVtYmVycy4AAAAABG93ZWQAAAALAAAAJlBheW91dCBwb3NpdGlvbiAoMC1iYXNlZCwgam9pbiBvcmRlcikuAAAAAAAIcG9zaXRpb24AAAAEAAAAAAAAAA9yZWNlaXZlZF9wYXlvdXQAAAAAAQAAAAAAAAAIcmVmdW5kZWQAAAABAAAAAAAAAA5yb3VuZHNfb25fdGltZQAAAAAABAAAAAAAAAAHc3RyaWtlcwAAAAAE",
        "AAAAAwAAAAAAAAAAAAAABlN0YXR1cwAAAAAABgAAADBBY2NlcHRpbmcgbWVtYmVycy4gQ29sbGF0ZXJhbCBpcyBsb2NrZWQgb24gam9pbi4AAAAHRm9ybWluZwAAAAAAAAAAE1JvdW5kcyBhcmUgcnVubmluZy4AAAAABkFjdGl2ZQAAAAAAAQAAAENFdmVyeSBtZW1iZXIgaGFzIHJlY2VpdmVkIHRoZSBwb3Qgb25jZS4gQ29sbGF0ZXJhbCBjYW4gYmUgcmVmdW5kZWQuAAAAAAlDb21wbGV0ZWQAAAAAAAACAAAAZ1VucmVhY2hhYmxlIHNpbmNlIHBvc2l0aW9uLXByaWNlZCBkZXBvc2l0cyAoZXZlcnkgcm91bmQgY2FuIHBheSBvdXQpLgpLZXB0IHNvIHN0YXR1cyBjb2RlcyBkb24ndCBzaGlmdC4AAAAACURlZmF1bHRlZAAAAAAAAAMAAAA/Q29sbGF0ZXJhbCBhbmQgYW55IHN0cmFuZGVkIGZ1bmRzIGhhdmUgYmVlbiByZXR1cm5lZC4gVGVybWluYWwuAAAAAAZDbG9zZWQAAAAAAAQAAAA+Q3JlYXRvciBjYW5jZWxsZWQgYmVmb3JlIHN0YXJ0OyBjb2xsYXRlcmFsIHJldHVybmVkLiBUZXJtaW5hbC4AAAAAAAlDYW5jZWxsZWQAAAAAAAAF",
        "AAAABQAAAAAAAAAAAAAABlJlcGFpZAAAAAAAAQAAAAZyZXBhaWQAAAAAAAQAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAAAAAAAAJ0bwAAAAAAEwAAAAAAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAB0NsYWltZWQAAAAAAQAAAAdjbGFpbWVkAAAAAAMAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAAB1BhaWRPdXQAAAAAAQAAAAZwYXlvdXQAAAAAAAQAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAlyZWNpcGllbnQAAAAAAAATAAAAAQAAAAAAAAAFcm91bmQAAAAAAAAEAAAAAAAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAACERlZmVycmVkAAAAAQAAAAhkZWZlcnJlZAAAAAYAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAAAAAAAAJ0bwAAAAAAEwAAAAAAAAAAAAAABXJvdW5kAAAAAAAABAAAAAAAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAAAAAAB3N0cmlrZXMAAAAABAAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAACFJlZnVuZGVkAAAAAQAAAAZyZWZ1bmQAAAAAAAMAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==",
        "AAAAAQAAAAAAAAAAAAAAClJlcHV0YXRpb24AAAAAAAQAAAAAAAAAEWNpcmNsZXNfY29tcGxldGVkAAAAAAAABAAAAAAAAAAOY2lyY2xlc19qb2luZWQAAAAAAAQAAAAAAAAADnJvdW5kc19vbl90aW1lAAAAAAAEAAAAAAAAAAdzdHJpa2VzAAAAAAQ=",
        "AAAABQAAAAAAAAAAAAAACk1lbWJlckxlZnQAAAAAAAEAAAALbWVtYmVyX2xlZnQAAAAAAwAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAEAAAAAAAAABnJlZnVuZAAAAAAACwAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAAC0NvbnRyaWJ1dGVkAAAAAAEAAAALY29udHJpYnV0ZWQAAAAABAAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAEAAAAAAAAABXJvdW5kAAAAAAAABAAAAAAAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAADENpcmNsZUNsb3NlZAAAAAEAAAANY2lyY2xlX2Nsb3NlZAAAAAAAAAIAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAZzdGF0dXMAAAAAB9AAAAAGU3RhdHVzAAAAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAADE1lbWJlckpvaW5lZAAAAAEAAAANbWVtYmVyX2pvaW5lZAAAAAAAAAQAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAAAAAAAAhwb3NpdGlvbgAAAAQAAAAAAAAAAAAAAApjb2xsYXRlcmFsAAAAAAALAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAADUNpcmNsZUNyZWF0ZWQAAAAAAAABAAAADmNpcmNsZV9jcmVhdGVkAAAAAAAEAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAAAAAAAAHY3JlYXRvcgAAAAATAAAAAAAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAAAAAALbWF4X21lbWJlcnMAAAAABAAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAADUNpcmNsZVN0YXJ0ZWQAAAAAAAABAAAADmNpcmNsZV9zdGFydGVkAAAAAAADAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAAAAAAAAHbWVtYmVycwAAAAAEAAAAAAAAAAAAAAAOZmlyc3RfZGVhZGxpbmUAAAAAAAYAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAADkNvbGxhdGVyYWxVc2VkAAAAAAABAAAAD2NvbGxhdGVyYWxfdXNlZAAAAAAFAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAAAAAAAAFcm91bmQAAAAAAAAEAAAAAAAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAAAAAAHc3RyaWtlcwAAAAAEAAAAAAAAAAI=",
        "AAAAAAAAAFdKb2luIGEgZm9ybWluZyBjaXJjbGUgYXQgdGhlIGJhY2sgb2YgdGhlIGxpbmUsIGxvY2tpbmcKYHNlYXRzIC0gMSAtIHBvc2l0aW9uYCBwYXltZW50cy4AAAAABGpvaW4AAAACAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAA",
        "AAAAAAAAAENXaXRoZHJhdyBtb25leSB0aGF0IGNvdWxkbid0IGJlIHB1c2hlZCB0byB5b3UgZWFybGllciAoc2VlIGBvd2VkYCkuAAAAAAVjbGFpbQAAAAAAAAIAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAEAAAAL",
        "AAAAAAAAAIlMZWF2ZSBhbiBvcmJpdCB0aGF0IGhhc24ndCBzdGFydGVkLCBnZXR0aW5nIHRoZSBkZXBvc2l0IGJhY2suIE1lbWJlcnMKYmVoaW5kIHlvdSBtb3ZlIHVwIG9uZSBwbGFjZS4gVGhlIGNyZWF0b3IgY2FuJ3QgbGVhdmU7IHRoZXkgY2FuY2VsLgAAAAAAAAVsZWF2ZQAAAAAAAAIAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAA=",
        "AAAAAAAAAHhDcmVhdG9yIHN0YXJ0cyB0aGUgY2lyY2xlIChuZWVkcyBhdCBsZWFzdCAzIG1lbWJlcnMpLiBQYXlvdXQgb3JkZXIgaXMKam9pbiBvcmRlci4gRmlyc3QgZGVhZGxpbmUgPSBub3cgKyByb3VuZCBkdXJhdGlvbi4AAAAFc3RhcnQAAAAAAAACAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAAAAAAZjYWxsZXIAAAAAABMAAAAA",
        "AAAAAAAAAAAAAAAFdG9rZW4AAAAAAAAAAAAAAQAAABM=",
        "AAAAAAAAAfdBbnlvbmUgbWF5IGNhbGwuIFBheXMgdGhpcyByb3VuZCdzIHJlY2lwaWVudCBvbmNlIGV2ZXJ5b25lIGhhcyBwYWlkLApvciBhZnRlciB0aGUgZGVhZGxpbmUuIEZvciBlYWNoIG1pc3NlZCBwYXltZW50OgotIHRoZSBtZW1iZXIgd2FzIGFscmVhZHkgcGFpZCBvdXQ6IHRoZWlyIGRlcG9zaXQgcGF5cyBpdDsKLSB0aGUgbWVtYmVyIHdhc24ndCBwYWlkIG91dCB5ZXQ6IGl0IGJlY29tZXMgYW4gSU9VIHRvIHRoaXMgcm91bmQncwpyZWNpcGllbnQsIHJlcGFpZCBmcm9tIHRoYXQgbWVtYmVyJ3Mgb3duIHBheW91dCBsYXRlcjsKLSB0aGUgcmVjaXBpZW50IG1pc3NlZCB0aGVpciBvd24gcGF5bWVudDogdGhleSBnZXQgb25lIHBheW1lbnQgbGVzcy4KQmVmb3JlIHRoZSByZWNpcGllbnQgaXMgcGFpZCwgYW55IElPVXMgdGhleSBvd2UgYXJlIHJlcGFpZCBmcm9tIHRoZWlyCnBheW91dC4gRXZlcnkgbWlzcyBpcyBhIHN0cmlrZS4gUmV0dXJucyB0aGUgc3RhdHVzIGFmdGVyIHRoZSBjYWxsLgAAAAAGcGF5b3V0AAAAAAABAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAB9AAAAAGU3RhdHVzAAA=",
        "AAAAAAAAAAAAAAAJZ2V0X3JvdW5kAAAAAAAAAgAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAAAAAAFcm91bmQAAAAAAAAEAAAAAQAAB9AAAAAFUm91bmQAAAA=",
        "AAAAAAAAAHRQYXkgdGhpcyByb3VuZCdzIGNvbnRyaWJ1dGlvbi4gTXVzdCBiZSBhIG1lbWJlciwgdGhlIGN1cnJlbnQgcm91bmQsIG9uCm9yIGJlZm9yZSB0aGUgZGVhZGxpbmUsIGFuZCBub3QgYWxyZWFkeSBwYWlkLgAAAApjb250cmlidXRlAAAAAAADAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAAAAAABXJvdW5kAAAAAAAABAAAAAA=",
        "AAAAAAAAAAAAAAAKZ2V0X2NpcmNsZQAAAAAAAQAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAfQAAAABkNpcmNsZQAA",
        "AAAAAAAAAAAAAAAKZ2V0X21lbWJlcgAAAAAAAgAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAB9AAAAAGTWVtYmVyAAA=",
        "AAAAAAAAAAAAAAAMY2lyY2xlX2NvdW50AAAAAAAAAAEAAAAE",
        "AAAAAAAAARtTZXR0bGUgYSBjaXJjbGUgYW5kIHJldHVybiBkZXBvc2l0cy4gQW55b25lIG1heSBjYWxsIG9uY2UgaXQgaXMKYENvbXBsZXRlZGA7IG9ubHkgdGhlIGNyZWF0b3IgbWF5IGNhbmNlbCBhIGBGb3JtaW5nYCBjaXJjbGUgKGBjYWxsZXJgCm11c3QgYmUgdGhlIGNyZWF0b3IgaW4gdGhhdCBjYXNlKS4KLSBDb21wbGV0ZWQ6IHVudXNlZCBkZXBvc2l0cyByZWZ1bmRlZCwgYGNpcmNsZXNfY29tcGxldGVkYCArMSBlYWNoLgotIEZvcm1pbmc6IGV2ZXJ5IGRlcG9zaXQgcmVmdW5kZWQgKENhbmNlbGxlZCkuAAAAAAxjbG9zZV9jaXJjbGUAAAACAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAAAAAAZjYWxsZXIAAAAAABMAAAABAAAH0AAAAAZTdGF0dXMAAA==",
        "AAAAAAAAAI9gdG9rZW5gIGlzIHRoZSBvbmx5IGFzc2V0IGNpcmNsZXMgbWF5IHVzZSAodGVzdG5ldCBVU0RDIFNBQykuIEZpeGluZyBpdAphdCBkZXBsb3kgdGltZSBtZWFucyByZXB1dGF0aW9uIGNhbid0IGJlIGZhcm1lZCB3aXRoIGEgd29ydGhsZXNzIHRva2VuLgAAAAANX19jb25zdHJ1Y3RvcgAAAAAAAAEAAAAAAAAABXRva2VuAAAAAAAAEwAAAAA=",
        "AAAAAAAAAFZDcmVhdGUgYSBjaXJjbGUuIFRoZSBjcmVhdG9yIGpvaW5zIGF0IHBvc2l0aW9uIDAgYW5kIGxvY2tzCmBtYXhfbWVtYmVycyAtIDFgIHBheW1lbnRzLgAAAAAADWNyZWF0ZV9jaXJjbGUAAAAAAAAGAAAAAAAAAAdjcmVhdG9yAAAAABMAAAAAAAAABG5hbWUAAAAQAAAAAAAAAAR0ZXJtAAAAEAAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAttYXhfbWVtYmVycwAAAAAEAAAAAAAAAApyb3VuZF9zZWNzAAAAAAAGAAAAAQAAAAQ=",
        "AAAAAAAAAAAAAAAOZ2V0X3JlcHV0YXRpb24AAAAAAAEAAAAAAAAAA3dobwAAAAATAAAAAQAAB9AAAAAKUmVwdXRhdGlvbgAA" ]),
      options
    )
  }
  public readonly fromJSON = {
    join: this.txFromJSON<null>,
        claim: this.txFromJSON<i128>,
        leave: this.txFromJSON<null>,
        start: this.txFromJSON<null>,
        token: this.txFromJSON<string>,
        payout: this.txFromJSON<Status>,
        get_round: this.txFromJSON<Round>,
        contribute: this.txFromJSON<null>,
        get_circle: this.txFromJSON<Circle>,
        get_member: this.txFromJSON<Member>,
        circle_count: this.txFromJSON<u32>,
        close_circle: this.txFromJSON<Status>,
        create_circle: this.txFromJSON<u32>,
        get_reputation: this.txFromJSON<Reputation>
  }
}