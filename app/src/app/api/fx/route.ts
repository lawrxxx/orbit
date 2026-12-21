// Daily USD exchange rates for display. Display only: money always moves as USDC.
// Cached for an hour. If the feed fails, the app keeps its fixed fallback rates.
import { NextResponse } from "next/server";
import { CURRENCIES } from "@/lib/fx";

export const revalidate = 3600;

export async function GET() {
  try {
    const r = await fetch("https://open.er-api.com/v6/latest/USD", { next: { revalidate: 3600 } });
    const d = await r.json();
    if (!r.ok || d.result !== "success") throw new Error("feed failed");
    const rates = Object.fromEntries(Object.keys(CURRENCIES).map((k) => [k, Number(d.rates?.[k])]).filter(([, v]) => Number.isFinite(v)));
    const asOf = new Date(d.time_last_update_unix * 1000).toISOString().slice(0, 10);
    return NextResponse.json({ rates, asOf, source: "open.er-api.com" });
  } catch {
    return NextResponse.json({ error: "rates unavailable" }, { status: 502 });
  }
}
