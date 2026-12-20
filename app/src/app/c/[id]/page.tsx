"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { Shell } from "@/components/Shell";
import { Ring } from "@/components/Ring";
import { Button, Line, Note, Section } from "@/components/ui";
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
const H2 = "t-section text-[1.5rem] text-balance";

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
  const [allHistory, setAllHistory] = useState(false);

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

  if (v === undefined) return <Shell back="/home"><div className="mt-6 h-10 w-64 animate-pulse bg-sand/70" /><div className="mt-10 aspect-square w-64 animate-pulse rounded-full bg-sand/50" /></Shell>;
  if (v === null) return <Shell back="/home"><p className="mt-10 text-muted">There's no orbit ORBIT-{id}.</p></Shell>;

  const me = session!.address;
  const invite = typeof window !== "undefined" ? `${window.location.origin}/c/${id}` : "";
  const isCreator = v.creator === me;
  const deadlinePassed = !!v.deadline && now > v.deadline.getTime();
  const unpaid = v.members.filter((a) => !v.paid.includes(a));
  const active = v.status === Status.Active;
  const pot = v.amount * (v.status === Status.Forming ? v.maxMembers : v.totalRounds);
  const received = (a: string) => info[a]?.m?.received_payout;
  const pending = "Confirming on Stellar…";

  const seats = seatsFor(v, me, received);
  const ringLabel = `${v.members.length} member${v.members.length === 1 ? "" : "s"}; ${seats.filter((s) => s.state === "received").length} received the pot`;
  const shown = history ? (allHistory ? history : history.slice(0, 8)) : [];

  return (
    <Shell back="/home">
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-20">
        {/* Left: what this orbit is, where it stands, what to do */}
        <div className="lg:sticky lg:top-8 lg:self-start">
          <header className="mt-4">
            <h1 className="t-title">{v.name}</h1>
            <p className="num mt-3 text-muted">
              {local(v.amount)} {durationLabel(v.roundSecs)} · {v.status === Status.Forming ? `${v.members.length} of ${v.maxMembers} joined` : STATUS_LABEL[v.status]} · <span className="text-olive">ORBIT-{id}</span>
            </p>
          </header>

          <div className="mt-10">
            <Ring size={280} seats={seats} label={ringLabel}>
              {active ? (
                <>
                  <p className="t-label">Round {v.round + 1} of {v.totalRounds}</p>
                  <p className="t-figure mt-2 text-forest">{local(pot)}</p>
                  <p className="mt-2 text-sm text-muted">to <span className="font-semibold text-charcoal">{nameIn(v.recipient!)}</span></p>
                </>
              ) : (
                <>
                  <p className="t-label">Each round's pot</p>
                  <p className="t-figure mt-2 text-forest">{local(pot)}</p>
                </>
              )}
            </Ring>
            {active && v.deadline && (
              <dl className="num mt-8 grid grid-cols-3 border-y border-sand-deep py-4 text-center">
                <div><dt className="t-label">Paid in</dt><dd className="mt-1 text-lg text-charcoal">{v.paid.length + v.covered.length} of {v.totalRounds}</dd></div>
                <div className="border-x border-sand"><dt className="t-label">Still to come</dt><dd className="mt-1 text-lg text-charcoal">{local(Math.max(v.remaining, 0))}</dd></div>
                <div><dt className="t-label">{deadlinePassed ? "Deadline passed" : "Due"}</dt><dd className={`mt-1 text-lg ${deadlinePassed ? "text-clay-deep" : "text-charcoal"}`}>{relDay(v.deadline, now)}</dd></div>
              </dl>
            )}
          </div>

          {/* The one thing to do now */}
          <section className="mt-10 space-y-6">
            {v.status === Status.Forming && !v.isMember && (
              <div>
                <h2 className={H2}>Before you join</h2>
                <div className="mt-4">
                  <Line k="You put in" v={`${local(v.amount)} ${durationLabel(v.roundSecs)}`} />
                  <Line k="Your turn to receive" v={`#${v.members.length + 1} in line`} />
                  <Line k="Set aside now" v={local(v.amount)} strong />
                </div>
                <div className="mt-6">
                  <Note tone="clay" title="If you miss a payment">
                    What you set aside covers your share and the miss is recorded on your Orbit record. Unused, it's returned at the end. It covers one missed round — if someone misses twice, payouts pause and the orbit can be settled with refunds of what's left.
                  </Note>
                </div>
                <label className="mt-6 flex cursor-pointer items-start gap-3 text-[15px]">
                  <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 size-4 accent-[#183d32]" />
                  I understand and agree to these terms.
                </label>
                <Button wide className="mt-6" disabled={!agree || v.members.length >= v.maxMembers} pending={busy === "join" && pending}
                  onClick={() => act("join", "join", { circle_id: id, member: me }, `You're in. ${local(v.amount)} is set aside.`)}>
                  {v.members.length >= v.maxMembers ? "This orbit is full" : `Join & set aside ${local(v.amount)}`}
                </Button>
              </div>
            )}

            {v.status === Status.Forming && v.isMember && (
              <div>
                <p className="max-w-[46ch] text-[17px] leading-relaxed">{isCreator ? "Invite your people. Once at least three have joined you can start. The order they join is the order they receive." : "You're in. The orbit starts when its creator says go."}</p>
                <Invite invite={invite} id={id} highlight={!!sp.get("created")} />
                {isCreator && (
                  <div className="mt-6 flex flex-wrap items-center gap-6">
                    <Button disabled={v.members.length < 3} pending={busy === "start" && "Starting…"} onClick={() => act("start", "start", { circle_id: id, caller: me }, "Orbit started. Round 1 is open.")}>Start orbit</Button>
                    <Button tone="quiet" disabled={!!busy} onClick={() => act("cancel", "close_circle", { circle_id: id, caller: me }, "Cancelled. Everything set aside was returned.")}>{busy === "cancel" ? "Cancelling…" : "Cancel orbit"}</Button>
                  </div>
                )}
                {isCreator && v.members.length < 3 && <p className="mt-3 text-sm text-muted">{3 - v.members.length} more {3 - v.members.length === 1 ? "member" : "members"} needed to start.</p>}
              </div>
            )}

            {active && v.isMember && !v.iPaid && !deadlinePassed && (
              <div>
                <h2 className={H2}>Your {local(v.amount)} for round {v.round + 1}</h2>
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
                    <p className="mt-3 max-w-[56ch] leading-relaxed text-muted">
                      Releasing the pot uses what {unpaid.map(nameIn).join(", ")} set aside to cover {unpaid.length > 1 ? "their payments" : "the payment"}, and records the miss. If anyone has nothing left set aside, the orbit pauses instead.
                    </p>
                  </>
                )}
                <Button wide className="mt-6" pending={busy === "payout" && pending}
                  onClick={() => act("payout", "payout", { circle_id: id }, `Pot released to ${nameIn(v.recipient!)}.`)}>
                  Release {local(v.amount * v.totalRounds)} to {nameIn(v.recipient!)}
                </Button>
                <p className="mt-3 text-sm text-muted">Any member can release the pot. There's no treasurer.</p>
              </div>
            )}

            {v.status === Status.Defaulted && (
              <div>
                <h2 className={H2}>Payouts are paused</h2>
                <p className="mt-3 max-w-[56ch] leading-relaxed text-muted">
                  {v.uncovered.map(name).join(", ")} missed round {v.round + 1} with nothing left set aside, so the pot can't be completed. Settling returns this round's payments to whoever paid, and gives back everything still set aside. What was already used stays used.
                </p>
                <Button wide className="mt-6" pending={busy === "close" && pending} onClick={() => act("close", "close_circle", { circle_id: id, caller: me }, "Settled. Refunds sent.")}>Settle & refund</Button>
              </div>
            )}

            {v.status === Status.Completed && (
              <div>
                <h2 className={H2}>Everyone has had their turn</h2>
                <p className="mt-3 text-muted">Settle the orbit to return what's still set aside and add a completed orbit to everyone's record.</p>
                <Button wide className="mt-6" pending={busy === "close" && pending} onClick={() => act("close", "close_circle", { circle_id: id, caller: me }, "Settled. Collateral returned to everyone.")}>Finish & return collateral</Button>
              </div>
            )}

            {v.status === Status.Closed && v.members.length > 0 && v.members.every((a) => info[a]?.m?.received_payout) && (
              <Note tone="forest" title="This orbit is complete">Every member had their turn and everything still set aside was returned. It counts as a completed orbit on each member's record.</Note>
            )}
            {v.status === Status.Closed && v.members.some((a) => info[a]?.m && !info[a]?.m?.received_payout) && (
              <Note tone="clay" title="This orbit was settled early">Payouts paused after a miss that couldn't be covered. The final round's payments and anything still set aside were returned.</Note>
            )}
            {v.status === Status.Cancelled && (
              <Note title="This orbit was cancelled">It was cancelled before it began. Everything set aside was returned.</Note>
            )}
            {v.covered.length > 0 && (
              <Note tone="clay">{v.covered.map(name).join(" and ")} missed this round. What they set aside covered it, so nobody is short.</Note>
            )}
          </section>
        </div>

        {/* Right: who, in what order, and the record */}
        <div>
          <Section title="Order of payout" className="lg:mt-4 lg:border-t-0 lg:pt-4">
            <ol>
              {v.members.map((a, i) => {
                const mi = info[a];
                const isTurn = active && i === v.round;
                const got = mi?.m?.received_payout;
                const eta = active && v.deadline && i > v.round ? new Date(v.deadline.getTime() + (i - v.round) * v.roundSecs * 1000) : null;
                const nm = name(a);
                let state: React.ReactNode = null;
                if (active || v.status === Status.Defaulted) {
                  state = v.paid.includes(a) ? <span className="text-forest">Paid</span>
                    : v.covered.includes(a) ? <span className="text-olive">Covered</span>
                    : v.uncovered.includes(a) ? <span className="text-clay-deep">Missed</span>
                    : <span className="text-muted">{deadlinePassed ? "Late" : "Not yet"}</span>;
                }
                const turn = got ? "Received the pot" : isTurn ? "Receives this round" : eta ? `Turn around ${eta.toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : v.status === Status.Forming ? "Waiting to start" : "Waiting";
                return (
                  <li key={a} className={`grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-baseline gap-x-3 border-b border-sand py-3.5 last:border-0 ${isTurn ? "-mx-3 rounded-[var(--radius-control)] border-transparent bg-wash px-3" : ""}`}>
                    <span className={`num font-serif text-xl ${isTurn ? "text-clay-deep" : got ? "text-forest" : "text-olive"}`}>{i + 1}</span>
                    <div className="min-w-0">
                      <MemberName addr={a} label={nm} me={a === me} onSave={a === me ? undefined : (n) => setName(a, n)} />
                      <p className="text-sm text-muted">
                        <span className={isTurn ? "font-semibold text-clay-deep" : ""}>{turn}</span>
                        {mi?.m && mi.m.collateral === 0n && !mi.m.refunded && <> · set-aside used</>}
                        {mi?.rep && (mi.rep.strikes > 0 || mi.rep.circles_completed > 0) && <> · record: {mi.rep.circles_completed} completed, {mi.rep.strikes} missed</>}
                      </p>
                    </div>
                    <span className="text-sm font-semibold">{state}</span>
                  </li>
                );
              })}
            </ol>
            {v.status === Status.Forming && v.maxMembers > v.members.length && (
              <p className="num mt-3 text-sm text-muted">{v.maxMembers - v.members.length} open {v.maxMembers - v.members.length === 1 ? "place" : "places"}, filled in the order people join.</p>
            )}
            <p className="mt-4 text-xs text-olive">Names are labels you add on this device. Select a member's address to name them.</p>
          </Section>

          {v.status !== Status.Forming && (
            <Section title="Terms">
              <Line k="Each contribution" v={local(v.amount)} />
              <Line k="Rhythm" v={durationLabel(v.roundSecs)} />
              <Line k="Set aside per member" v={local(v.amount)} />
              <Line k="Settles in" v="USDC on Stellar" />
            </Section>
          )}

          <Section title="Ledger" aside={<a className="text-forest underline decoration-forest/30 underline-offset-4" href={config.explorerAccount(config.orbitContractId)} target="_blank" rel="noreferrer">Contract ↗</a>}>
            {history == null && <p className="text-muted">Reading the ledger…</p>}
            {history?.length === 0 && <p className="text-muted">Nothing in the last seven days.</p>}
            <ul>
              {shown.map((h, i) => (
                <li key={h.hash + i} className="border-b border-sand last:border-0">
                  <a href={config.explorerTx(h.hash)} target="_blank" rel="noreferrer" className="group grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-3 text-[15px]">
                    <span className="group-hover:underline group-hover:decoration-forest/30 group-hover:underline-offset-4">{describe(h, name, local)}</span>
                    <time className="num text-[13px] text-olive">{new Date(h.at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</time>
                  </a>
                </li>
              ))}
            </ul>
            {history && history.length > 8 && (
              <button className="mt-4 text-sm text-forest underline decoration-forest/30 underline-offset-4" onClick={() => setAllHistory((x) => !x)}>
                {allHistory ? "Show recent only" : `Show all ${history.length} entries`}
              </button>
            )}
            <p className="mt-4 text-xs text-olive">Each entry opens its public receipt on Stellar Expert.</p>
          </Section>
        </div>
      </div>
    </Shell>
  );
}

function MemberName({ addr, label, me, onSave }: { addr: string; label: string; me?: boolean; onSave?: (n: string) => void }) {
  const [edit, setEdit] = useState(false);
  const [val, setVal] = useState("");
  if (edit && onSave)
    return (
      <form onSubmit={(e) => { e.preventDefault(); if (val.trim()) onSave(val.trim()); setEdit(false); }}>
        <input autoFocus className="w-full border-b border-forest bg-transparent py-0.5 text-[15px] outline-none" value={val} onChange={(e) => setVal(e.target.value)} onBlur={() => setEdit(false)} placeholder="Their name" />
      </form>
    );
  if (!onSave) return <p className="truncate font-semibold" title={addr}>{me ? "You" : label}</p>;
  return (
    <button className="block max-w-full truncate text-left font-semibold decoration-olive/50 underline-offset-4 hover:underline" title={`${addr} — name this member`} onClick={() => setEdit(true)}>
      <span className="num">{label}</span>
    </button>
  );
}

function Invite({ invite, id, highlight }: { invite: string; id: number; highlight?: boolean }) {
  const toast = useToast();
  const share = async () => {
    const text = `Join our orbit (code ORBIT-${id}): ${invite}`;
    if (navigator.share) {
      try { await navigator.share({ text, url: invite }); return; } catch {}
    }
    await navigator.clipboard.writeText(text);
    toast({ kind: "ok", text: "Invite copied." });
  };
  return (
    <div className={`mt-6 border-y py-4 sm:flex sm:items-end sm:justify-between sm:gap-4 ${highlight ? "border-forest" : "border-sand-deep"}`}>
      <div>
        <p className="t-label">Invite code</p>
        <p className="num mt-1 font-serif text-2xl text-forest">ORBIT-{id}</p>
      </div>
      <div className="mt-4 flex items-center gap-5 sm:mt-0">
        <Button tone="quiet" onClick={() => navigator.clipboard.writeText(invite).then(() => toast({ kind: "ok", text: "Link copied." }))}>Copy link</Button>
        <Button tone="secondary" size="sm" onClick={share}>Share invite</Button>
      </div>
    </div>
  );
}

export default function Page() {
  return <Suspense><CirclePage /></Suspense>;
}
