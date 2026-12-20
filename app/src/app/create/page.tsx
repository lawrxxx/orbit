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
import { saveOrbitName } from "@/lib/orbitNames";

const RHYTHMS = [
  { label: "Weekly", secs: 604800 },
  { label: "Every 2 weeks", secs: 1209600 },
  { label: "Every 4 weeks", secs: 2419200 },
  { label: "Daily", secs: 86400 },
  { label: "2 min (demo)", secs: 120 },
  { label: "5 min (demo)", secs: 300 },
];
const H = "t-title";
const STEPS = ["Name", "Amount", "Deposit", "Review"];

export default function CreatePage() {
  const { session, invoke } = useWallet();
  const toast = useToast();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("10");
  const [members, setMembers] = useState(4);
  const [secs, setSecs] = useState(604800);
  const [cover, setCover] = useState<"full" | "half" | "one">("full");
  const [busy, setBusy] = useState(false);
  const amt = Number(amount) || 0;
  const cur = session?.currency ?? "USD";
  const L = (n: number) => formatLocal(n, cur);
  const full = members - 1;
  const half = Math.max(1, Math.ceil(full / 2));
  const rounds = cover === "full" ? full : cover === "half" ? half : 1;
  const deposit = amt * rounds;
  // Worst case for one member who pays every round. Below full protection, a
  // defaulter can run out of deposit in the last round, so the last member
  // loses everything they paid. Proven in contracts/orbit/src/audit.rs.
  const maxLoss = (r: number) => (r >= full ? 0 : amt * full);

  async function submit() {
    if (!session) return;
    setBusy(true);
    try {
      const before = await getCircleCount();
      const { hash } = await invoke("create_circle", {
        creator: session.address, name: "Orbit", term: "orbit", amount: toUnits(amt), max_members: members, deposit_rounds: rounds, round_secs: BigInt(secs),
      });
      // Find the confirmed orbit on-chain (ids are sequential).
      const after = await getCircleCount();
      let id = after;
      for (let i = after; i > before; i--) {
        const c = (await readClient().get_circle({ circle_id: i })).result;
        if (c.creator === session.address) { id = i; break; }
      }
      saveOrbitName(id, name);
      toast({ kind: "ok", text: `Your orbit is ready. Now invite people to join.`, hash });
      router.push(`/c/${id}?created=1`);
    } catch (e) {
      toast({ kind: "err", text: explainError(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell back={step ? undefined : "/home"} width="narrow">
      <ol className="mt-4 flex gap-5 text-[13px]" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
        {STEPS.map((t, i) => (
          <li key={t} aria-current={i === step ? "step" : undefined} className={i === step ? "font-semibold text-forest" : i < step ? "text-muted" : "text-olive"}>
            <span className="num">{i + 1}</span> {t}
          </li>
        ))}
      </ol>

      <div key={step} className="rise mt-8">
        {step === 0 && (
          <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) setStep(1); }}>
            <h1 className={H}>Name your orbit</h1>
            <p className="mt-3 text-muted">People see this name when you invite them. It stays on your device and in the invite link. It isn't saved on the blockchain.</p>
            <label className="mt-10 block" htmlFor="cname"><span className="t-label">Orbit name</span></label>
            <input id="cname" autoFocus className="field" placeholder="Family savings" value={name} maxLength={48} onChange={(e) => setName(e.target.value)} />
            <Button wide className="mt-10" disabled={!name.trim()}>Continue</Button>
          </form>
        )}

        {step === 1 && (
          <div>
            <h1 className={H}>How much, and how often?</h1>
            <label className="mt-10 block" htmlFor="amt"><span className="t-label">Each member pays</span></label>
            <div className="flex items-baseline border-b border-sand-deep focus-within:border-forest">
              <input id="amt" className="num w-full bg-transparent py-2 font-serif text-[2.5rem] leading-none text-charcoal outline-none" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} />
              <span className="text-olive">USDC</span>
            </div>
            <p className="num mt-2 h-5 text-sm text-muted">{cur !== "USD" && amt > 0 ? `About ${L(amt)} (estimate, not a live rate)` : ""}</p>

            <div className="mt-10 flex items-baseline justify-between">
              <label className="t-label" htmlFor="members">People, including you</label>
              <span className="num font-serif text-2xl text-forest">{members}</span>
            </div>
            <input id="members" type="range" min={3} max={10} value={members} onChange={(e) => setMembers(Number(e.target.value))} className="mt-3 w-full accent-[#183d32]" />
            <div className="num mt-1 flex justify-between text-xs text-olive"><span>3</span><span>10</span></div>

            <p className="t-label mt-10 mb-2">How often</p>
            <Options label="Round length" value={secs} onChange={setSecs} options={RHYTHMS.map((r) => ({ value: r.secs, label: r.label }))} />
            <Button wide className="mt-10" disabled={amt < 1} onClick={() => setStep(2)}>Continue</Button>
            {amt > 0 && amt < 1 && <p className="mt-3 text-sm text-clay-deep">Each payment must be at least 1 USDC.</p>}
          </div>
        )}

        {step === 2 && (
          <div>
            <h1 className={H}>How big is the deposit?</h1>
            <p className="mt-3 text-muted">Everyone locks the same deposit when they join. If someone misses a payment, their deposit pays it. A bigger deposit protects the group better but takes more to join.</p>
            <div className="mt-8">
              <Options label="Deposit size" value={cover} onChange={setCover} options={[
                { value: "full", label: `Full, ${full} payments` },
                ...(half !== full && half !== 1 ? [{ value: "half" as const, label: `Half, ${half} payments` }] : []),
                ...(full !== 1 ? [{ value: "one" as const, label: "1 payment" }] : []),
              ]} />
            </div>
            <div className="mt-8">
              <Line k="Each person locks" v={L(deposit)} strong />
              <Line k="Most a member who always pays can lose" v={maxLoss(rounds) === 0 ? "Nothing" : L(maxLoss(rounds))} />
            </div>
            <p className="mt-4 text-sm text-muted">
              {maxLoss(rounds) === 0
                ? "With full protection, if someone stops paying after their payout, their deposit covers every payment they still owe."
                : `If someone gets paid early and then stops paying, their deposit runs out and payouts pause. Someone still waiting for their payout could lose up to ${L(maxLoss(rounds))}, everything they paid in. Only full protection prevents this.`}
            </p>
            <Button wide className="mt-10" onClick={() => setStep(3)}>Review</Button>
          </div>
        )}

        {step === 3 && (
          <div>
            <h1 className={H}>Check the details</h1>
            <p className="mt-4 text-[17px] leading-relaxed">
              {members} people each pay <b className="num">{L(amt)}</b> {durationLabel(secs)}. Each round, one person gets the full <b className="num">{L(amt * members)}</b>. People are paid in the order they join, so you go first.
            </p>
            <div className="mt-8">
              <Line k="You pay" v={`${L(amt)} ${durationLabel(secs)}`} />
              <Line k="Rounds" v={members} />
              <Line k="You receive" v={`${L(amt * members)}, round 1`} />
              <Line k="Deposit, locked now" v={<span>{L(deposit)} <span className="text-muted">({formatUsdc(deposit)})</span></span>} strong />
            </div>
            <div className="mt-8">
              <Note tone="clay" title="About the deposit">
                {`Everyone, you included, locks ${L(deposit)} when they join. That covers ${rounds} missed ${rounds === 1 ? "payment" : "payments"}. If someone misses a payment, their deposit pays it and the miss goes on their record. Unused deposits are returned when the orbit closes.`}
              </Note>
            </div>
            <Button wide className="mt-10" pending={busy && "Waiting for the network…"} onClick={submit}>Create and lock {L(deposit)}</Button>
          </div>
        )}
        {step > 0 && !busy && <button className="mt-6 py-2 text-[15px] text-forest" onClick={() => setStep(step - 1)}>← Back</button>}
      </div>
    </Shell>
  );
}
