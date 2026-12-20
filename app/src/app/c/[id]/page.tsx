"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { Check, Clock, ShieldAlert, ShieldCheck, Share2, Copy, Pencil, Trophy, ExternalLink } from "lucide-react";
import { Shell } from "@/components/Shell";
import { Money, useLocal } from "@/components/Money";
import { Avatar } from "@/components/Avatar";
import { useWallet } from "@/lib/wallet";
import { useToast } from "@/components/Toast";
import { useNames } from "@/lib/names";
import {
  explainError, getCircle, getHistory, getMember, getReputation, getRound, STATUS_LABEL, Status,
  type HistoryItem, type Member, type Reputation,
} from "@/lib/orbit";
import { durationLabel, relDay, toView, type CircleView } from "@/lib/view";
import { config, fromUnits } from "@/lib/config";
import { describe } from "@/lib/describe";

type MemberInfo = { m: Member | null; rep: Reputation | null };

function CirclePage() {
  const { id: idParam } = useParams<{ id: string }>();
  const id = Number(idParam);
  const sp = useSearchParams();
  const { session, invoke } = useWallet();
  const toast = useToast();
  const local = useLocal();
  const { name: rawName, setName } = useNames(session);
  const name = (a: string) => rawName(a);
  const nameIn = (a: string) => (rawName(a) === "You" ? "you" : rawName(a));
  const [v, setV] = useState<CircleView | null | undefined>(undefined);
  const [info, setInfo] = useState<Record<string, MemberInfo>>({});
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [agree, setAgree] = useState(false);
  const [now, setNow] = useState(Date.now());

  const reqId = useRef(0);
  const load = useCallback(async () => {
    if (!session) return; // wait until the wallet session is restored
    const my = ++reqId.current;
    const c = await getCircle(id);
    if (my !== reqId.current) return;
    if (!c) return setV(null);
    const r = c.status === Status.Active || c.status === Status.Defaulted ? await getRound(id, c.current_round) : null;
    if (my !== reqId.current) return; // a newer load superseded this one
    const view = toView(c, r, session.address);
    setV(view);
    const entries = await Promise.all(
      view.members.map(async (a) => [a, { m: await getMember(id, a), rep: await getReputation(a).catch(() => null) }] as const),
    );
    if (my !== reqId.current) return;
    setInfo(Object.fromEntries(entries));
    getHistory({ circleId: id }).then(setHistory).catch(() => {});
  }, [id, session]);

  useEffect(() => {
    load();
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, [load]);

  async function act(label: string, method: string, args: Record<string, unknown>, success: string) {
    setBusy(label);
    try {
      const { hash } = await invoke(method, args);
      await load(); // re-read confirmed contract state
      toast({ kind: "ok", text: success, hash });
    } catch (e) {
      toast({ kind: "err", text: explainError(e) });
      load();
    } finally {
      setBusy(null);
    }
  }

  if (v === undefined) return <Shell back="/home"><div className="card h-64 animate-pulse" /></Shell>;
  if (v === null) return <Shell back="/home"><p className="card p-6">Circle #{id} doesn't exist on this contract.</p></Shell>;

  const me = session!.address;
  const invite = typeof window !== "undefined" ? `${window.location.origin}/c/${id}` : "";
  const isCreator = v.creator === me;
  const deadlinePassed = !!v.deadline && now > v.deadline.getTime();
  const unpaid = v.members.filter((a) => !v.paid.includes(a));

  return (
    <Shell back="/home">
      {sp.get("created") && <InviteCard invite={invite} id={id} />}

      <section className="card p-6">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-sun">{v.term} · ORBIT-{id}</p>
            <h1 className="mt-1 font-display text-2xl font-bold">{v.name}</h1>
          </div>
          <span className={`pill ${v.status === Status.Defaulted ? "bg-rose-soft text-rose" : v.status === Status.Active ? "bg-leaf-soft text-leaf" : "bg-sand text-muted"}`}>{STATUS_LABEL[v.status]}</span>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-4">
          <div>
            <p className="text-xs text-muted">Pot each round</p>
            <p className="text-xl font-bold">{local(v.amount * (v.status === Status.Forming ? v.maxMembers : v.totalRounds))}</p>
          </div>
          <div>
            <p className="text-xs text-muted">Each person puts in</p>
            <p className="text-xl font-bold">{local(v.amount)}</p>
            <p className="text-xs text-muted">{durationLabel(v.roundSecs)}</p>
          </div>
        </div>
        {v.status === Status.Active && v.deadline && (
          <div className="mt-5 rounded-2xl bg-sand p-4">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold">Round {v.round + 1} of {v.totalRounds}</span>
              <span className={deadlinePassed ? "font-semibold text-rose" : "text-muted"}>
                <Clock className="mr-1 inline size-4" />
                {deadlinePassed ? `Deadline passed ${relDay(v.deadline, now)}` : `Due ${relDay(v.deadline, now)}`}
              </span>
            </div>
            <p className="mt-2 text-sm">
              {v.paid.length} of {v.totalRounds} members have contributed · {local(v.collected)} collected, {local(Math.max(v.remaining, 0))} to go.
            </p>
            <p className="mt-1 text-sm">This round's pot goes to <b>{nameIn(v.recipient!)}</b>.</p>
          </div>
        )}
      </section>

      {/* ---------------- action area ---------------- */}
      <section className="mt-4 space-y-3">
        {v.status === Status.Forming && !v.isMember && (
          <div className="card p-6">
            <h2 className="font-semibold">Before you join</h2>
            <ul className="mt-3 space-y-2 text-sm">
              <li>• You'll put in <b>{local(v.amount)}</b> {durationLabel(v.roundSecs)} for {v.maxMembers} rounds (or however many members join, min 3).</li>
              <li>• You'll receive the full pot once — you'd be <b>#{v.members.length + 1}</b> in line.</li>
              <li>• Joining locks <b>{local(v.amount)}</b> as collateral now. If you miss a deadline, it pays your share and a strike is recorded on your public Orbit record.</li>
              <li>• Unused collateral is returned when the circle finishes. Used collateral is not refunded.</li>
              <li className="text-muted">• Collateral covers one missed round per person. If someone misses twice, payouts pause and the circle can be dissolved with refunds of what's left.</li>
            </ul>
            <label className="mt-4 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="size-4 accent-[#1c1a2b]" /> I understand the rules
            </label>
            <button className="btn-sun mt-4 w-full" disabled={!agree || !!busy || v.members.length >= v.maxMembers}
              onClick={() => act("join", "join", { circle_id: id, member: me }, `You're in! ${local(v.amount)} locked as collateral.`)}>
              {busy === "join" ? "Confirming on Stellar…" : v.members.length >= v.maxMembers ? "Circle is full" : `Join & lock ${local(v.amount)}`}
            </button>
          </div>
        )}

        {v.status === Status.Forming && v.isMember && (
          <div className="card p-6">
            <p className="font-semibold">{v.members.length} of {v.maxMembers} have joined.</p>
            <p className="mt-1 text-sm text-muted">{isCreator ? "Start once at least 3 people are in. The payout order is the join order." : "Waiting for the creator to start the circle."}</p>
            {!sp.get("created") && <InviteCard invite={invite} id={id} compact />}
            {isCreator && (
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button className="btn-ghost" disabled={!!busy} onClick={() => act("cancel", "close_circle", { circle_id: id, caller: me }, "Circle cancelled. Collateral returned to everyone.")}>{busy === "cancel" ? "…" : "Cancel"}</button>
                <button className="btn-primary" disabled={!!busy || v.members.length < 3} onClick={() => act("start", "start", { circle_id: id, caller: me }, "Circle started! Round 1 is open.")}>{busy === "start" ? "Starting…" : "Start circle"}</button>
              </div>
            )}
          </div>
        )}

        {v.status === Status.Active && v.isMember && !v.iPaid && !deadlinePassed && (
          <div className="card border-sun p-6">
            <p className="font-semibold">Your contribution for round {v.round + 1}</p>
            <p className="mt-1 text-sm text-muted">Due {relDay(v.deadline!, now)}. Goes into the pot for {nameIn(v.recipient!)}.</p>
            <button className="btn-sun mt-4 w-full text-lg" disabled={!!busy}
              onClick={() => act("pay", "contribute", { circle_id: id, member: me, round: v.round }, `Paid! ${local(v.amount)} is in the pot.`)}>
              {busy === "pay" ? "Confirming on Stellar…" : `Pay ${local(v.amount)}`}
            </button>
          </div>
        )}
        {v.status === Status.Active && v.iPaid && (
          <div className="card flex items-center gap-3 bg-leaf-soft p-5 text-leaf"><Check className="size-5" /> <span className="text-sm font-semibold">You've paid this round. Nice.</span></div>
        )}

        {v.status === Status.Active && (v.paid.length === v.totalRounds || deadlinePassed) && (
          <div className="card p-6">
            {v.paid.length === v.totalRounds ? (
              <p className="font-semibold">Everyone's paid. The pot is ready for {nameIn(v.recipient!)}.</p>
            ) : (
              <>
                <p className="font-semibold">The deadline passed. {unpaid.length} member{unpaid.length > 1 ? "s" : ""} didn't pay.</p>
                <p className="mt-1 text-sm text-muted">
                  Releasing the pot uses {unpaid.map(nameIn).join(", ")}'s collateral to cover the missing {unpaid.length > 1 ? "payments" : "payment"} and records a strike. If someone has no collateral left, the circle pauses instead.
                </p>
              </>
            )}
            <p className="mt-1 text-xs text-muted">Anyone can do this — no treasurer needed.</p>
            <button className="btn-primary mt-4 w-full" disabled={!!busy}
              onClick={() => act("payout", "payout", { circle_id: id }, `Pot released to ${nameIn(v.recipient!)}.`)}>
              {busy === "payout" ? "Confirming on Stellar…" : `Release ${local(v.amount * v.totalRounds)} to ${nameIn(v.recipient!)}`}
            </button>
          </div>
        )}

        {v.status === Status.Defaulted && (
          <div className="card border-rose p-6">
            <p className="flex items-center gap-2 font-semibold text-rose"><ShieldAlert className="size-5" /> Payouts paused</p>
            <p className="mt-2 text-sm">{v.uncovered.map(name).join(", ")} missed round {v.round + 1} with no collateral left, so the pot can't be completed. Anyone can dissolve the circle: this round's payments go back to whoever paid, and unused collateral is returned. Used collateral stays spent.</p>
            <button className="btn-primary mt-4 w-full" disabled={!!busy} onClick={() => act("close", "close_circle", { circle_id: id, caller: me }, "Circle dissolved. Refunds sent.")}>
              {busy === "close" ? "Confirming…" : "Dissolve & refund"}
            </button>
          </div>
        )}

        {v.status === Status.Completed && (
          <div className="card p-6">
            <p className="flex items-center gap-2 font-semibold"><Trophy className="size-5 text-sun" /> Everyone got their turn!</p>
            <p className="mt-1 text-sm text-muted">Finish the circle to return unused collateral to members and add a completed circle to everyone's record.</p>
            <button className="btn-sun mt-4 w-full" disabled={!!busy} onClick={() => act("close", "close_circle", { circle_id: id, caller: me }, "Circle closed. Collateral returned.")}>
              {busy === "close" ? "Confirming…" : "Finish & return collateral"}
            </button>
          </div>
        )}
      </section>

      {/* ---------------- members & timeline ---------------- */}
      <section className="mt-6">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Members & payout order</h2>
        <div className="card divide-y divide-line">
          {v.members.map((a, i) => {
            const mi = info[a];
            const paid = v.paid.includes(a);
            const covered = v.covered.includes(a);
            const uncovered = v.uncovered.includes(a);
            const received = mi?.m?.received_payout;
            const isTurn = v.status === Status.Active && i === v.round;
            const eta = v.status === Status.Active && v.deadline && i > v.round ? new Date(v.deadline.getTime() + (i - v.round) * v.roundSecs * 1000) : null;
            return (
              <div key={a} className={`flex items-center gap-3 p-4 ${isTurn ? "bg-sun/5" : ""}`}>
                <span className="w-5 text-center text-sm font-semibold text-muted">{i + 1}</span>
                <Avatar address={a} label={name(a) === "You" ? session?.name || "Me" : name(a).startsWith("G") || name(a).startsWith("C") ? undefined : name(a)} />
                <div className="min-w-0 flex-1">
                  <MemberName addr={a} label={name(a)} onSave={a === me ? undefined : (n) => setName(a, n)} />
                  <p className="text-xs text-muted">
                    {received ? "Received pot ✓" : isTurn ? "Receiving this round" : eta ? `Turn ≈ ${eta.toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : "Waiting"}
                    {mi?.m && <> · collateral {mi.m.collateral > 0n ? local(fromUnits(mi.m.collateral)) : "used"}</>}
                    {mi?.rep && <> · {mi.rep.circles_completed} done, {mi.rep.strikes} strike{mi.rep.strikes === 1 ? "" : "s"}</>}
                  </p>
                </div>
                {v.status === Status.Active || v.status === Status.Defaulted ? (
                  paid ? <span className="pill bg-leaf-soft text-leaf">Paid</span>
                    : covered ? <span className="pill bg-sky-soft text-sky" title="Collateral covered this round">Covered</span>
                    : uncovered ? <span className="pill bg-rose-soft text-rose">Missed</span>
                    : <span className="pill bg-sand text-muted">{deadlinePassed ? "Late" : "Pending"}</span>
                ) : null}
              </div>
            );
          })}
          {v.status === Status.Forming && Array.from({ length: v.maxMembers - v.members.length }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 p-4 text-sm text-muted">
              <span className="w-5 text-center">{v.members.length + i + 1}</span>
              <span className="size-9 rounded-full border-2 border-dashed border-line" /> Open spot
            </div>
          ))}
        </div>
        {v.covered.length > 0 && (
          <p className="mt-2 text-sm"><ShieldCheck className="mr-1 inline size-4 text-sky" />{v.covered.map(name).join(", ")} missed this round. Their collateral covered it.</p>
        )}
      </section>

      <section className="mt-6">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Circle activity</h2>
        <div className="card divide-y divide-line text-sm">
          {history.length === 0 && <p className="p-4 text-muted">Loading on-chain activity…</p>}
          {history.slice(0, 30).map((h, i) => (
            <a key={h.hash + i} href={config.explorerTx(h.hash)} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-2 p-4">
              <span>{describe(h, name, local)}</span>
              <ExternalLink className="size-4 shrink-0 text-muted" />
            </a>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">Contract <a className="underline" href={config.explorerAccount(config.orbitContractId)} target="_blank" rel="noreferrer">{config.orbitContractId.slice(0, 8)}…</a> on Stellar testnet.</p>
      </section>
    </Shell>
  );
}

function MemberName({ addr, label, onSave }: { addr: string; label: string; onSave?: (n: string) => void }) {
  const [edit, setEdit] = useState(false);
  const [val, setVal] = useState("");
  if (edit && onSave)
    return (
      <form onSubmit={(e) => { e.preventDefault(); if (val.trim()) onSave(val.trim()); setEdit(false); }} className="flex gap-1">
        <input autoFocus className="w-full rounded-lg border border-line px-2 py-1 text-sm" value={val} onChange={(e) => setVal(e.target.value)} placeholder="Name (saved on this device)" />
      </form>
    );
  return (
    <p className="flex items-center gap-1 truncate text-sm font-semibold" title={addr}>
      {label}
      {onSave && <button onClick={() => setEdit(true)} aria-label="Name this member"><Pencil className="size-3 text-muted" /></button>}
    </p>
  );
}

function InviteCard({ invite, id, compact }: { invite: string; id: number; compact?: boolean }) {
  const toast = useToast();
  const share = async () => {
    const text = `Join my Orbit savings circle (code ORBIT-${id}): ${invite}`;
    if (navigator.share) {
      try { await navigator.share({ text, url: invite }); return; } catch {}
    }
    await navigator.clipboard.writeText(text);
    toast({ kind: "ok", text: "Invite copied." });
  };
  return (
    <div className={compact ? "mt-4" : "card mb-4 bg-ink p-5 text-cream"}>
      {!compact && <p className="font-semibold">Invite your people</p>}
      <div className={`mt-2 flex items-center gap-2 rounded-2xl ${compact ? "bg-sand" : "bg-white/10"} p-3`}>
        <span className="flex-1 truncate font-mono text-sm">ORBIT-{id}</span>
        <button onClick={() => navigator.clipboard.writeText(invite).then(() => toast({ kind: "ok", text: "Link copied." }))} aria-label="Copy link"><Copy className="size-4" /></button>
        <button onClick={share} aria-label="Share"><Share2 className="size-4" /></button>
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense>
      <CirclePage />
    </Suspense>
  );
}
