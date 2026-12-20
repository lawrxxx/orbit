// Local currency display.
// No verified on-chain FX oracle with NGN/MXN/INR/PHP pairs was found on Stellar
// testnet, so these are STATIC, approximate reference rates (USD → X), captured
// manually on the date below. They are for display only — every on-chain amount
// is USDC. The UI always labels them as static.
export const FX_AS_OF = "2026-12-20";
export const FX_SOURCE = "static reference rates (not live)";

export type Currency = "USD" | "NGN" | "MXN" | "GBP" | "INR" | "PHP" | "EUR";

export const CURRENCIES: Record<Currency, { rate: number; symbol: string; label: string; locale: string; flag: string }> = {
  USD: { rate: 1, symbol: "$", label: "US dollar", locale: "en-US", flag: "🇺🇸" },
  NGN: { rate: 1550, symbol: "₦", label: "Nigerian naira", locale: "en-NG", flag: "🇳🇬" },
  MXN: { rate: 18.5, symbol: "MX$", label: "Mexican peso", locale: "en-US", flag: "🇲🇽" },
  GBP: { rate: 0.79, symbol: "£", label: "British pound", locale: "en-GB", flag: "🇬🇧" },
  INR: { rate: 85, symbol: "₹", label: "Indian rupee", locale: "en-IN", flag: "🇮🇳" },
  PHP: { rate: 58, symbol: "₱", label: "Philippine peso", locale: "en-PH", flag: "🇵🇭" },
  EUR: { rate: 0.92, symbol: "€", label: "Euro", locale: "de-DE", flag: "🇪🇺" },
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

export const TERMS = [
  { term: "ajo", region: "Nigeria" },
  { term: "esusu", region: "Nigeria" },
  { term: "tanda", region: "Mexico" },
  { term: "chit fund", region: "India" },
  { term: "hui", region: "China" },
  { term: "paluwagan", region: "Philippines" },
  { term: "susu", region: "Caribbean" },
  { term: "tontine", region: "West & Central Africa" },
  { term: "savings circle", region: "Everywhere" },
];
