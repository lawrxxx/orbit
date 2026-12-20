import type { HistoryItem } from "./orbit";

export function describe(h: HistoryItem, name: (a: string) => string, local: (n: number) => string): string {
  const who = h.address ? name(h.address) : "Someone";
  const amt = h.amount != null ? local(h.amount) : "";
  switch (h.kind) {
    case "circle_created": return `${who} created circle #${h.circleId}`;
    case "member_joined": return `${who} joined and set aside ${amt}`;
    case "circle_started": return `Circle #${h.circleId} started`;
    case "contributed": return `${who} paid ${amt} for round ${(h.round ?? 0) + 1}`;
    case "collateral_used": return `${who} missed round ${(h.round ?? 0) + 1} — their set-aside covered ${amt}`;
    case "circle_defaulted": return `Payouts paused in round ${(h.round ?? 0) + 1}: a miss couldn't be covered`;
    case "payout": return `${who} received the pot, ${amt}`;
    case "refund": return `${amt} returned to ${who}`;
    case "circle_closed": return `Circle #${h.circleId} settled`;
    default: return h.kind;
  }
}

