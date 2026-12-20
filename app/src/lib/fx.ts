// Local currency display.
// No verified on-chain FX oracle with NGN/MXN/INR/PHP pairs was found on Stellar
// testnet, so these are STATIC, approximate reference rates (USD → X), captured
// manually on the date below. They are for display only — every on-chain amount
// is USDC. The UI always labels them as static.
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

export function formatLocal(usdc: number, cur: Currency): string {
  const c = CURRENCIES[cur];
  const v = usdc * c.rate;
  const digits = v >= 1000 ? 0 : 2;
  return new Intl.NumberFormat(c.locale, { style: "currency", currency: cur, maximumFractionDigits: digits, minimumFractionDigits: digits }).format(v);
}

export function formatUsdc(usdc: number): string {
  return `${usdc.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 })} USDC`;
}

/** Where a member saves from. Sets a sensible default display currency; it never changes the product. */
export const COUNTRIES: { code: string; name: string; currency: Currency }[] = [
  { code: "NG", name: "Nigeria", currency: "NGN" },
  { code: "MX", name: "Mexico", currency: "MXN" },
  { code: "IN", name: "India", currency: "INR" },
  { code: "PH", name: "Philippines", currency: "PHP" },
  { code: "GB", name: "United Kingdom", currency: "GBP" },
  { code: "US", name: "United States", currency: "USD" },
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
