"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Fingerprint, KeyRound } from "lucide-react";
import { Logo } from "@/components/Logo";
import { useWallet } from "@/lib/wallet";
import { CURRENCIES, type Currency } from "@/lib/fx";
import { useToast } from "@/components/Toast";
import { explainError } from "@/lib/orbit";

function Onboard() {
  const { createPasskey, connectPasskey, createTestKey, busy } = useWallet();
  const toast = useToast();
  const router = useRouter();
  const sp = useSearchParams();
  const next = sp.get("next") || "/home";
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState<Currency>("NGN");
  const [advanced, setAdvanced] = useState(false);
  const signin = sp.get("mode") === "signin";

  async function run(fn: () => Promise<void>) {
    try {
      await fn();
      router.replace(next);
    } catch (e) {
      toast({ kind: "err", text: explainError(e) });
    }
  }

  return (
    <div className="mx-auto max-w-md px-6 pb-16">
      <header className="py-5"><Link href="/"><Logo /></Link></header>
      <h1 className="font-display text-3xl font-bold">{signin ? "Welcome back" : "Let's set you up"}</h1>
      <p className="mt-2 text-muted">Takes about 10 seconds. Your passkey stays on your device — Orbit never sees it.</p>

      {!signin && (
        <div className="mt-8 space-y-5">
          <div>
            <label className="label" htmlFor="name">What should your circle call you?</label>
            <input id="name" className="input" placeholder="e.g. Adaeze" value={name} onChange={(e) => setName(e.target.value)} maxLength={32} />
          </div>
          <div>
            <span className="label">Show amounts in</span>
            <div className="grid grid-cols-4 gap-2">
              {(Object.keys(CURRENCIES) as Currency[]).map((c) => (
                <button key={c} type="button" onClick={() => setCurrency(c)} className={`rounded-2xl border px-2 py-3 text-sm font-semibold ${currency === c ? "border-ink bg-ink text-cream" : "border-line bg-white"}`}>
                  <span className="mr-1">{CURRENCIES[c].flag}</span>{c}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">Circles save in USDC (digital dollars). Local amounts use static reference rates.</p>
          </div>
          <button className="btn-primary w-full text-lg" disabled={!!busy || !name.trim()} onClick={() => run(() => createPasskey(name.trim(), currency))}>
            <Fingerprint className="size-5" /> {busy ?? "Create passkey"}
          </button>
          <p className="text-center text-xs text-muted">Network fees are covered for you — you won't need any crypto to get started.</p>
        </div>
      )}

      <div className="mt-6">
        <button className={signin ? "btn-primary w-full text-lg" : "btn-ghost w-full"} disabled={!!busy} onClick={() => run(() => connectPasskey(currency))}>
          <Fingerprint className="size-5" /> {signin && busy ? busy : "I already have a passkey"}
        </button>
      </div>

      <div className="mt-10 border-t border-line pt-6">
        <button className="text-sm font-semibold text-muted underline" onClick={() => setAdvanced((a) => !a)}>Advanced</button>
        {advanced && (
          <div className="card mt-4 space-y-3 p-5">
            <p className="text-sm text-muted">
              <strong className="text-ink">Test key (no passkey).</strong> Generates a throwaway testnet key stored in this browser. It pays its own testnet fees from Friendbot XLM — not sponsored. Handy for opening several member accounts in different browser profiles.
            </p>
            <input className="input" placeholder="Display name" value={name} onChange={(e) => setName(e.target.value)} />
            <button className="btn-ghost w-full" disabled={!!busy || !name.trim()} onClick={() => run(() => createTestKey(name.trim(), currency))}>
              <KeyRound className="size-5" /> {busy ?? "Create test key account"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Onboard />
    </Suspense>
  );
}
