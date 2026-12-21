// Read-only access to the Orbit contract via simulation (no signing, no fees).
import { Client, Status, type Circle, type Member, type Round, type Reputation } from "orbit-client";
import { rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import { config, fromUnits } from "./config";

export { Status };
export type { Circle, Member, Round, Reputation };

export const readClient = () =>
  new Client({ contractId: config.orbitContractId, rpcUrl: config.rpcUrl, networkPassphrase: config.networkPassphrase });

export const server = new rpc.Server(config.rpcUrl);

export const STATUS_LABEL: Record<number, string> = {
  [Status.Forming]: "Waiting to start",
  [Status.Active]: "Running",
  [Status.Completed]: "Ready to close",
  [Status.Defaulted]: "Paused",
  [Status.Closed]: "Closed",
  [Status.Cancelled]: "Cancelled",
};

/** Contract error codes → plain English */
export const ERRORS: Record<number, string> = {
  1: "That orbit doesn't exist.",
  2: "You're not a member of this orbit.",
  3: "You're already in this orbit.",
  4: "This orbit is full.",
  5: "This orbit has already started.",
  6: "This orbit isn't running right now.",
  7: "Only the person who started the orbit can do that.",
  8: "You need at least 3 members to start.",
  9: "That round isn't open for payments.",
  10: "The deadline for this round has passed, so this payment can't be made. Your deposit will cover it when the payout is sent.",
  11: "You've already paid this round.",
  12: "Not everyone has paid yet. You can send the payout once they have, or after the deadline.",
  13: "Each payment must be at least 1 USDC.",
  14: "An orbit needs between 3 and 10 members.",
  15: "Pick a different round length.",
  16: "Check the orbit name. It may be too long.",
  17: "This orbit can't be closed yet. It closes after everyone has been paid out, or after payouts pause.",
  18: "That amount is too large.",
  19: "Pick a deposit between 1 payment and one less than the number of members.",
  20: "There's nothing for you to collect.",
};

export function explainError(e: unknown): string {
  const s = e instanceof Error ? e.message : String(e);
  const m = s.match(/Error\(Contract, #(\d+)\)/) ?? s.match(/#(\d+)/);
  if (m && ERRORS[Number(m[1])]) return `${ERRORS[Number(m[1])]} No money moved.`;
  if (/trustline|TrustLine/i.test(s)) return "That address can't receive USDC yet. It needs a USDC trustline first. No money moved.";
  if (/resulting balance is not within the allowed range|balance/i.test(s)) return "You don't have enough USDC for this. No money moved. Add money and try again.";
  if (/NotAllowedError|cancel/i.test(s)) return "You cancelled the passkey prompt. No money moved.";
  if (/timeout|timed out|NOT_FOUND|PENDING|fetch|network/i.test(s)) return "We couldn't reach the Stellar network, so we can't confirm whether this went through. Check Receipts before trying again.";
  if (/Transaction (FAILED|ERROR)/i.test(s)) return "The network rejected this transaction. No money moved. Try again in a moment.";
  const short = s.length > 140 ? s.slice(0, 140) + "…" : s;
  return `That didn't go through (${short}). Check Receipts to see whether anything moved before you try again.`;
}

export async function getCircle(id: number): Promise<Circle | null> {
  try {
    const tx = await readClient().get_circle({ circle_id: id });
    return tx.result;
  } catch {
    return null;
  }
}

export async function getCircleCount(): Promise<number> {
  const tx = await readClient().circle_count();
  return Number(tx.result);
}

export async function getRound(id: number, round: number): Promise<Round | null> {
  try {
    return (await readClient().get_round({ circle_id: id, round })).result;
  } catch {
    return null;
  }
}

export async function getMember(id: number, who: string): Promise<Member | null> {
  try {
    return (await readClient().get_member({ circle_id: id, member: who })).result;
  } catch {
    return null;
  }
}

export async function getReputation(who: string): Promise<Reputation> {
  return (await readClient().get_reputation({ who })).result;
}

/** Scan recent circles (newest first). Fine for a hackathon-sized contract; an indexer would replace this. */
export async function listCircles(limit = 40): Promise<Circle[]> {
  const n = await getCircleCount();
  const ids = Array.from({ length: Math.min(n, limit) }, (_, i) => n - i);
  const out = await Promise.all(ids.map(getCircle));
  return out.filter((c): c is Circle => !!c);
}

export async function usdcBalance(address: string): Promise<number> {
  const { Client: TokenClient } = await import("@stellar/stellar-sdk/contract").then((m) => ({ Client: m.Client }));
  const tok = await TokenClient.from({ contractId: config.usdcSac, rpcUrl: config.rpcUrl, networkPassphrase: config.networkPassphrase });
  const tx = await (tok as any).balance({ id: address });
  return fromUnits(tx.result as bigint);
}

export type HistoryItem = {
  hash: string;
  ledger: number;
  at: string;
  kind: string;
  circleId: number;
  address?: string;
  amount?: number;
  round?: number;
  to?: string;
};

/** On-chain history from contract events (RPC keeps ~7 days on testnet). */
export async function getHistory(filter?: { address?: string; circleId?: number }): Promise<HistoryItem[]> {
  const latest = await server.getLatestLedger();
  // RPC keeps ~7 days and scans a bounded ledger window per call, so follow the
  // cursor until it reaches the latest ledger (an empty page does not mean "done").
  const startLedger = Math.max(latest.sequence - 115_000, 1);
  const filters = [{ type: "contract" as const, contractIds: [config.orbitContractId] }];
  const items: HistoryItem[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 40; page++) {
    const res: rpc.Api.GetEventsResponse = await server.getEvents(
      cursor ? { filters, cursor, limit: 200 } : { filters, startLedger, limit: 200 },
    );
    for (const ev of res.events) {
      const topics = ev.topic.map((t: xdr.ScVal) => scValToNative(t));
      const data = scValToNative(ev.value) as Record<string, unknown>;
      const kind = String(topics[0]);
      const circleId = Number(topics[1]);
      const address = typeof topics[2] === "string" ? (topics[2] as string) : (data?.creator as string | undefined);
      const raw = (data?.amount ?? data?.collateral ?? data?.refund) as bigint | undefined;
      const amount = raw != null ? fromUnits(raw) : undefined;
      const round = data?.round != null ? Number(data.round) : undefined;
      const to = typeof data?.to === "string" ? data.to : undefined;
      items.push({ hash: ev.txHash, ledger: ev.ledger, at: ev.ledgerClosedAt, kind, circleId, address, amount, round, to });
    }
    cursor = res.cursor;
    const reached = cursor ? Number(BigInt(cursor.split("-")[0]) >> BigInt(32)) : res.latestLedger;
    if (!cursor || reached >= res.latestLedger - 1) break;
  }
  return items
    .filter((i) => (filter?.circleId == null || i.circleId === filter.circleId) && (filter?.address == null || i.address === filter.address))
    .reverse();
}

export const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
