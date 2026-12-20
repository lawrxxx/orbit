"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { Button, Note, Options } from "@/components/ui";
import { useWallet } from "@/lib/wallet";
import { COUNTRIES, CURRENCIES, SETTLEMENT, type Currency } from "@/lib/fx";
import { useToast } from "@/components/Toast";
import { explainError } from "@/lib/orbit";

function Onboard() {
  const { createPasskey, connectPasskey, createTestKey, busy } = useWallet();
  const toast = useToast();
  const router = useRouter();
  const sp = useSearchParams();
  const next = sp.get("next") || "/home";
  const signin = sp.get("mode") === "signin";
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [country, setCountry] = useState("XX");
  const [currency, setCurrency] = useState<Currency>("USD");
  const [advanced, setAdvanced] = useState(false);

  async function run(fn: () => Promise<void>) {
    try {
      await fn();
      router.replace(next);
    } catch (e) {
      toast({ kind: "err", text: explainError(e) });
    }
  }

  return (
    <div className="mx-auto min-h-dvh max-w-[34rem] px-6 pb-16 md:pt-8">
      <header className="flex items-center justify-between py-6">
        <Link href="/"><Logo /></Link>
        {!signin && <span className="num text-[13px] text-olive">Step {Math.min(step + 1, 3)} of 3</span>}
      </header>

      {signin ? (
        <div className="rise pt-10">
          <h1 className="t-title">Welcome back.</h1>
          <p className="mt-3 text-muted">Use the passkey you created on this device.</p>
          <Button wide className="mt-10" pending={busy} onClick={() => run(() => connectPasskey(currency))}>Continue with passkey</Button>
          <p className="mt-6 text-center text-sm text-muted">New here? <Link className="text-forest underline underline-offset-4" href="/onboard">Set up Orbit</Link></p>
        </div>
      ) : (
        <div key={step} className="rise pt-10">
          {step === 0 && (
            <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) setStep(1); }}>
              <h1 className="t-title">What should your orbit call you?</h1>
              <label htmlFor="name" className="mt-10 block"><span className="t-label">First name</span></label>
              <input id="name" autoFocus className="field" placeholder="e.g. Sam" value={name} onChange={(e) => setName(e.target.value)} maxLength={32} />
              <p className="mt-3 text-sm text-muted">Only shown on your device. It is never written to the ledger.</p>
              <Button wide className="mt-10" disabled={!name.trim()}>Continue</Button>
            </form>
          )}
          {step === 1 && (
            <div>
              <h1 className="t-title">Where are you saving from?</h1>
              <p className="mt-3 text-muted">Orbit works the same everywhere. This only sets which currency we show first.</p>
              <div className="mt-8">
                <Options label="Country" value={country} onChange={(c: string) => { setCountry(c); setCurrency(COUNTRIES.find((x) => x.code === c)!.currency); }}
                  options={COUNTRIES.map((c) => ({ value: c.code, label: c.name }))} />
              </div>
              <Button wide className="mt-10" onClick={() => setStep(2)}>Continue</Button>
            </div>
          )}
          {step === 2 && (
            <div>
              <h1 className="t-title">Show amounts in</h1>
              <p className="mt-3 text-muted">You can change this any time.</p>
              <div className="mt-8">
                <Options label="Display currency" value={currency} onChange={setCurrency}
                  options={(Object.keys(CURRENCIES) as Currency[]).map((c) => ({ value: c, label: <span className="num">{c}</span>, hint: CURRENCIES[c].label }))} />
              </div>
              <div className="mt-8"><Note title={`Settles in ${SETTLEMENT.asset}`}>Every orbit holds and pays out digital dollars ({SETTLEMENT.asset}) on {SETTLEMENT.network}. Your display currency is an estimate at fixed reference rates, not a live price.</Note></div>
              <Button wide className="mt-10" pending={busy} disabled={!name.trim()} onClick={() => run(() => createPasskey(name.trim(), currency, country))}>Create passkey</Button>
              <p className="mt-4 text-center text-sm text-muted">Your phone will ask for your face or fingerprint. Network fees are covered for you.</p>
            </div>
          )}
          {step > 0 && <button className="mt-6 py-2 text-[15px] text-forest" onClick={() => setStep(step - 1)}>← Back</button>}
          <p className="mt-10 text-sm text-muted">Already have a passkey? <button className="text-forest underline underline-offset-4" disabled={!!busy} onClick={() => run(() => connectPasskey(currency))}>Sign in</button></p>

          <div className="mt-14 border-t border-sand-deep pt-5">
            <button className="text-sm text-muted underline underline-offset-4" onClick={() => setAdvanced((a) => !a)}>Advanced</button>
            {advanced && (
              <div className="mt-4 space-y-4">
                <Note title="Test key, no passkey">A throwaway testnet key kept in this browser. It pays its own test-network fees. Useful for trying Orbit as several people in different browser profiles.</Note>
                <input className="field" placeholder="Display name" value={name} onChange={(e) => setName(e.target.value)} />
                <Button tone="secondary" wide pending={busy} disabled={!name.trim()} onClick={() => run(() => createTestKey(name.trim(), currency, country))}>Create test key account</Button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Page() {
  return <Suspense><Onboard /></Suspense>;
}
