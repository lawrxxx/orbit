"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { Button, Choices, Line, Note } from "@/components/ui";
import { useWallet } from "@/lib/wallet";
import { useToast } from "@/components/Toast";
import { explainError, getCircleCount, readClient } from "@/lib/orbit";
import { toUnits } from "@/lib/config";
import { TERMS, formatLocal, formatUsdc } from "@/lib/fx";
import { durationLabel } from "@/lib/view";

const RHYTHMS = [
  { label: "Weekly", secs: 604800 },
  { label: "Every 2 weeks", secs: 1209600 },
  { label: "Every 4 weeks", secs: 2419200 },
  { label: "Daily", secs: 86400 },
  { label: "2 min (demo)", secs: 120 },
  { label: "5 min (demo)", secs: 300 },
];
const H = "font-serif text-[2.2rem] font-medium leading-[1.08] tracking-[-0.02em] text-forest";

export default function CreatePage() {
  const { session, invoke } = useWallet();
  const toast = useToast();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [term, setTerm] = useState(session?.tradition && session.tradition !== "savings circle" ? session.tradition : "ajo");
  const [amount, setAmount] = useState("10");
  const [members, setMembers] = useState(4);
  const [secs, setSecs] = useState(604800);
  const [busy, setBusy] = useState(false);
  const amt = Number(amount) || 0;
  const cur = session?.currency ?? "USD";
  const L = (n: number) => formatLocal(n, cur);

  async function submit() {
    if (!session) return;
    setBusy(true);
    try {
      const before = await getCircleCount();
      const { hash } = await invoke("create_circle", {
        creator: session.address, name: name.trim(), term, amount: toUnits(amt), max_members: members, round_secs: BigInt(secs),
      });
      // Find the confirmed circle on-chain (ids are sequential).
      const after = await getCircleCount();
      let id = after;
      for (let i = after; i > before; i--) {
        const c = (await readClient().get_circle({ circle_id: i })).result;
        if (c.creator === session.address) { id = i; break; }
      }
      toast({ kind: "ok", text: `Your ${term} is open. You're first in line — now invite your people.`, hash });
      router.push(`/c/${id}?created=1`);
    } catch (e) {
      toast({ kind: "err", text: explainError(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell back={step ? undefined : "/home"}>
      <div className="mt-4 flex items-center gap-2" aria-label={`Step ${step + 1} of 3`}>
        {[0, 1, 2].map((i) => <span key={i} className={`h-[3px] flex-1 rounded-full ${i <= step ? "bg-forest" : "bg-sand-deep"}`} />)}
      </div>

      <div key={step} className="rise mt-10">
        {step === 0 && (
          <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) setStep(1); }}>
            <h1 className={H}>Name your circle.</h1>
            <input id="cname" autoFocus className="field mt-8" placeholder="e.g. Okafor family" value={name} maxLength={48} onChange={(e) => setName(e.target.value)} />
            <p className="eyebrow mt-10 mb-3">What you call it</p>
            <Choices label="Savings term" value={term} onChange={setTerm} options={TERMS.map((t) => ({ value: t.term, label: t.term }))} />
            <Button wide className="mt-12" disabled={!name.trim()}>Continue</Button>
          </form>
        )}

        {step === 1 && (
          <div>
            <h1 className={H}>How much, how often?</h1>
            <label className="eyebrow mt-8 block" htmlFor="amt">Each person puts in (USDC)</label>
            <div className="flex items-baseline gap-3">
              <input id="amt" className="field num font-serif text-[2.4rem]" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} />
            </div>
            {cur !== "USD" && amt > 0 && <p className="num mt-2 text-sm text-muted">about {L(amt)} at a fixed reference rate</p>}

            <p className="eyebrow mt-10 mb-3">People in the circle</p>
            <div className="flex items-center gap-5">
              <input type="range" min={3} max={10} value={members} onChange={(e) => setMembers(Number(e.target.value))} className="flex-1 accent-[#183d32]" aria-label="Members" />
              <span className="num w-8 text-right font-serif text-2xl text-forest">{members}</span>
            </div>

            <p className="eyebrow mt-10 mb-3">Rhythm</p>
            <Choices label="Round length" value={secs} onChange={setSecs} options={RHYTHMS.map((r) => ({ value: r.secs, label: r.label }))} />
            <Button wide className="mt-12" disabled={amt <= 0} onClick={() => setStep(2)}>Review</Button>
          </div>
        )}

        {step === 2 && (
          <div>
            <h1 className={H}>Here's what you're agreeing to.</h1>
            <p className="mt-4 text-[17px] leading-relaxed">
              {members} people each put in <b className="num">{L(amt)}</b> {durationLabel(secs)}. Every round, one person receives <b className="num">{L(amt * members)}</b>, in the order people join. You're first.
            </p>
            <div className="mt-8">
              <Line k="Your contribution" v={`${L(amt)} ${durationLabel(secs)}`} />
              <Line k="Rounds" v={members} />
              <Line k="You receive" v={`${L(amt * members)}, round 1`} />
              <Line k="Set aside now" v={<span>{L(amt)} <span className="text-muted">({formatUsdc(amt)})</span></span>} strong />
            </div>
            <div className="mt-8">
              <Note tone="clay" title="About the amount set aside">
                Everyone, you included, sets aside one contribution when joining. If someone misses a deadline, theirs covers it and the miss goes on their record. Unused, it comes back at the end. It covers one missed round per person — not unlimited protection.
              </Note>
            </div>
            <Button wide className="mt-10" pending={busy && "Confirming on Stellar…"} onClick={submit}>Create & set aside {L(amt)}</Button>
          </div>
        )}
        {step > 0 && !busy && <button className="mt-6 text-sm text-muted" onClick={() => setStep(step - 1)}>← Back</button>}
      </div>
    </Shell>
  );
}
