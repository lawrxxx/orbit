import type { RingSeat } from "@/components/Ring";
// Pure helpers turning on-chain state into plain-English UI facts.
import { Status, type Circle, type Round } from "orbit-client";
import { fromUnits } from "./config";

export type CircleView = {
  id: number;
  name: string;
  term: string;
  amount: number;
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
  uncovered: string[];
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
  return {
    id: c.id,
    name: c.name,
    term: c.term,
    amount,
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
    uncovered: (r?.uncovered as string[]) ?? [],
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
    else if (v.status === Status.Active || v.status === Status.Defaulted) {
      if (i === v.round) state = "receiving";
      else if (v.uncovered.includes(a)) state = "missed";
      else if (v.covered.includes(a)) state = "covered";
      else if (v.paid.includes(a)) state = "paid";
      else if (got) state = "received";
    } else state = got ? "received" : "waiting";
    return { state, me: a === me };
  });
  if (v.status === Status.Forming) for (let i = v.members.length; i < v.maxMembers; i++) seats.push({ state: "open" });
  return seats;
}

/** Dashboard lead for one circle: a sentence, then a supporting line. Uses the circle's own term. */
export function lead(v: CircleView, local: (n: number) => string, me?: string, name = (a: string) => a): { title: string; detail: string } {
  const term = v.term;
  const when = v.deadline ? relDay(v.deadline) : "";
  const on = when.startsWith("in ") || when.endsWith("ago") ? when : `on ${when}`;
  switch (v.status) {
    case Status.Forming:
      return { title: `Your ${term} is gathering.`, detail: `${v.members.length} of ${v.maxMembers} people have joined. It starts once at least three are in.` };
    case Status.Defaulted:
      return { title: `Your ${term} is paused.`, detail: "A missed payment couldn't be covered by collateral. Members can settle it and take their money back." };
    case Status.Completed:
      return { title: "Everyone has had their turn.", detail: `Settle the ${term} to return unused collateral.` };
    case Status.Closed:
      return { title: `This ${term} is complete.`, detail: "Collateral returned." };
    case Status.Cancelled:
      return { title: `This ${term} was cancelled.`, detail: "Collateral returned before it began." };
  }
  if (v.recipient === me) return { title: "It's your turn.", detail: `${local(v.pot)} expected ${on}.` };
  if (v.myPosition === v.round + 1) return { title: "You're up next.", detail: `${name(v.recipient!)} receives this round. Your ${local(v.pot)} follows.` };
  if (v.isMember && !v.iPaid && !v.deadlinePassed) return { title: `${local(v.amount)} due ${when}.`, detail: `Round ${v.round + 1} of ${v.totalRounds}. The pot goes to ${name(v.recipient!)}.` };
  return { title: `Round ${v.round + 1} of ${v.totalRounds}.`, detail: `${v.paid.length + v.covered.length} of ${v.totalRounds} have contributed.` };
}
