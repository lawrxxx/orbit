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
import { adoptNameFromHash, inviteFragment } from "@/lib/orbitNames";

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
  const [now, setNow] = useState(() => Date.now());
  const [allHistory, setAllHistory] = useState(false);

  const reqId = useRef(0);
  const load = useCallback(async () => {
    if (!session) return; // wait until the wallet session is restored
    adoptNameFromHash(id);
    const my = ++reqId.current;
    const c = await getCircle(id);
    if (my !== reqId.current) return;
    if (!c) return setV(null);
    const r = c.status === Status.Active ? await getRound(id, c.current_round) : null;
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
  if (v === null) return <Shell back="/home"><p className="mt-10 text-muted">We can't find ORBIT-{id}. Check the code and try again.</p></Shell>;

  const me = session!.address;
  const invite = typeof window !== "undefined" ? `${window.location.origin}/c/${id}${inviteFragment(id)}` : "";
  const isCreator = v.creator === me;
  const deadlinePassed = !!v.deadline && now > v.deadline.getTime();
  const unpaid = v.members.filter((a) => !v.paid.includes(a));
  const active = v.status === Status.Active;
  const pot = v.amount * (v.status === Status.Forming ? v.maxMembers : v.totalRounds);
  const received = (a: string) => info[a]?.m?.received_payout;
  const pending = "Waiting for the network…";

  const seats = seatsFor(v, me, received);
  const ringLabel = `${v.members.length} member${v.members.length === 1 ? "" : "s"}; ${seats.filter((s) => s.state === "received").length} paid out`;
  const shown = history ? (allHistory ? history : history.slice(0, 8)) : [];

  return (
    <Shell back="/home">
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-20">
        {/* Left: what this orbit is, where it stands, what to do */}
        <div className="lg:sticky lg:top-8 lg:self-start">
          <header className="mt-4">
            <h1 className="t-title">{v.name}</h1>
            <p className="num mt-3 text-muted">
              {local(v.amount)} {durationLabel(v.roundSecs)} · {v.status === Status.Forming ? `${v.members.length} of ${v.maxMembers} joined` : STATUS_LABEL[v.status]} · <span className="whitespace-nowrap text-muted">ORBIT-{id}</span>
            </p>
          </header>

          <div className="mt-10">
            <Ring size={280} seats={seats} label={ringLabel}>
              {active ? (
                <>
                  <p className="t-label">Round {v.round + 1} of {v.totalRounds}</p>
                  <p className="t-figure mt-2 text-forest">{local(pot)}</p>
                  <p className="mt-2 text-sm text-muted">goes to <span className="font-semibold text-charcoal">{nameIn(v.recipient!)}</span></p>
                </>
              ) : (
                <>
                  <p className="t-label">Payout each round</p>
                  <p className="t-figure mt-2 text-forest">{local(pot)}</p>
                </>
              )}
            </Ring>
            {active && v.deadline && (
              <dl className="num mt-8 grid grid-cols-3 border-y border-sand-deep py-4 text-center [&_dd]:px-1 [&_dd]:text-[15px] min-[360px]:[&_dd]:text-base min-[400px]:[&_dd]:text-lg">
                <div><dt className="t-label">Paid</dt><dd className="mt-1 text-lg text-charcoal">{v.paid.length + v.covered.length} of {v.totalRounds}</dd></div>
                <div className="border-x border-sand"><dt className="t-label">Still owed</dt><dd className="mt-1 text-lg text-charcoal">{local(Math.max(v.remaining, 0))}</dd></div>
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
                  <Line k="You pay" v={`${local(v.amount)} ${durationLabel(v.roundSecs)}`} />
                  <Line k="You receive" v={`${local(v.amount * v.maxMembers)} in round ${v.members.length + 1}`} />
                  <Line k="Deposit, locked when you join" v={local(v.deposit)} strong />
                </div>
                <div className="mt-6">
                  <Note tone="clay" title="About your deposit">
                    {v.deposit > 0
                      ? <>You'll be number {v.members.length + 1} in line, so you lock {local(v.deposit)}. That is one payment for each round left after your payout. If you miss a payment after you're paid, your deposit covers it. If you never miss, you get it all back when the orbit closes.</>
                      : <>You'll be last in line, so you lock nothing. You get paid after everyone else.</>}
                    {" "}If you miss a payment before your payout, the person paid that round gets it back from your payout. A member who always pays can't lose money.{v.maxMembers - v.members.length > 1 && <> If fewer people join, your deposit shrinks when the orbit starts and the difference is returned.</>}
                  </Note>
                </div>
                <label className="mt-6 flex cursor-pointer items-start gap-3 text-[15px]">
                  <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1 size-4 accent-[#183d32] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest" />
                  I understand how the deposit works.
                </label>
                <Button wide className="mt-6" disabled={!agree || v.members.length >= v.maxMembers} pending={busy === "join" && pending}
                  onClick={() => act("join", "join", { circle_id: id, member: me }, v.deposit > 0 ? `You're in. Your ${local(v.deposit)} deposit is locked.` : "You're in. No deposit needed.")}>
                  {v.members.length >= v.maxMembers ? "This orbit is full" : v.deposit > 0 ? `Join and lock ${local(v.deposit)}` : "Join"}
                </Button>
              </div>
            )}

            {v.status === Status.Forming && v.isMember && (
              <div>
                <p className="max-w-[46ch] text-[17px] leading-relaxed">{isCreator ? "Send the invite to the people you're saving with. You can start once 3 people have joined. People get paid out in the order they joined." : "You're in. The person who started this orbit will start the first round."}</p>
                <Invite invite={invite} id={id} highlight={!!sp.get("created")} />
                {isCreator && (
                  <div className="mt-6 flex flex-wrap items-center gap-6">
                    <Button disabled={v.members.length < 3} pending={busy === "start" && "Starting…"} onClick={() => act("start", "start", { circle_id: id, caller: me }, "Orbit started. Round 1 payments are open.")}>Start orbit</Button>
                    <Button tone="quiet" disabled={!!busy} onClick={() => act("cancel", "close_circle", { circle_id: id, caller: me }, "Orbit cancelled. Deposits were returned.")}>{busy === "cancel" ? "Cancelling…" : "Cancel orbit"}</Button>
                  </div>
                )}
                {!isCreator && (
                  <div className="mt-6">
                    <Button tone="quiet" disabled={!!busy} onClick={() => act("leave", "leave", { circle_id: id, member: me }, "You left the orbit. Your deposit was returned.")}>{busy === "leave" ? "Leaving…" : "Leave and get my deposit back"}</Button>
                  </div>
                )}
                {isCreator && v.members.length < 3 && <p className="mt-3 text-sm text-muted">{3 - v.members.length} more {3 - v.members.length === 1 ? "person needs" : "people need"} to join before you can start.</p>}
              </div>
            )}

            {active && v.isMember && !v.iPaid && !deadlinePassed && (
              <div>
                <h2 className={H2}>You owe {local(v.amount)} for round {v.round + 1}</h2>
                <p className="mt-2 text-muted">Due {relDay(v.deadline!, now)}. This round's payout goes to {nameIn(v.recipient!)}.</p>
                <Button wide className="mt-6" pending={busy === "pay" && pending}
                  onClick={() => act("pay", "contribute", { circle_id: id, member: me, round: v.round }, `Paid. Your ${local(v.amount)} payment went through.`)}>
                  Pay {local(v.amount)}
                </Button>
              </div>
            )}
            {active && v.iPaid && <Note tone="forest">You've paid for round {v.round + 1}.</Note>}

            {active && (v.paid.length === v.totalRounds || deadlinePassed) && (
              <div>
                {v.paid.length === v.totalRounds ? (
                  <h2 className={H2}>Everyone has paid. The payout can go to {nameIn(v.recipient!)}.</h2>
                ) : (
                  <>
                    <h2 className={H2}>The deadline has passed. {unpaid.length === 1 ? `${name(unpaid[0])} didn't pay.` : `${unpaid.length} members didn't pay.`}</h2>
                    <p className="mt-3 max-w-[56ch] leading-relaxed text-muted">
                      The miss goes on {unpaid.length > 1 ? "their records" : "their record"}. Anyone already paid out has it taken from their deposit. Anyone still waiting owes it to {nameIn(v.recipient!)}, and it comes out of their own payout later. The orbit keeps going.
                    </p>
                  </>
                )}
                <Button wide className="mt-6" pending={busy === "payout" && pending}
                  onClick={() => act("payout", "payout", { circle_id: id }, `Payout sent to ${nameIn(v.recipient!)}.`)}>
                  Send the payout to {nameIn(v.recipient!)}
                </Button>
                <p className="mt-3 text-sm text-muted">Any member can do this. Nobody holds the money in between.</p>
              </div>
            )}

            {v.status === Status.Completed && (
              <div>
                <h2 className={H2}>Everyone has been paid out</h2>
                <p className="mt-3 text-muted">Close the orbit to return everyone's unused deposit. It then counts as a completed orbit on each member's record.</p>
                <Button wide className="mt-6" pending={busy === "close" && pending} onClick={() => act("close", "close_circle", { circle_id: id, caller: me }, "Orbit closed. Unused deposits were returned.")}>Close and return deposits</Button>
              </div>
            )}

            {v.status === Status.Closed && v.members.length > 0 && v.members.every((a) => info[a]?.m?.received_payout) && (
              <Note tone="forest" title="This orbit is finished">Everyone was paid out and unused deposits were returned. It counts as a completed orbit on each member's record.</Note>
            )}
            {(info[me]?.m?.owed ?? 0n) > 0n && (
              <Note tone="clay" title="Money waiting for you">
                {local(fromUnits(info[me]!.m!.owed))} couldn't be sent to your account, so the orbit is holding it for you. This can happen if your account was frozen or couldn't receive USDC.
                <div className="mt-4"><Button size="sm" pending={busy === "claim" && pending} onClick={() => act("claim", "claim", { circle_id: id, member: me }, "Collected. The money is in your wallet.")}>Collect {local(fromUnits(info[me]!.m!.owed))}</Button></div>
              </Note>
            )}
            {v.status === Status.Cancelled && (
              <Note title="This orbit was cancelled">It was cancelled before the first round. Deposits were returned.</Note>
            )}
            {v.covered.length > 0 && (
              <Note tone="clay">{v.covered.map(name).join(" and ")} missed this round. Their deposit paid it.</Note>
            )}
            {v.deferred.length > 0 && (
              <Note tone="clay">{v.deferred.map(name).join(" and ")} missed this round before being paid out. They owe it to {nameIn(v.recipient!)}, and it comes out of their own payout.</Note>
            )}
            {(info[me]?.m?.debt ?? 0n) > 0n && (
              <Note tone="clay" title="You missed a payment">{local(fromUnits(info[me]!.m!.debt))} will be taken from your payout and sent to the people who should have received it.</Note>
            )}
            {(info[me]?.m?.due_in ?? 0n) > 0n && (
              <Note tone="forest">{local(fromUnits(info[me]!.m!.due_in))} is still owed to you from missed payments. It's sent to you automatically when the people who missed get their payout.</Note>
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
                if (active) {
                  state = v.paid.includes(a) ? <span className="text-forest">Paid</span>
                    : v.covered.includes(a) ? <span className="text-charcoal">Covered</span>
                    : v.deferred.includes(a) ? <span className="text-clay-deep">Missed</span>
                    : <span className="text-muted">{deadlinePassed ? "Late" : "Not yet"}</span>;
                }
                const turn = got ? "Paid out" : isTurn ? "Gets this round's payout" : eta ? `Payout around ${eta.toLocaleDateString(undefined, { month: "short", day: "numeric" })}` : v.status === Status.Forming ? "Waiting to start" : "Waiting for their turn";
                return (
                  <li key={a} className={`grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-baseline gap-x-3 border-b border-sand py-3.5 last:border-0 ${isTurn ? "-mx-3 rounded-[var(--radius-control)] border-transparent bg-wash px-3" : ""}`}>
                    <span className={`num font-serif text-xl ${isTurn ? "text-clay-deep" : got ? "text-forest" : "text-olive"}`}>{i + 1}</span>
                    <div className="min-w-0">
                      <MemberName addr={a} label={nm} me={a === me} onSave={a === me ? undefined : (n) => setName(a, n)} />
                      <p className="text-sm text-muted">
                        <span className={isTurn ? "font-semibold text-clay-deep" : ""}>{turn}</span>
                        {mi?.m && mi.m.collateral === 0n && !mi.m.refunded && i < v.members.length - 1 && mi.m.received_payout && <> · deposit used</>}
                        {mi?.m && mi.m.debt > 0n && <> · owes {local(fromUnits(mi.m.debt))} from their payout</>}
                        {mi?.rep && (mi.rep.strikes > 0 || mi.rep.circles_completed > 0) && <> · past orbits: {mi.rep.circles_completed} completed, {mi.rep.strikes} missed {mi.rep.strikes === 1 ? "payment" : "payments"}</>}
                      </p>
                    </div>
                    <span className="text-sm font-semibold">{state}</span>
                  </li>
                );
              })}
            </ol>
            {v.status === Status.Forming && v.maxMembers > v.members.length && (
              <p className="num mt-3 text-sm text-muted">{v.maxMembers - v.members.length} {v.maxMembers - v.members.length === 1 ? "place" : "places"} left. New members join the end of the line.</p>
            )}
            {active && (v.covered.length > 0 || v.deferred.length > 0) && (
              <p className="mt-4 text-sm text-muted">
                {v.covered.length > 0 && <>Covered means they missed after their payout, so their deposit paid this round. </>}
                {v.deferred.length > 0 && <>Missed means they missed before their payout. It becomes an IOU taken out of their payout.</>}
              </p>
            )}
            <p className="mt-4 text-xs text-muted">Tap an address to give it a name. Names stay on this device.</p>
          </Section>

          {v.status !== Status.Forming && (
            <Section title="Terms">
              <Line k="Each payment" v={local(v.amount)} />
              <Line k="How often" v={durationLabel(v.roundSecs)} />
              {v.isMember && <Line k="Your deposit now" v={local(info[me]?.m ? fromUnits(info[me]!.m!.collateral) : v.deposit)} />}
              <Line k="Paid in" v="USDC on Stellar" />
            </Section>
          )}

          <Section title="Payment history" aside={<a className="tap text-forest underline decoration-forest/30 underline-offset-4" href={config.explorerAccount(config.orbitContractId)} target="_blank" rel="noreferrer">Contract ↗</a>}>
            {history == null && <p className="text-muted">Loading payments…</p>}
            {history?.length === 0 && <p className="text-muted">Nothing in the last seven days. The network only keeps about a week of history.</p>}
            <ul>
              {shown.map((h, i) => (
                <li key={h.hash + i} className="border-b border-sand last:border-0">
                  <a href={config.explorerTx(h.hash)} target="_blank" rel="noreferrer" className="group grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-3 text-[15px]">
                    <span className="group-hover:underline group-hover:decoration-forest/30 group-hover:underline-offset-4">{describe(h, name, local)}</span>
                    <time className="num text-[13px] text-muted">{new Date(h.at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</time>
                  </a>
                </li>
              ))}
            </ul>
            {history && history.length > 8 && (
              <button className="tap mt-4 text-sm text-forest underline decoration-forest/30 underline-offset-4" onClick={() => setAllHistory((x) => !x)}>
                {allHistory ? "Show recent only" : `Show all ${history.length} entries`}
              </button>
            )}
            <p className="mt-4 text-xs text-muted">Tap a line to see its public receipt on Stellar Expert.</p>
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
        <input autoFocus className="w-full border-b border-forest bg-transparent py-0.5 text-[15px] outline-none" value={val} onChange={(e) => setVal(e.target.value)} onBlur={() => setEdit(false)} placeholder="Name" />
      </form>
    );
  if (!onSave) return <p className="truncate font-semibold" title={addr}>{me ? "You" : label}</p>;
  return (
    <button className="block max-w-full truncate text-left font-semibold decoration-olive/50 underline-offset-4 hover:underline" title={`${addr}. Tap to add a name.`} onClick={() => setEdit(true)}>
      <span className="num">{label}</span>
    </button>
  );
}

function Invite({ invite, id, highlight }: { invite: string; id: number; highlight?: boolean }) {
  const toast = useToast();
  const share = async () => {
    const text = `Join my savings orbit. Code ORBIT-${id}: ${invite}`;
    if (navigator.share) {
      try { await navigator.share({ text, url: invite }); return; } catch {}
    }
    await navigator.clipboard.writeText(text);
    toast({ kind: "ok", text: "Invite copied. Paste it anywhere." });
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
