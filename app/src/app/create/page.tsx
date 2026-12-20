"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { Button, Line, Note, Options } from "@/components/ui";
import { useWallet } from "@/lib/wallet";
import { useToast } from "@/components/Toast";
import { explainError, getCircleCount, readClient } from "@/lib/orbit";
import { toUnits } from "@/lib/config";
import { formatLocal, formatUsdc } from "@/lib/fx";
import { durationLabel } from "@/lib/view";

const RHYTHMS = [
  { label: "Weekly", secs: 604800 },
  { label: "Every 2 weeks", secs: 1209600 },
  { label: "Every 4 weeks", secs: 2419200 },
  { label: "Daily", secs: 86400 },
  { label: "2 min (demo)", secs: 120 },
  { label: "5 min (demo)", secs: 300 },
];
const H = "t-title";
const STEPS = ["Name", "Amount & rhythm", "Review"];

export default function CreatePage() {
  const { session, invoke } = useWallet();
  const toast = useToast();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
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
        creator: session.address, name: name.trim(), term: "orbit", amount: toUnits(amt), max_members: members, round_secs: BigInt(secs),
      });
      // Find the confirmed orbit on-chain (ids are sequential).
      const after = await getCircleCount();
      let id = after;
      for (let i = after; i > before; i--) {
        const c = (await readClient().get_circle({ circle_id: i })).result;
        if (c.creator === session.address) { id = i; break; }
      }
      toast({ kind: "ok", text: `Your orbit is open. You're first in line — now invite your people.`, hash });
      router.push(`/c/${id}?created=1`);
    } catch (e) {
      toast({ kind: "err", text: explainError(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell back={step ? undefined : "/home"} width="narrow">
      <ol className="mt-4 flex gap-5 text-[13px]" aria-label={`Step ${step + 1} of 3`}>
        {STEPS.map((t, i) => (
          <li key={t} aria-current={i === step ? "step" : undefined} className={i === step ? "font-semibold text-forest" : i < step ? "text-muted" : "text-olive"}>
            <span className="num">{i + 1}</span> {t}
          </li>
        ))}
      </ol>

      <div key={step} className="rise mt-8">
        {step === 0 && (
          <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) setStep(1); }}>
            <h1 className={H}>Name your orbit.</h1>
            <p className="mt-3 text-muted">Members see this name when you invite them.</p>
            <label className="mt-10 block" htmlFor="cname"><span className="t-label">Orbit name</span></label>
            <input id="cname" autoFocus className="field" placeholder="e.g. Family savings" value={name} maxLength={48} onChange={(e) => setName(e.target.value)} />
            <Button wide className="mt-10" disabled={!name.trim()}>Continue</Button>
          </form>
        )}

        {step === 1 && (
          <div>
            <h1 className={H}>How much, how often?</h1>
            <label className="mt-10 block" htmlFor="amt"><span className="t-label">Each member puts in</span></label>
            <div className="flex items-baseline border-b border-sand-deep focus-within:border-forest">
              <input id="amt" className="num w-full bg-transparent py-2 font-serif text-[2.5rem] leading-none text-charcoal outline-none" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} />
              <span className="text-olive">USDC</span>
            </div>
            <p className="num mt-2 h-5 text-sm text-muted">{cur !== "USD" && amt > 0 ? `About ${L(amt)} at a fixed reference rate` : ""}</p>

            <div className="mt-10 flex items-baseline justify-between">
              <label className="t-label" htmlFor="members">Members, including you</label>
              <span className="num font-serif text-2xl text-forest">{members}</span>
            </div>
            <input id="members" type="range" min={3} max={10} value={members} onChange={(e) => setMembers(Number(e.target.value))} className="mt-3 w-full accent-[#183d32]" />
            <div className="num mt-1 flex justify-between text-xs text-olive"><span>3</span><span>10</span></div>

            <p className="t-label mt-10 mb-2">How often</p>
            <Options label="Round length" value={secs} onChange={setSecs} options={RHYTHMS.map((r) => ({ value: r.secs, label: r.label }))} />
            <Button wide className="mt-10" disabled={amt <= 0} onClick={() => setStep(2)}>Review</Button>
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
        {step > 0 && !busy && <button className="mt-6 py-2 text-[15px] text-forest" onClick={() => setStep(step - 1)}>← Back</button>}
      </div>
    </Shell>
  );
}
