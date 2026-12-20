"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { useWallet } from "@/lib/wallet";
import { useToast } from "@/components/Toast";
import { explainError, getCircleCount, readClient } from "@/lib/orbit";
import { toUnits } from "@/lib/config";
import { TERMS, CURRENCIES, formatLocal } from "@/lib/fx";
import { durationLabel } from "@/lib/view";

const DURATIONS = [
  { label: "2 min (demo)", secs: 120 },
  { label: "5 min (demo)", secs: 300 },
  { label: "1 hour", secs: 3600 },
  { label: "1 day", secs: 86400 },
  { label: "1 week", secs: 604800 },
  { label: "2 weeks", secs: 1209600 },
  { label: "4 weeks", secs: 2419200 },
];

export default function CreatePage() {
  const { session, invoke } = useWallet();
  const toast = useToast();
  const router = useRouter();
  const [name, setName] = useState("");
  const [term, setTerm] = useState("ajo");
  const [amount, setAmount] = useState("10");
  const [members, setMembers] = useState(4);
  const [secs, setSecs] = useState(120);
  const [busy, setBusy] = useState(false);
  const amt = Number(amount) || 0;
  const cur = session?.currency ?? "USD";

  async function submit() {
    if (!session) return;
    setBusy(true);
    try {
      const before = await getCircleCount();
      const { hash } = await invoke("create_circle", {
        creator: session.address,
        name: name.trim(),
        term,
        amount: toUnits(amt),
        max_members: members,
        round_secs: BigInt(secs),
      });
      // Find the confirmed circle on-chain (ids are sequential).
      const after = await getCircleCount();
      let id = after;
      for (let i = after; i > before; i--) {
        const c = (await readClient().get_circle({ circle_id: i })).result;
        if (c.creator === session.address) {
          id = i;
          break;
        }
      }
      toast({ kind: "ok", text: "Circle created. You're member #1 — share the invite.", hash });
      router.push(`/c/${id}?created=1`);
    } catch (e) {
      toast({ kind: "err", text: explainError(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title="New circle" back="/home">
      <h1 className="font-display text-3xl font-bold">Start a circle</h1>
      <p className="mt-1 text-muted">Set the rules once. The contract enforces them for everyone.</p>
      <div className="mt-6 space-y-5">
        <div>
          <label className="label" htmlFor="cname">Circle name</label>
          <input id="cname" className="input" placeholder="e.g. Okafor family ajo" value={name} maxLength={48} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <span className="label">What do you call it?</span>
          <div className="flex flex-wrap gap-2">
            {TERMS.map((t) => (
              <button key={t.term} type="button" onClick={() => setTerm(t.term)} className={`rounded-full border px-3 py-2 text-sm ${term === t.term ? "border-ink bg-ink text-cream" : "border-line bg-white"}`} title={t.region}>
                {t.term}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="label" htmlFor="amt">Each person puts in (USDC)</label>
          <input id="amt" className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} />
          {cur !== "USD" && amt > 0 && <p className="mt-1 text-sm text-muted">≈ {formatLocal(amt, cur)} at a static {CURRENCIES[cur].symbol} rate</p>}
        </div>
        <div>
          <span className="label">Members: {members}</span>
          <input type="range" min={3} max={10} value={members} onChange={(e) => setMembers(Number(e.target.value))} className="w-full accent-[#ff7a45]" />
        </div>
        <div>
          <span className="label">Round length</span>
          <div className="grid grid-cols-3 gap-2">
            {DURATIONS.map((d) => (
              <button key={d.secs} type="button" onClick={() => setSecs(d.secs)} className={`rounded-2xl border px-2 py-3 text-sm ${secs === d.secs ? "border-ink bg-ink text-cream" : "border-line bg-white"}`}>{d.label}</button>
            ))}
          </div>
        </div>

        <div className="card space-y-2 bg-sand p-5 text-sm">
          <p className="font-semibold">Summary</p>
          <p>{members} people each put in <b>{formatLocal(amt, cur)}</b> {durationLabel(secs)}.</p>
          <p>Each round one person takes home <b>{formatLocal(amt * members, cur)}</b>, in the order people join. You're first.</p>
          <p>Everyone (you too) locks <b>{formatLocal(amt, cur)}</b> as collateral when joining. It comes back at the end if unused.</p>
          <p className="text-muted">Collateral covers one missed round per person — not unlimited protection.</p>
        </div>
        <button className="btn-sun w-full text-lg" disabled={busy || !name.trim() || amt <= 0} onClick={submit}>
          {busy ? "Confirming on Stellar…" : `Create & lock ${formatLocal(amt, cur)}`}
        </button>
      </div>
    </Shell>
  );
}
