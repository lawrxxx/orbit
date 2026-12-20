import type { HistoryItem } from "./orbit";

export function describe(h: HistoryItem, name: (a: string) => string, local: (n: number) => string): string {
  const who = h.address ? name(h.address) : "Someone";
  const amt = h.amount != null ? local(h.amount) : "";
  switch (h.kind) {
    case "circle_created": return `${who} started ORBIT-${h.circleId}`;
    case "member_joined": return `${who} joined and locked a ${amt} deposit`;
    case "circle_started": return `ORBIT-${h.circleId} started its first round`;
    case "contributed": return `${who} paid ${amt} for round ${(h.round ?? 0) + 1}`;
    case "collateral_used": return `${who} missed round ${(h.round ?? 0) + 1}. Their deposit covered ${amt}`;
    case "circle_defaulted": return `Payouts paused in round ${(h.round ?? 0) + 1}. A missed payment had no deposit left to cover it`;
    case "payout": return `${who} received the ${amt} payout`;
    case "refund": return `${amt} returned to ${who}`;
    case "owed": return `${amt} is waiting for ${who}. Their account couldn't receive it, so they can collect it later`;
    case "claimed": return `${who} collected ${amt}`;
    case "member_left": return `${who} left and got their ${amt} deposit back`;
    case "circle_closed": return `ORBIT-${h.circleId} closed`;
    default: return h.kind;
  }
}

