"use client";
import { useWallet } from "@/lib/wallet";
import { formatLocal, formatUsdc, type Currency } from "@/lib/fx";

/** Local currency first; USDC as the quiet truth underneath. */
export function Money({ usdc, className = "", sub = true }: { usdc: number; className?: string; sub?: boolean }) {
  const { session } = useWallet();
  const cur: Currency = session?.currency ?? "USD";
  return (
    <span className={`num ${className}`}>
      {formatLocal(usdc, cur)}
      {sub && cur !== "USD" && <span className="ml-1.5 text-[0.75em] font-normal text-muted">{formatUsdc(usdc)}</span>}
    </span>
  );
}

export function useLocal() {
  const { session } = useWallet();
  const cur: Currency = session?.currency ?? "USD";
  return (usdc: number) => formatLocal(usdc, cur);
}
