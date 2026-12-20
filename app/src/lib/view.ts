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

/** headline for the dashboard card */
export function headline(v: CircleView, local: (n: number) => string, me?: string, name = (a: string) => a): string {
  if (v.status === Status.Forming) return `${v.members.length} of ${v.maxMembers} joined — waiting to start.`;
  if (v.status === Status.Defaulted) return "Paused: missed payments exceeded collateral. Members can dissolve and get refunds.";
  if (v.status === Status.Completed) return "Everyone has received the pot. Collect your collateral back.";
  if (v.status === Status.Closed) return "Circle finished. Collateral returned.";
  if (v.status === Status.Cancelled) return "Cancelled before it started. Collateral returned.";
  const when = v.deadline ? relDay(v.deadline) : "";
  if (v.recipient === me) return `You're up — ${local(v.pot)} lands ${when.startsWith("in") || when.endsWith("ago") ? when : `on ${when}`}.`;
  if (v.myPosition === v.round + 1) return `You're up next — after ${name(v.recipient!)} this round.`;
  if (!v.iPaid && v.isMember && !v.deadlinePassed) return `Your ${local(v.amount)} is due ${when}.`;
  return `${v.paid.length + v.covered.length} of ${v.totalRounds} members have contributed.`;
}
