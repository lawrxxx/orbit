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
  [Status.Forming]: "Gathering",
  [Status.Active]: "In progress",
  [Status.Completed]: "Completed",
  [Status.Defaulted]: "Paused",
  [Status.Closed]: "Closed",
  [Status.Cancelled]: "Cancelled",
};

/** Contract error codes → plain English */
export const ERRORS: Record<number, string> = {
  1: "That circle doesn't exist.",
  2: "You're not a member of this circle.",
  3: "You're already in this circle.",
  4: "This circle is full.",
  5: "This circle has already started.",
  6: "This circle isn't running right now.",
  7: "Only the person who created the circle can do that.",
  8: "You need at least 3 members to start.",
  9: "That round isn't open.",
  10: "The deadline for this round has passed.",
  11: "You've already paid this round.",
  12: "Not everyone has paid yet, and the deadline hasn't passed.",
  13: "Amount must be greater than zero.",
  14: "Circles need 3–10 members.",
  15: "Round length is out of range.",
  16: "Please check the name and savings term.",
  17: "This circle can't be closed yet.",
  18: "Amount too large.",
};

export function explainError(e: unknown): string {
  const s = e instanceof Error ? e.message : String(e);
  const m = s.match(/Error\(Contract, #(\d+)\)/) ?? s.match(/#(\d+)/);
  if (m && ERRORS[Number(m[1])]) return ERRORS[Number(m[1])];
  if (/resulting balance is not within the allowed range|balance/i.test(s)) return "Not enough USDC in your wallet.";
  if (/NotAllowedError|cancel/i.test(s)) return "Passkey prompt was cancelled.";
  return s.length > 180 ? s.slice(0, 180) + "…" : s;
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
      const amount = data?.amount != null ? fromUnits(data.amount as bigint) : undefined;
      const round = data?.round != null ? Number(data.round) : undefined;
      items.push({ hash: ev.txHash, ledger: ev.ledger, at: ev.ledgerClosedAt, kind, circleId, address, amount, round });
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
