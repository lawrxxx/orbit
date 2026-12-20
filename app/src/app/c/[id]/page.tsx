"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { Shell } from "@/components/Shell";
import { Ring } from "@/components/Ring";
import { Button, Line, Monogram, Note, Section } from "@/components/ui";
import { useLocal } from "@/components/Money";
import { useWallet } from "@/lib/wallet";
import { useToast } from "@/components/Toast";
import { useNames } from "@/lib/names";
import {
  explainError, getCircle, getHistory, getMember, getReputation, getRound, STATUS_LABEL, Status,
  type HistoryItem, type Member, type Reputation,
} from "@/lib/orbit";
import { durationLabel, relDay, seatsFor, toView, type CircleView } from "@/lib/view";
import { config, fromUnits } from "@/lib/config";
import { describe } from "@/lib/describe";

type MemberInfo = { m: Member | null; rep: Reputation | null };
const H2 = "font-serif text-[1.75rem] font-medium leading-tight tracking-[-0.02em] text-forest";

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
  const [history, setHistory] = useState<HistoryItem[] | null>(null);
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
    getHistory({ circleId: id }).then(setHistory).catch(() => setHistory([]));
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
      await load(); // re-read confirmed contract state before saying anything
      toast({ kind: "ok", text: success, hash });
    } catch (e) {
      toast({ kind: "err", text: explainError(e) });
      load();
    } finally {
      setBusy(null);
    }
  }

  if (v === undefined) return <Shell back="/home"><div className="mx-auto mt-16 size-64 animate-pulse rounded-full bg-sand/70" /></Shell>;
  if (v === null) return <Shell back="/home"><p className="mt-10 text-muted">There's no circle ORBIT-{id}.</p></Shell>;

  const me = session!.address;
  const invite = typeof window !== "undefined" ? `${window.location.origin}/c/${id}` : "";
  const isCreator = v.creator === me;
  const deadlinePassed = !!v.deadline && now > v.deadline.getTime();
  const unpaid = v.members.filter((a) => !v.paid.includes(a));
  const active = v.status === Status.Active;
  const pot = v.amount * (v.status === Status.Forming ? v.maxMembers : v.totalRounds);
  const received = (a: string) => info[a]?.m?.received_payout;
  const pending = "Confirming on Stellar…";

  return (
    <Shell back="/home">
      {/* Title */}
      <header className="mt-4">
        <p className="eyebrow">{v.term} · ORBIT-{id}</p>
        <h1 className="mt-2 font-serif text-[2.4rem] font-medium leading-[1.02] tracking-[-0.025em] text-forest">{v.name}</h1>
        <p className="mt-2 text-muted">
          {v.status === Status.Forming ? `${v.members.length} of ${v.maxMembers} joined` : STATUS_LABEL[v.status]} · {local(v.amount)} {durationLabel(v.roundSecs)}
        </p>
      </header>

      {/* The ring */}
      <div className="mt-10">
        <Ring size={290} seats={seatsFor(v, me, received)}>
          {active ? (
            <>
              <p className="eyebrow">Round {v.round + 1} of {v.totalRounds}</p>
              <p className="num mt-2 font-serif text-[2rem] leading-none text-forest">{local(pot)}</p>
              <p className="mt-2 text-sm text-muted">to <span className="text-charcoal">{nameIn(v.recipient!)}</span></p>
            </>
          ) : (
            <>
              <p className="eyebrow">Pot each round</p>
              <p className="num mt-2 font-serif text-[2rem] leading-none text-forest">{local(pot)}</p>
            </>
          )}
        </Ring>
        {active && v.deadline && (
          <p className="num mt-6 text-center text-[15px]">
            <span className="text-charcoal">{v.paid.length} of {v.totalRounds} have put in</span>
            <span className="text-muted"> · {local(Math.max(v.remaining, 0))} to come · </span>
            <span className={deadlinePassed ? "font-semibold text-clay-deep" : "text-muted"}>{deadlinePassed ? `deadline passed ${relDay(v.deadline, now)}` : `due ${relDay(v.deadline, now)}`}</span>
          </p>
        )}
      </div>

      {/* The one thing to do now */}
      <section className="mt-10 space-y-5">
        {v.status === Status.Forming && !v.isMember && (
          <div>
            <h2 className={H2}>Before you join</h2>
            <div className="mt-5">
              <Line k="You put in" v={`${local(v.amount)} ${durationLabel(v.roundSecs)}`} />
              <Line k="Your turn to receive" v={`#${v.members.length + 1} in line`} />
              <Line k="Set aside now" v={local(v.amount)} strong />
            </div>
            <div className="mt-6">
              <Note tone="clay">
                If you miss a deadline, the amount you set aside covers your share and the missed payment is recorded on your Orbit record. Unused, it's returned at the end; used, it isn't. It covers one missed round — if someone misses twice, payouts pause and the circle can be settled with refunds of what's left.
              </Note>
            </div>
            <label className="mt-6 flex items-start gap-3 text-[15px]">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 size-4 accent-[#183d32]" />
              I understand and agree to these terms.
            </label>
            <Button wide className="mt-6" disabled={!agree || v.members.length >= v.maxMembers} pending={busy === "join" && pending}
              onClick={() => act("join", "join", { circle_id: id, member: me }, `You're in. ${local(v.amount)} is set aside.`)}>
              {v.members.length >= v.maxMembers ? "This circle is full" : `Join & set aside ${local(v.amount)}`}
            </Button>
          </div>
        )}

        {v.status === Status.Forming && v.isMember && (
          <div>
            <p className="text-[17px] leading-relaxed">{isCreator ? `Invite your people. Once at least three have joined, you can start — the order they join is the order they receive.` : "You're in. The circle starts when its creator says go."}</p>
            <Invite invite={invite} id={id} highlight={!!sp.get("created")} />
            {isCreator && (
              <div className="mt-6 flex flex-wrap items-center gap-5">
                <Button disabled={v.members.length < 3} pending={busy === "start" && "Starting…"} onClick={() => act("start", "start", { circle_id: id, caller: me }, "Circle started. Round 1 is open.")}>Start circle</Button>
                <Button tone="quiet" disabled={!!busy} onClick={() => act("cancel", "close_circle", { circle_id: id, caller: me }, "Cancelled. Everything set aside was returned.")}>{busy === "cancel" ? "Cancelling…" : "Cancel circle"}</Button>
              </div>
            )}
          </div>
        )}

        {active && v.isMember && !v.iPaid && !deadlinePassed && (
          <div>
            <h2 className={H2}>Your {local(v.amount)} for round {v.round + 1}.</h2>
            <p className="mt-2 text-muted">Due {relDay(v.deadline!, now)}. It goes into the pot for {nameIn(v.recipient!)}.</p>
            <Button wide className="mt-6" pending={busy === "pay" && pending}
              onClick={() => act("pay", "contribute", { circle_id: id, member: me, round: v.round }, `Paid. ${local(v.amount)} is in the pot.`)}>
              Pay {local(v.amount)}
            </Button>
          </div>
        )}
        {active && v.iPaid && <Note tone="forest">You've paid round {v.round + 1}. Thank you.</Note>}

        {active && (v.paid.length === v.totalRounds || deadlinePassed) && (
          <div>
            {v.paid.length === v.totalRounds ? (
              <h2 className={H2}>Everyone's in. The pot is ready for {nameIn(v.recipient!)}.</h2>
            ) : (
              <>
                <h2 className={H2}>The deadline passed. {unpaid.length === 1 ? `${name(unpaid[0])} didn't pay.` : `${unpaid.length} members didn't pay.`}</h2>
                <p className="mt-3 leading-relaxed text-muted">
                  Releasing the pot uses what {unpaid.map(nameIn).join(", ")} set aside to cover {unpaid.length > 1 ? "their payments" : "the payment"}, and records the miss. If anyone has nothing left set aside, the circle pauses instead.
                </p>
              </>
            )}
            <p className="mt-2 text-sm text-olive">Anyone in the circle can do this — there's no treasurer.</p>
            <Button wide className="mt-6" pending={busy === "payout" && pending}
              onClick={() => act("payout", "payout", { circle_id: id }, `Pot released to ${nameIn(v.recipient!)}.`)}>
              Release {local(v.amount * v.totalRounds)} to {nameIn(v.recipient!)}
            </Button>
          </div>
        )}

        {v.status === Status.Defaulted && (
          <div>
            <h2 className={H2}>Payouts are paused.</h2>
            <p className="mt-3 leading-relaxed text-muted">
              {v.uncovered.map(name).join(", ")} missed round {v.round + 1} with nothing left set aside, so the pot can't be completed. Settling returns this round's payments to whoever paid, and gives back everything still set aside. What was already used stays used.
            </p>
            <Button wide className="mt-6" pending={busy === "close" && pending} onClick={() => act("close", "close_circle", { circle_id: id, caller: me }, "Settled. Refunds sent.")}>Settle & refund</Button>
          </div>
        )}

        {v.status === Status.Completed && (
          <div>
            <h2 className={H2}>Everyone has had their turn.</h2>
            <p className="mt-3 text-muted">Settle the {v.term} to return what's still set aside and add a completed circle to everyone's record.</p>
            <Button wide className="mt-6" pending={busy === "close" && pending} onClick={() => act("close", "close_circle", { circle_id: id, caller: me }, "Settled. Collateral returned to everyone.")}>Finish & return collateral</Button>
          </div>
        )}

        {v.covered.length > 0 && (
          <Note tone="clay">{v.covered.map(name).join(" and ")} missed this round. What they set aside covered it, so nobody is short.</Note>
        )}
      </section>

      {/* Order of payout */}
      <Section label="Order of payout">
        <ol className="relative">
          <span aria-hidden className="absolute bottom-6 left-[17px] top-6 w-px bg-sand-deep" />
          {v.members.map((a, i) => {
            const mi = info[a];
            const isTurn = active && i === v.round;
            const got = mi?.m?.received_payout;
            const eta = active && v.deadline && i > v.round ? new Date(v.deadline.getTime() + (i - v.round) * v.roundSecs * 1000) : null;
            const nm = name(a);
            const mono = nm === "You" ? session?.name || "Me" : /^[GC][A-Z0-9]{3}…/.test(nm) ? String(i + 1) : nm;
            let state: React.ReactNode = null;
            if (active || v.status === Status.Defaulted) {
              state = v.paid.includes(a) ? <span className="text-forest">Paid</span>
                : v.covered.includes(a) ? <span className="text-olive">Covered</span>
                : v.uncovered.includes(a) ? <span className="text-clay-deep">Missed</span>
                : <span className="text-muted">{deadlinePassed ? "Late" : "Not yet"}</span>;
            }
            return (
              <li key={a} className="relative flex items-center gap-4 py-3">
                <span className={isTurn ? "rounded-full ring-2 ring-clay ring-offset-2 ring-offset-ivory" : ""}><Monogram text={mono} me={a === me} /></span>
                <div className="min-w-0 flex-1">
                  <MemberName addr={a} label={nm} onSave={a === me ? undefined : (n) => setName(a, n)} />
                  <p className="text-sm text-muted">
                    <span className="num">#{i + 1}</span> · {got ? "Received the pot" : isTurn ? "Receiving this round" : eta ? `Turn around ${eta.toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : "Waiting"}
                    {mi?.m && mi.m.collateral === 0n && !mi.m.refunded && <> · set-aside used</>}
                    {mi?.rep && (mi.rep.strikes > 0 || mi.rep.circles_completed > 0) && <> · {mi.rep.circles_completed} done, {mi.rep.strikes} missed</>}
                  </p>
                </div>
                <span className="text-sm font-semibold">{state}</span>
              </li>
            );
          })}
          {v.status === Status.Forming && Array.from({ length: v.maxMembers - v.members.length }).map((_, i) => (
            <li key={`open${i}`} className="relative flex items-center gap-4 py-3 text-muted">
              <Monogram text="" muted /> <span className="num text-sm">#{v.members.length + i + 1} · open</span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-olive">Names are labels you add on this device. Tap ✎ to name someone.</p>
      </Section>

      {v.status !== Status.Forming && (
        <Section label="Terms">
          <Line k="Each contribution" v={local(v.amount)} />
          <Line k="Rhythm" v={durationLabel(v.roundSecs)} />
          <Line k="Set aside per member" v={local(v.amount)} />
          <Line k="Invite code" v={`ORBIT-${id}`} />
        </Section>
      )}

      <Section label="Ledger" aside={<a className="text-forest" href={config.explorerAccount(config.orbitContractId)} target="_blank" rel="noreferrer">Contract ↗</a>}>
        {history == null && <p className="text-muted">Reading the ledger…</p>}
        {history?.length === 0 && <p className="text-muted">Nothing in the last seven days.</p>}
        <ul>
          {history?.slice(0, 30).map((h, i) => (
            <li key={h.hash + i} className="border-b border-sand last:border-0">
              <a href={config.explorerTx(h.hash)} target="_blank" rel="noreferrer" className="flex items-baseline justify-between gap-4 py-3 text-[15px]">
                <span>{describe(h, name, local)}</span>
                <span className="shrink-0 text-xs text-olive">{new Date(h.at).toLocaleDateString(undefined, { month: "short", day: "numeric" })} ↗</span>
              </a>
            </li>
          ))}
        </ul>
      </Section>
    </Shell>
  );
}

function MemberName({ addr, label, onSave }: { addr: string; label: string; onSave?: (n: string) => void }) {
  const [edit, setEdit] = useState(false);
  const [val, setVal] = useState("");
  if (edit && onSave)
    return (
      <form onSubmit={(e) => { e.preventDefault(); if (val.trim()) onSave(val.trim()); setEdit(false); }}>
        <input autoFocus className="w-full border-b border-forest bg-transparent py-0.5 text-[15px] outline-none" value={val} onChange={(e) => setVal(e.target.value)} onBlur={() => setEdit(false)} placeholder="Their name" />
      </form>
    );
  return (
    <p className="flex items-center gap-2 truncate text-[15px] font-semibold" title={addr}>
      <span className="num truncate">{label}</span>
      {onSave && <button className="text-xs font-normal text-olive" onClick={() => setEdit(true)} aria-label="Name this member">✎</button>}
    </p>
  );
}

function Invite({ invite, id, highlight }: { invite: string; id: number; highlight?: boolean }) {
  const toast = useToast();
  const share = async () => {
    const text = `Join our savings circle on Orbit (code ORBIT-${id}): ${invite}`;
    if (navigator.share) {
      try { await navigator.share({ text, url: invite }); return; } catch {}
    }
    await navigator.clipboard.writeText(text);
    toast({ kind: "ok", text: "Invite copied." });
  };
  return (
    <div className={`mt-6 flex items-center justify-between gap-4 border-y py-4 ${highlight ? "border-forest" : "border-sand-deep"}`}>
      <div>
        <p className="eyebrow">Invite code</p>
        <p className="num mt-1 font-serif text-2xl text-forest">ORBIT-{id}</p>
      </div>
      <div className="flex gap-4 text-[15px]">
        <button className="text-forest underline decoration-forest/30 underline-offset-4" onClick={() => navigator.clipboard.writeText(invite).then(() => toast({ kind: "ok", text: "Link copied." }))}>Copy link</button>
        <button className="font-semibold text-forest" onClick={share}>Share</button>
      </div>
    </div>
  );
}

export default function Page() {
  return <Suspense><CirclePage /></Suspense>;
}
