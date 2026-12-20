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
    contractId: "CCPT3YXJMBMHVR4RNEXXPYCNRGUR6SMORNCURWGEH3PAPPUGBUV3TO4A",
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
  18: {message:"Overflow"}
}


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
 * Collateral still locked. Either `amount` or 0 (consumed once).
 */
collateral: i128;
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
   * Join a forming circle, locking one contribution as collateral.
   */
  join: ({circle_id, member}: {circle_id: u32, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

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
   * Anyone may call. If the round is fully funded, pay the recipient.
   * If the deadline has passed, first cover every missed contribution from
   * that member's collateral (recording a strike). If collateral can't
   * cover everyone, the circle moves to `Defaulted` and nothing is paid.
   * Returns the status after the call.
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
   * Settle a circle and return funds. Anyone may call once it is
   * `Completed` or `Defaulted`; only the creator may cancel a `Forming`
   * circle (`caller` must be the creator in that case).
   * - Completed: unused collateral refunded, `circles_completed` +1 each.
   * - Defaulted: current-round contributions returned to payers and unused
   * collateral refunded. Consumed collateral is never refunded.
   * - Forming: every member's collateral refunded (Cancelled).
   */
  close_circle: ({circle_id, caller}: {circle_id: u32, caller: string}, options?: MethodOptions) => Promise<AssembledTransaction<Status>>

  /**
   * Construct and simulate a create_circle transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Create a circle. The creator joins at position 0 and locks one
   * contribution as collateral.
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
      new ContractSpec([ "AAAABAAAAAAAAAAAAAAABUVycm9yAAAAAAAAEgAAAAAAAAAOQ2lyY2xlTm90Rm91bmQAAAAAAAEAAAAAAAAACU5vdE1lbWJlcgAAAAAAAAIAAAAAAAAADUFscmVhZHlNZW1iZXIAAAAAAAADAAAAAAAAAApDaXJjbGVGdWxsAAAAAAAEAAAAAAAAAApOb3RGb3JtaW5nAAAAAAAFAAAAAAAAAAlOb3RBY3RpdmUAAAAAAAAGAAAAAAAAAApOb3RDcmVhdG9yAAAAAAAHAAAAAAAAAA1Ub29GZXdNZW1iZXJzAAAAAAAACAAAAAAAAAAKV3JvbmdSb3VuZAAAAAAACQAAAAAAAAAORGVhZGxpbmVQYXNzZWQAAAAAAAoAAAAAAAAAEkFscmVhZHlDb250cmlidXRlZAAAAAAACwAAAAAAAAAJTm90RnVuZGVkAAAAAAAADAAAAAAAAAANSW52YWxpZEFtb3VudAAAAAAAAA0AAAAAAAAAEkludmFsaWRNZW1iZXJDb3VudAAAAAAADgAAAAAAAAAPSW52YWxpZER1cmF0aW9uAAAAAA8AAAAAAAAAC0ludmFsaWRUZXh0AAAAABAAAAAAAAAAC05vdENsb3NhYmxlAAAAABEAAAAAAAAACE92ZXJmbG93AAAAEg==",
        "AAAAAQAAAAAAAAAAAAAABVJvdW5kAAAAAAAACAAAACxNZW1iZXJzIHdobyBjb250cmlidXRlZCB0aGVtc2VsdmVzLCBvbiB0aW1lLgAAAAtjb250cmlidXRlZAAAAAPqAAAAEwAAAEJNZW1iZXJzIHdob3NlIG1pc3NlZCBjb250cmlidXRpb24gd2FzIGNvdmVyZWQgYnkgdGhlaXIgY29sbGF0ZXJhbC4AAAAAAAdjb3ZlcmVkAAAAA+oAAAATAAAAAAAAAAhkZWFkbGluZQAAAAYAAAAAAAAABWluZGV4AAAAAAAABAAAAAAAAAAIcGFpZF9vdXQAAAABAAAAJ1Rva2VucyBjb2xsZWN0ZWQgZm9yIHRoaXMgcm91bmQgc28gZmFyLgAAAAADcG90AAAAAAsAAAAAAAAACXJlY2lwaWVudAAAAAAAABMAAAA+TWVtYmVycyB3aG8gbWlzc2VkIGFuZCBoYWQgbm8gY29sbGF0ZXJhbCBsZWZ0IChibG9ja3MgcGF5b3V0KS4AAAAAAAl1bmNvdmVyZWQAAAAAAAPqAAAAEw==",
        "AAAAAQAAAAAAAAAAAAAABkNpcmNsZQAAAAAADgAAAERDb250cmlidXRpb24gcGVyIG1lbWJlciBwZXIgcm91bmQsIGluIHRva2VuIGJhc2UgdW5pdHMgKFVTREM6IDcgZHApLgAAAAZhbW91bnQAAAAAAAsAAAAAAAAACmNyZWF0ZWRfYXQAAAAAAAYAAAAAAAAAB2NyZWF0b3IAAAAAEwAAAEMwLWJhc2VkIGluZGV4IG9mIHRoZSByb3VuZCBpbiBwcm9ncmVzcyAoPT0gbnVtYmVyIG9mIHBheW91dHMgZG9uZSkuAAAAAA1jdXJyZW50X3JvdW5kAAAAAAAABAAAAEdUb2tlbnMgdGhpcyBjb250cmFjdCBob2xkcyBvbiBiZWhhbGYgb2YgdGhpcyBjaXJjbGUgKGNvbGxhdGVyYWwgKyBwb3QpLgAAAAAEaGVsZAAAAAsAAAAAAAAAAmlkAAAAAAAEAAAAAAAAAAttYXhfbWVtYmVycwAAAAAEAAAAAAAAAAdtZW1iZXJzAAAAA+oAAAATAAAAAAAAAARuYW1lAAAAEAAAAAAAAAAOcm91bmRfZGVhZGxpbmUAAAAAAAYAAAAAAAAACnJvdW5kX3NlY3MAAAAAAAYAAAAAAAAABnN0YXR1cwAAAAAH0AAAAAZTdGF0dXMAAAAAAEZDdWx0dXJhbCB0ZXJtIGNob3NlbiBieSB0aGUgY3JlYXRvciwgZS5nLiAiYWpvIiwgInRhbmRhIiwgImNoaXQgZnVuZCIuAAAAAAAEdGVybQAAABAAAAAAAAAABXRva2VuAAAAAAAAEw==",
        "AAAAAQAAAAAAAAAAAAAABk1lbWJlcgAAAAAABwAAAAAAAAAHYWRkcmVzcwAAAAATAAAAPkNvbGxhdGVyYWwgc3RpbGwgbG9ja2VkLiBFaXRoZXIgYGFtb3VudGAgb3IgMCAoY29uc3VtZWQgb25jZSkuAAAAAAAKY29sbGF0ZXJhbAAAAAAACwAAACZQYXlvdXQgcG9zaXRpb24gKDAtYmFzZWQsIGpvaW4gb3JkZXIpLgAAAAAACHBvc2l0aW9uAAAABAAAAAAAAAAPcmVjZWl2ZWRfcGF5b3V0AAAAAAEAAAAAAAAACHJlZnVuZGVkAAAAAQAAAAAAAAAOcm91bmRzX29uX3RpbWUAAAAAAAQAAAAAAAAAB3N0cmlrZXMAAAAABA==",
        "AAAAAwAAAAAAAAAAAAAABlN0YXR1cwAAAAAABgAAADBBY2NlcHRpbmcgbWVtYmVycy4gQ29sbGF0ZXJhbCBpcyBsb2NrZWQgb24gam9pbi4AAAAHRm9ybWluZwAAAAAAAAAAE1JvdW5kcyBhcmUgcnVubmluZy4AAAAABkFjdGl2ZQAAAAAAAQAAAENFdmVyeSBtZW1iZXIgaGFzIHJlY2VpdmVkIHRoZSBwb3Qgb25jZS4gQ29sbGF0ZXJhbCBjYW4gYmUgcmVmdW5kZWQuAAAAAAlDb21wbGV0ZWQAAAAAAAACAAAAgEEgZGVhZGxpbmUgcGFzc2VkIGFuZCBjb2xsYXRlcmFsIGNvdWxkIG5vdCBjb3ZlciBldmVyeSBtaXNzZWQKY29udHJpYnV0aW9uLiBQYXlvdXQgaXMgYmxvY2tlZDsgdGhlIGNpcmNsZSBjYW4gb25seSBiZSBkaXNzb2x2ZWQuAAAACURlZmF1bHRlZAAAAAAAAAMAAAA/Q29sbGF0ZXJhbCBhbmQgYW55IHN0cmFuZGVkIGZ1bmRzIGhhdmUgYmVlbiByZXR1cm5lZC4gVGVybWluYWwuAAAAAAZDbG9zZWQAAAAAAAQAAAA+Q3JlYXRvciBjYW5jZWxsZWQgYmVmb3JlIHN0YXJ0OyBjb2xsYXRlcmFsIHJldHVybmVkLiBUZXJtaW5hbC4AAAAAAAlDYW5jZWxsZWQAAAAAAAAF",
        "AAAABQAAAAAAAAAAAAAAB1BhaWRPdXQAAAAAAQAAAAZwYXlvdXQAAAAAAAQAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAlyZWNpcGllbnQAAAAAAAATAAAAAQAAAAAAAAAFcm91bmQAAAAAAAAEAAAAAAAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAACFJlZnVuZGVkAAAAAQAAAAZyZWZ1bmQAAAAAAAMAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAAAAAAAAZhbW91bnQAAAAAAAsAAAAAAAAAAg==",
        "AAAAAQAAAAAAAAAAAAAAClJlcHV0YXRpb24AAAAAAAQAAAAAAAAAEWNpcmNsZXNfY29tcGxldGVkAAAAAAAABAAAAAAAAAAOY2lyY2xlc19qb2luZWQAAAAAAAQAAAAAAAAADnJvdW5kc19vbl90aW1lAAAAAAAEAAAAAAAAAAdzdHJpa2VzAAAAAAQ=",
        "AAAABQAAAAAAAAAAAAAAC0NvbnRyaWJ1dGVkAAAAAAEAAAALY29udHJpYnV0ZWQAAAAABAAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAEAAAAAAAAABXJvdW5kAAAAAAAABAAAAAAAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAADENpcmNsZUNsb3NlZAAAAAEAAAANY2lyY2xlX2Nsb3NlZAAAAAAAAAIAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAZzdGF0dXMAAAAAB9AAAAAGU3RhdHVzAAAAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAADE1lbWJlckpvaW5lZAAAAAEAAAANbWVtYmVyX2pvaW5lZAAAAAAAAAQAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAAAAAAAAhwb3NpdGlvbgAAAAQAAAAAAAAAAAAAAApjb2xsYXRlcmFsAAAAAAALAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAADUNpcmNsZUNyZWF0ZWQAAAAAAAABAAAADmNpcmNsZV9jcmVhdGVkAAAAAAAEAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAAAAAAAAHY3JlYXRvcgAAAAATAAAAAAAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAAAAAALbWF4X21lbWJlcnMAAAAABAAAAAAAAAAC",
        "AAAABQAAAAAAAAAAAAAADUNpcmNsZVN0YXJ0ZWQAAAAAAAABAAAADmNpcmNsZV9zdGFydGVkAAAAAAADAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAAAAAAAAHbWVtYmVycwAAAAAEAAAAAAAAAAAAAAAOZmlyc3RfZGVhZGxpbmUAAAAAAAYAAAAAAAAAAg==",
        "AAAABQAAAAAAAAAAAAAADkNvbGxhdGVyYWxVc2VkAAAAAAABAAAAD2NvbGxhdGVyYWxfdXNlZAAAAAAFAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAAAAAAAAFcm91bmQAAAAAAAAEAAAAAAAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAAAAAAHc3RyaWtlcwAAAAAEAAAAAAAAAAI=",
        "AAAABQAAAAAAAAAAAAAAD0NpcmNsZURlZmF1bHRlZAAAAAABAAAAEGNpcmNsZV9kZWZhdWx0ZWQAAAADAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAQAAAAAAAAAFcm91bmQAAAAAAAAEAAAAAAAAAAAAAAAJdW5jb3ZlcmVkAAAAAAAABAAAAAAAAAAC",
        "AAAAAAAAAD5Kb2luIGEgZm9ybWluZyBjaXJjbGUsIGxvY2tpbmcgb25lIGNvbnRyaWJ1dGlvbiBhcyBjb2xsYXRlcmFsLgAAAAAABGpvaW4AAAACAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAA",
        "AAAAAAAAAHhDcmVhdG9yIHN0YXJ0cyB0aGUgY2lyY2xlIChuZWVkcyBhdCBsZWFzdCAzIG1lbWJlcnMpLiBQYXlvdXQgb3JkZXIgaXMKam9pbiBvcmRlci4gRmlyc3QgZGVhZGxpbmUgPSBub3cgKyByb3VuZCBkdXJhdGlvbi4AAAAFc3RhcnQAAAAAAAACAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAAAAAAZjYWxsZXIAAAAAABMAAAAA",
        "AAAAAAAAAAAAAAAFdG9rZW4AAAAAAAAAAAAAAQAAABM=",
        "AAAAAAAAATNBbnlvbmUgbWF5IGNhbGwuIElmIHRoZSByb3VuZCBpcyBmdWxseSBmdW5kZWQsIHBheSB0aGUgcmVjaXBpZW50LgpJZiB0aGUgZGVhZGxpbmUgaGFzIHBhc3NlZCwgZmlyc3QgY292ZXIgZXZlcnkgbWlzc2VkIGNvbnRyaWJ1dGlvbiBmcm9tCnRoYXQgbWVtYmVyJ3MgY29sbGF0ZXJhbCAocmVjb3JkaW5nIGEgc3RyaWtlKS4gSWYgY29sbGF0ZXJhbCBjYW4ndApjb3ZlciBldmVyeW9uZSwgdGhlIGNpcmNsZSBtb3ZlcyB0byBgRGVmYXVsdGVkYCBhbmQgbm90aGluZyBpcyBwYWlkLgpSZXR1cm5zIHRoZSBzdGF0dXMgYWZ0ZXIgdGhlIGNhbGwuAAAAAAZwYXlvdXQAAAAAAAEAAAAAAAAACWNpcmNsZV9pZAAAAAAAAAQAAAABAAAH0AAAAAZTdGF0dXMAAA==",
        "AAAAAAAAAAAAAAAJZ2V0X3JvdW5kAAAAAAAAAgAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAAAAAAFcm91bmQAAAAAAAAEAAAAAQAAB9AAAAAFUm91bmQAAAA=",
        "AAAAAAAAAHRQYXkgdGhpcyByb3VuZCdzIGNvbnRyaWJ1dGlvbi4gTXVzdCBiZSBhIG1lbWJlciwgdGhlIGN1cnJlbnQgcm91bmQsIG9uCm9yIGJlZm9yZSB0aGUgZGVhZGxpbmUsIGFuZCBub3QgYWxyZWFkeSBwYWlkLgAAAApjb250cmlidXRlAAAAAAADAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAAAAAABXJvdW5kAAAAAAAABAAAAAA=",
        "AAAAAAAAAAAAAAAKZ2V0X2NpcmNsZQAAAAAAAQAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAEAAAfQAAAABkNpcmNsZQAA",
        "AAAAAAAAAAAAAAAKZ2V0X21lbWJlcgAAAAAAAgAAAAAAAAAJY2lyY2xlX2lkAAAAAAAABAAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAB9AAAAAGTWVtYmVyAAA=",
        "AAAAAAAAAAAAAAAMY2lyY2xlX2NvdW50AAAAAAAAAAEAAAAE",
        "AAAAAAAAAbhTZXR0bGUgYSBjaXJjbGUgYW5kIHJldHVybiBmdW5kcy4gQW55b25lIG1heSBjYWxsIG9uY2UgaXQgaXMKYENvbXBsZXRlZGAgb3IgYERlZmF1bHRlZGA7IG9ubHkgdGhlIGNyZWF0b3IgbWF5IGNhbmNlbCBhIGBGb3JtaW5nYApjaXJjbGUgKGBjYWxsZXJgIG11c3QgYmUgdGhlIGNyZWF0b3IgaW4gdGhhdCBjYXNlKS4KLSBDb21wbGV0ZWQ6IHVudXNlZCBjb2xsYXRlcmFsIHJlZnVuZGVkLCBgY2lyY2xlc19jb21wbGV0ZWRgICsxIGVhY2guCi0gRGVmYXVsdGVkOiBjdXJyZW50LXJvdW5kIGNvbnRyaWJ1dGlvbnMgcmV0dXJuZWQgdG8gcGF5ZXJzIGFuZCB1bnVzZWQKY29sbGF0ZXJhbCByZWZ1bmRlZC4gQ29uc3VtZWQgY29sbGF0ZXJhbCBpcyBuZXZlciByZWZ1bmRlZC4KLSBGb3JtaW5nOiBldmVyeSBtZW1iZXIncyBjb2xsYXRlcmFsIHJlZnVuZGVkIChDYW5jZWxsZWQpLgAAAAxjbG9zZV9jaXJjbGUAAAACAAAAAAAAAAljaXJjbGVfaWQAAAAAAAAEAAAAAAAAAAZjYWxsZXIAAAAAABMAAAABAAAH0AAAAAZTdGF0dXMAAA==",
        "AAAAAAAAAI9gdG9rZW5gIGlzIHRoZSBvbmx5IGFzc2V0IGNpcmNsZXMgbWF5IHVzZSAodGVzdG5ldCBVU0RDIFNBQykuIEZpeGluZyBpdAphdCBkZXBsb3kgdGltZSBtZWFucyByZXB1dGF0aW9uIGNhbid0IGJlIGZhcm1lZCB3aXRoIGEgd29ydGhsZXNzIHRva2VuLgAAAAANX19jb25zdHJ1Y3RvcgAAAAAAAAEAAAAAAAAABXRva2VuAAAAAAAAEwAAAAA=",
        "AAAAAAAAAFpDcmVhdGUgYSBjaXJjbGUuIFRoZSBjcmVhdG9yIGpvaW5zIGF0IHBvc2l0aW9uIDAgYW5kIGxvY2tzIG9uZQpjb250cmlidXRpb24gYXMgY29sbGF0ZXJhbC4AAAAAAA1jcmVhdGVfY2lyY2xlAAAAAAAABgAAAAAAAAAHY3JlYXRvcgAAAAATAAAAAAAAAARuYW1lAAAAEAAAAAAAAAAEdGVybQAAABAAAAAAAAAABmFtb3VudAAAAAAACwAAAAAAAAALbWF4X21lbWJlcnMAAAAABAAAAAAAAAAKcm91bmRfc2VjcwAAAAAABgAAAAEAAAAE",
        "AAAAAAAAAAAAAAAOZ2V0X3JlcHV0YXRpb24AAAAAAAEAAAAAAAAAA3dobwAAAAATAAAAAQAAB9AAAAAKUmVwdXRhdGlvbgAA" ]),
      options
    )
  }
  public readonly fromJSON = {
    join: this.txFromJSON<null>,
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