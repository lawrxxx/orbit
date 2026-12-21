// Local currency display. Display only: every on-chain amount is USDC.
// No testnet FX oracle has NGN/MXN/INR/PHP pairs, so the app reads daily rates
// from open.er-api.com through /api/fx. Until that loads, or if it fails, it uses
// the fixed fallback rates below (USD -> X, captured on FX_AS_OF). The UI says
// which one it is showing.
export const FX_AS_OF = "2026-12-20";
export const FX_SOURCE = "static reference rates (not live)";

export type Currency = "USD" | "NGN" | "MXN" | "GBP" | "INR" | "PHP" | "EUR";

export const CURRENCIES: Record<Currency, { rate: number; symbol: string; label: string; locale: string }> = {
  USD: { rate: 1, symbol: "$", label: "US dollar", locale: "en-US" },
  NGN: { rate: 1550, symbol: "₦", label: "Nigerian naira", locale: "en-NG" },
  MXN: { rate: 18.5, symbol: "MX$", label: "Mexican peso", locale: "en-US" },
  GBP: { rate: 0.79, symbol: "£", label: "British pound", locale: "en-GB" },
  INR: { rate: 85, symbol: "₹", label: "Indian rupee", locale: "en-IN" },
  PHP: { rate: 58, symbol: "₱", label: "Philippine peso", locale: "en-PH" },
  EUR: { rate: 0.92, symbol: "€", label: "Euro", locale: "de-DE" },
};

/** Which rates are in use. Changes once, when /api/fx answers. */
export const fx = { live: false, asOf: FX_AS_OF };
const listeners = new Set<() => void>();
let version = 0;

/** Apply rates from /api/fx. Ignores any rate far from the fallback, so a bad feed can't show nonsense. */
export function applyRates(rates: Partial<Record<Currency, number>>, asOf: string) {
  let changed = false;
  for (const k of Object.keys(CURRENCIES) as Currency[]) {
    const r = rates[k], base = FALLBACK[k];
    if (k === "USD" || typeof r !== "number" || !isFinite(r) || r < base * 0.5 || r > base * 2) continue;
    CURRENCIES[k].rate = r;
    changed = true;
  }
  if (!changed) return;
  fx.live = true;
  fx.asOf = asOf;
  version++;
  listeners.forEach((l) => l());
}
export const fxStore = {
  subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
  get: () => version,
};

export function formatLocal(usdc: number, cur: Currency): string {
  const c = CURRENCIES[cur];
  const v = usdc * c.rate;
  const digits = v >= 1000 ? 0 : 2;
  return new Intl.NumberFormat(c.locale, { style: "currency", currency: cur, maximumFractionDigits: digits, minimumFractionDigits: digits }).format(v);
}

const FALLBACK = Object.fromEntries(Object.entries(CURRENCIES).map(([k, v]) => [k, v.rate])) as Record<Currency, number>;

export function formatUsdc(usdc: number): string {
  return `${usdc.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 })} USDC`;
}

/** Where a member saves from. Sets a sensible default display currency; it never changes the product. */
export const COUNTRIES: { code: string; name: string; currency: Currency }[] = [
  { code: "US", name: "United States", currency: "USD" },
  { code: "NG", name: "Nigeria", currency: "NGN" },
  { code: "MX", name: "Mexico", currency: "MXN" },
  { code: "IN", name: "India", currency: "INR" },
  { code: "PH", name: "Philippines", currency: "PHP" },
  { code: "GB", name: "United Kingdom", currency: "GBP" },
  { code: "EU", name: "Eurozone", currency: "EUR" },
  { code: "XX", name: "Somewhere else", currency: "USD" },
];
export const countryName = (code?: string) => COUNTRIES.find((c) => c.code === code)?.name;

/** The settlement asset, shown apart from the display currency. */
export const SETTLEMENT = { asset: "USDC", network: "Stellar testnet" };

/** Names the same practice goes by. Background for the story on the landing page only, never product vocabulary. */
export const TRADITIONS = [
  { term: "ajo", region: "Nigeria" },
  { term: "esusu", region: "Nigeria" },
  { term: "tanda", region: "Mexico" },
  { term: "chit fund", region: "India" },
  { term: "hui", region: "China" },
  { term: "paluwagan", region: "Philippines" },
  { term: "susu", region: "Caribbean" },
  { term: "tontine", region: "West & Central Africa" },
];
