"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { Button, Line, LinkButton, Note, Options } from "@/components/ui";
import { useWallet } from "@/lib/wallet";
import { useToast } from "@/components/Toast";
import { explainError, getCircleCount, readClient, usdcBalance } from "@/lib/orbit";
import { toUnits } from "@/lib/config";
import { formatLocal, formatUsdc } from "@/lib/fx";
import { useFx } from "@/components/Money";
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
const STEPS = ["Name", "Amount", "Review"];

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
  const [balance, setBalance] = useState<number | null>(null);
  // Read the wallet's USDC on the review step so a short balance is caught before signing.
  useEffect(() => {
    if (step === 2 && session) usdcBalance(session.address).then(setBalance).catch(() => setBalance(null));
  }, [step, session]);
  const amt = Number(amount) || 0;
  const cur = session?.currency ?? "USD";
  useFx();
  const L = (n: number) => formatLocal(n, cur);
  // Deposits are priced by payout position: the creator is first in line and
  // locks one payment per later round. The last person locks nothing.
  const deposit = amt * (members - 1);

  async function submit() {
    if (!session) return;
    setBusy(true);
    try {
      const before = await getCircleCount();
      const { hash } = await invoke("create_circle", {
        creator: session.address, name: "Orbit", term: "orbit", amount: toUnits(amt), max_members: members, round_secs: BigInt(secs),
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
              <span className="text-muted">USDC</span>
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
            <h1 className={H}>Check the details</h1>
            <p className="mt-4 text-[17px] leading-relaxed">
              {members} people each pay <b className="num">{L(amt)}</b> {durationLabel(secs)}. Each round, one person gets the full <b className="num">{L(amt * members)}</b>. People are paid in the order they join, so you go first.
            </p>
            <div className="mt-8">
              <Line k="You pay" v={`${L(amt)} ${durationLabel(secs)}`} />
              <Line k="Rounds" v={members} />
              <Line k="You receive" v={`${L(amt * members)}, round 1`} />
              <Line k="Deposit, locked now" v={<span>{L(deposit)}{cur !== "USD" && <> <span className="text-muted">({formatUsdc(deposit)})</span></>}</span>} strong />
            </div>
            <div className="mt-8">
              <Note tone="clay" title="About the deposit">
                {`Deposits depend on your place in line. You're paid first, so you lock one payment for each round after yours: ${L(deposit)}. The next person locks ${L(amt * (members - 2))}, and the last person locks nothing. If someone stops paying after their payout, their deposit covers it. If someone misses before their payout, it comes out of their payout later. A member who always pays can't lose money. If fewer people join, deposits shrink when you start and the difference is returned.`}
              </Note>
            </div>
            {balance != null && balance < deposit ? (
              <div className="mt-10">
                <Note tone="clay" title="Not enough USDC">You have {L(balance)}{cur !== "USD" && ` (${formatUsdc(balance)})`}. The deposit needs {L(deposit)}. Nothing has been sent.</Note>
                <LinkButton wide className="mt-6" href="/home">Add test USDC on the home screen</LinkButton>
              </div>
            ) : (
              <Button wide className="mt-10" pending={busy && "Waiting for the network…"} onClick={submit}>Create and lock {L(deposit)}</Button>
            )}
          </div>
        )}
        {step > 0 && !busy && <button className="mt-6 py-2 text-[15px] text-forest" onClick={() => setStep(step - 1)}>← Back</button>}
      </div>
    </Shell>
  );
}
