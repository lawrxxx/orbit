"use client";
import { useEffect } from "react";
import { WalletProvider } from "@/lib/wallet";
import { applyRates } from "@/lib/fx";
import { ToastProvider } from "./Toast";

export function Providers({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // Live display rates. On failure the fixed fallback rates stay in use.
    fetch("/api/fx").then((r) => (r.ok ? r.json() : null)).then((d) => d?.rates && applyRates(d.rates, d.asOf)).catch(() => {});
  }, []);
  return (
    <WalletProvider>
      <ToastProvider>{children}</ToastProvider>
    </WalletProvider>
  );
}
