"use client";
import { useWallet } from "@/lib/wallet";
import { formatLocal, formatUsdc, type Currency } from "@/lib/fx";

/** Shows local currency first, USDC underneath. Rates are static — labelled on Profile & footer. */
export function Money({ usdc, className = "", sub = true }: { usdc: number; className?: string; sub?: boolean }) {
  const { session } = useWallet();
  const cur: Currency = session?.currency ?? "USD";
  return (
    <span className={className}>
      <span>{formatLocal(usdc, cur)}</span>
      {sub && cur !== "USD" && <span className="ml-1.5 text-xs font-normal text-muted">≈ {formatUsdc(usdc)}</span>}
      {sub && cur === "USD" && <span className="ml-1.5 text-xs font-normal text-muted">USDC</span>}
    </span>
  );
}

export function useLocal() {
  const { session } = useWallet();
  const cur: Currency = session?.currency ?? "USD";
  return (usdc: number) => formatLocal(usdc, cur);
}
