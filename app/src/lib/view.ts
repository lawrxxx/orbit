import type { RingSeat } from "@/components/Ring";
// Pure helpers turning on-chain state into plain-English UI facts.
import { Status, type Circle, type Round } from "orbit-client";
import { fromUnits } from "./config";
import { localOrbitName } from "./orbitNames";

export type CircleView = {
  id: number;
  name: string;
  term: string;
  amount: number;
  deposit: number; // mine if a member, else what the next person to join locks
  depositFor: (position: number) => number; // (seats - 1 - position) payments
  pot: number;
  members: string[];
  maxMembers: number;
  status: Status;
  round: number; // 0-based
  totalRounds: number;
  deadline: Date | null;
  recipient: string | null;
  paid: string[];
  covered: string[];
  deferred: string[]; // missed before their payout; owed to this round's recipient
  collected: number;
  remaining: number;
  isMember: boolean;
  myPosition: number; // -1 if not a member
  iPaid: boolean;
  deadlinePassed: boolean;
  canPayout: boolean;
  roundSecs: number;
  creator: string;
};

export function toView(c: Circle, r: Round | null, me?: string, now = Date.now()): CircleView {
  const members = c.members as string[];
  const amount = fromUnits(c.amount);
  const n = members.length;
  const active = c.status === Status.Active;
  const deadline = active ? new Date(Number(c.round_deadline) * 1000) : null;
  const paid = (r?.contributed as string[]) ?? [];
  const deadlinePassed = !!deadline && now > deadline.getTime();
  const myPosition = me ? members.indexOf(me) : -1;
  // Deposits are priced by payout position. While forming they're sized for
  // max_members; start trims them to the real size.
  const seats = c.status === Status.Forming ? c.max_members : n;
  const depositAt = (p: number) => amount * Math.max(0, seats - 1 - p);
  return {
    id: c.id,
    name: localOrbitName(c.id) ?? (c.name && c.name !== "Orbit" ? c.name : `ORBIT-${c.id}`),
    term: c.term,
    amount,
    deposit: depositAt(myPosition >= 0 ? myPosition : n),
    depositFor: depositAt,
    pot: amount * (n || c.max_members),
    members,
    maxMembers: c.max_members,
    status: c.status,
    round: c.current_round,
    totalRounds: n,
    deadline,
    recipient: active ? members[c.current_round] : null,
    paid,
    covered: (r?.covered as string[]) ?? [],
    deferred: (r?.deferred as string[]) ?? [],
    collected: r ? fromUnits(r.pot) : 0,
    remaining: active ? amount * n - (r ? fromUnits(r.pot) : 0) : 0,
    isMember: myPosition >= 0,
    myPosition,
    iPaid: !!me && paid.includes(me),
    deadlinePassed,
    canPayout: active && (paid.length === n || deadlinePassed),
    roundSecs: Number(c.round_secs),
    creator: c.creator,
  };
}

export function relDay(d: Date, now = Date.now()): string {
  const ms = d.getTime() - now;
  const abs = Math.abs(ms);
  const mins = Math.round(abs / 60000);
  const hours = Math.round(abs / 3_600_000);
  const days = Math.round(abs / 86_400_000);
  const s = mins < 60 ? `${mins} min` : hours < 36 ? `${hours} hr` : `${days} days`;
  if (ms < 0) return `${s} ago`;
  if (days <= 6 && hours >= 36) return d.toLocaleDateString(undefined, { weekday: "long" });
  return `in ${s}`;
}

export function durationLabel(secs: number): string {
  if (secs % 604800 === 0) return secs === 604800 ? "every week" : `every ${secs / 604800} weeks`;
  if (secs % 86400 === 0) return secs === 86400 ? "every day" : `every ${secs / 86400} days`;
  if (secs % 3600 === 0) return `every ${secs / 3600} hr`;
  return `every ${Math.round(secs / 60)} min`;
}


/** Ring seats from real state. `received` comes from get_member when known, else inferred from round order. */
export function seatsFor(v: CircleView, me?: string, received?: (a: string) => boolean | undefined): RingSeat[] {
  const seats: RingSeat[] = v.members.map((a, i) => {
    const got = received?.(a) ?? (i < v.round || v.status === Status.Completed || v.status === Status.Closed);
    let state: RingSeat["state"] = "waiting";
    if (v.status === Status.Forming) state = "paid";
    else if (v.status === Status.Active) {
      if (i === v.round) state = "receiving";
      else if (v.deferred.includes(a)) state = "missed";
      else if (v.covered.includes(a)) state = "covered";
      else if (v.paid.includes(a)) state = "paid";
      else if (got) state = "received";
    } else state = got ? "received" : "waiting";
    return { state, me: a === me };
  });
  if (v.status === Status.Forming) for (let i = v.members.length; i < v.maxMembers; i++) seats.push({ state: "open" });
  return seats;
}

/** Dashboard lead for one orbit: a sentence, then a supporting line. */
export function lead(v: CircleView, local: (n: number) => string, me?: string, name = (a: string) => a): { title: string; detail: string } {
  const when = v.deadline ? relDay(v.deadline) : "";
  switch (v.status) {
    case Status.Forming:
      return { title: "Waiting for members.", detail: `${v.members.length} of ${v.maxMembers} have joined. You need at least 3 to start.` };
    case Status.Completed:
      return { title: "Everyone has been paid out.", detail: "Close the orbit to get your deposit back." };
    case Status.Closed:
      return { title: "This orbit is closed.", detail: "Deposits have been returned." };
    case Status.Cancelled:
      return { title: "This orbit was cancelled.", detail: "It never started. Deposits were returned." };
  }
  if (v.recipient === me) return { title: "Your payout is this round.", detail: `You get ${local(v.pot)}. Any member can send it once everyone has paid, or after the deadline (${when}).` };
  if (v.myPosition === v.round + 1) return { title: "You're up next.", detail: `${name(v.recipient!)} gets this round's payout. You get ${local(v.pot)} in the round after.` };
  if (v.isMember && !v.iPaid && !v.deadlinePassed) return { title: `${local(v.amount)} due ${when}.`, detail: `Round ${v.round + 1} of ${v.totalRounds}. This round's payout goes to ${name(v.recipient!)}.` };
  return { title: `Round ${v.round + 1} of ${v.totalRounds}.`, detail: `${v.paid.length + v.covered.length} of ${v.totalRounds} members have paid this round.` };
}
