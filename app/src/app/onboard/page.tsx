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
    <main className="mx-auto min-h-dvh max-w-[34rem] px-6 pb-16 md:pt-8">
      <header className="flex items-center justify-between py-6">
        <Link href="/" className="tap" aria-label="Orbit home"><Logo /></Link>
        {!signin && <span className="num text-[13px] text-muted">Step {Math.min(step + 1, 3)} of 3</span>}
      </header>

      {signin ? (
        <div className="rise pt-10">
          <h1 className="t-title">Welcome back.</h1>
          <p className="mt-3 text-muted">Use the passkey you made when you signed up.</p>
          <Button wide className="mt-10" pending={busy} onClick={() => run(() => connectPasskey(currency))}>Continue with passkey</Button>
          <p className="mt-6 text-center text-sm text-muted">New here? <Link className="text-forest underline underline-offset-4" href="/onboard">Create an account</Link></p>
          <p className="mt-3 text-center text-sm text-muted">Lost your device? <Link className="text-forest underline underline-offset-4" href="/recover">Use your backup passkey</Link></p>
        </div>
      ) : (
        <div key={step} className="rise pt-10">
          {step === 0 && (
            <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) setStep(1); }}>
              <h1 className="t-title">What's your name?</h1>
              <label htmlFor="name" className="mt-10 block"><span className="t-label">First name</span></label>
              <input id="name" autoFocus className="field" placeholder="Sam" value={name} onChange={(e) => setName(e.target.value)} maxLength={32} />
              <p className="mt-3 text-sm text-muted">This stays on your device. It isn't stored on the blockchain.</p>
              <Button wide className="mt-10" disabled={!name.trim()}>Continue</Button>
            </form>
          )}
          {step === 1 && (
            <div>
              <h1 className="t-title">Where are you saving from?</h1>
              <p className="mt-3 text-muted">We use this to pick which currency to show you. Orbit works the same in every country.</p>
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
              <p className="mt-3 text-muted">You can change this later.</p>
              <div className="mt-8">
                <Options label="Display currency" value={currency} onChange={setCurrency}
                  options={(Object.keys(CURRENCIES) as Currency[]).map((c) => ({ value: c, label: <span className="num">{c}</span>, hint: CURRENCIES[c].label }))} />
              </div>
              <div className="mt-8"><Note title={`Payments are in ${SETTLEMENT.asset}`}>All money in Orbit is held and paid in {SETTLEMENT.asset}, a digital dollar, on {SETTLEMENT.network}. Amounts in other currencies are estimates using fixed rates, not live prices.</Note></div>
              <Button wide className="mt-10" pending={busy} disabled={!name.trim()} onClick={() => run(() => createPasskey(name.trim(), currency, country))}>Create passkey</Button>
              <p className="mt-4 text-center text-sm text-muted">Your device will ask for your face, fingerprint or PIN. We pay the network fees.</p>
            </div>
          )}
          {step > 0 && <button className="mt-6 py-2 text-[15px] text-forest" onClick={() => setStep(step - 1)}>← Back</button>}
          <p className="mt-10 text-sm text-muted">Already have a passkey? <button className="tap text-forest underline underline-offset-4" disabled={!!busy} onClick={() => run(() => connectPasskey(currency))}>Sign in</button></p>

          <div className="mt-14 border-t border-sand-deep pt-5">
            <button className="tap text-sm text-muted underline underline-offset-4" onClick={() => setAdvanced((a) => !a)}>Advanced</button>
            {advanced && (
              <div className="mt-4 space-y-4">
                <Note title="Use a test key instead of a passkey">Creates a throwaway key saved in this browser. It pays its own test network fees. Handy for trying Orbit as several people in different browser profiles.</Note>
                <input className="field" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} />
                <Button tone="secondary" wide pending={busy} disabled={!name.trim()} onClick={() => run(() => createTestKey(name.trim(), currency, country))}>Create test account</Button>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

export default function Page() {
  return <Suspense><Onboard /></Suspense>;
}
