"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { Button, LinkButton } from "@/components/ui";
import { Money, useLocal } from "@/components/Money";
import { useWallet } from "@/lib/wallet";
import { useToast } from "@/components/Toast";
import { explainError, getRound, listCircles, usdcBalance, STATUS_LABEL, Status } from "@/lib/orbit";
import { durationLabel, lead, toView, relDay, type CircleView } from "@/lib/view";
import { useNames } from "@/lib/names";

const LIVE = [Status.Active, Status.Completed, Status.Forming];

/** Most urgent first: your turn, payment due, active, then everything else. */
function priority(v: CircleView, me: string) {
  if (v.status === Status.Active && v.isMember && !v.iPaid && !v.deadlinePassed) return 0;
  if (v.status === Status.Active && v.recipient === me) return 1;
  if (v.status === Status.Active && v.canPayout) return 2;
  if (v.status === Status.Completed) return 3;
  if (v.status === Status.Active) return 4;
  return 5;
}

export default function HomePage() {
  const { session, requestUsdc } = useWallet();
  const toast = useToast();
  const local = useLocal();
  const { name } = useNames(session);
  const [balance, setBalance] = useState<number | null>(null);
  const [circles, setCircles] = useState<CircleView[] | null>(null);
  const [funding, setFunding] = useState(false);

  const load = useCallback(async () => {
    if (!session) return;
    usdcBalance(session.address).then(setBalance).catch(() => setBalance(0));
    const all = await listCircles();
    const mine = all.filter((c) => (c.members as string[]).includes(session.address));
    const views = await Promise.all(
      mine.map(async (c) => toView(c, c.status === Status.Active ? await getRound(c.id, c.current_round) : null, session.address)),
    );
    setCircles(views);
  }, [session]);

  useEffect(() => {
    load().catch(() => setCircles([]));
  }, [load]);

  async function faucet() {
    setFunding(true);
    try {
      const r = await requestUsdc();
      toast({ kind: "ok", text: `Added ${r.amount} test USDC to your wallet.`, hash: r.hash });
      load();
    } catch (e) {
      toast({ kind: "err", text: explainError(e) });
    } finally {
      setFunding(false);
    }
  }

  const me = session?.address ?? "";
  const live = (circles ?? []).filter((c) => LIVE.includes(c.status)).sort((a, b) => priority(a, me) - priority(b, me));
  const past = (circles ?? []).filter((c) => !LIVE.includes(c.status));
  const [top, ...rest] = live;

  return (
    <Shell>
      <p className="mt-4 text-muted">Hi, {session?.name || "there"}.</p>
      <div className="lg:grid lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-20">
        <div>
          {circles == null && <div className="mt-8 h-56 animate-pulse bg-sand/60" />}
          {top && <Lead v={top} me={me} local={local} name={name} />}
          {circles && !top && (
            <section className="rise mt-6">
              <h1 className="t-title">Start your first orbit.</h1>
              <p className="mt-4 max-w-[46ch] text-lg leading-relaxed text-muted">Save with people you trust. Start one and invite them, or join one with a code someone sent you.</p>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
                <LinkButton href="/create">Start an orbit</LinkButton>
                <LinkButton href="/join" tone="quiet">Join with a code</LinkButton>
              </div>
              {balance === 0 && <p className="mt-6 max-w-[46ch] text-sm text-muted">You'll need some test USDC first. Joining locks a deposit for the rounds left after your turn. The last person in line locks nothing.</p>}
            </section>
          )}
        </div>

        <aside className="lg:pt-6">
          <section className="mt-12 border-t border-sand-deep pt-6 lg:mt-0 lg:border-t-0 lg:pt-0">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="t-label">Money available</h2>
              <button onClick={() => load()} className="tap text-sm text-forest underline decoration-forest/30 underline-offset-4">Refresh</button>
            </div>
            <p className="t-figure mt-3">{balance == null ? "…" : local(balance)}</p>
            <p className="num mt-1.5 text-sm text-muted">{balance == null ? " " : `${balance.toFixed(2)} USDC on Stellar testnet`}</p>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Button tone="secondary" size="sm" onClick={faucet} pending={funding && "Adding…"}>Add test USDC</Button>
              {!!balance && <Link href="/send" className="tap text-sm text-forest underline decoration-forest/30 underline-offset-4">Send USDC</Link>}
            </div>
          </section>

          {rest.length > 0 && (
            <section className="mt-12 border-t border-sand-deep pt-6">
              <h2 className="t-section">Your other orbits</h2>
              <ul className="mt-2">{rest.map((c) => <CircleRow key={c.id} v={c} me={me} local={local} name={name} />)}</ul>
            </section>
          )}

          {top && (
            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-[15px]">
              <Link href="/create" className="tap text-forest underline decoration-forest/30 underline-offset-4">Start an orbit</Link>
              <Link href="/join" className="tap text-forest underline decoration-forest/30 underline-offset-4">Join with a code</Link>
            </div>
          )}

          {past.length > 0 && (
            <section className="mt-12 border-t border-sand-deep pt-6">
              <h2 className="t-section">Past orbits</h2>
              <ul className="mt-2">{past.map((c) => <CircleRow key={c.id} v={c} me={me} local={local} name={name} />)}</ul>
            </section>
          )}
        </aside>
      </div>
    </Shell>
  );
}

function Lead({ v, me, local, name }: { v: CircleView; me: string; local: (n: number) => string; name: (a: string) => string }) {
  const l = lead(v, local, me, name);
  const due = v.status === Status.Active && v.isMember && !v.iPaid && !v.deadlinePassed;
  const active = v.status === Status.Active;
  const myTurnRound = v.myPosition >= 0 ? v.myPosition + 1 : null;
  return (
    <section className="rise mt-6">
      <p className="text-[15px] font-semibold text-forest">{v.name}</p>
      <h1 className="t-title mt-2">{l.title}</h1>
      <p className="mt-3 max-w-[46ch] text-lg leading-relaxed text-muted">{l.detail}</p>

      {v.status === Status.Forming && (
        <dl className="num mt-8 grid grid-cols-2 gap-x-4 gap-y-5 border-y border-sand-deep py-5 sm:grid-cols-3">
          <div><dt className="t-label">Joined</dt><dd className="mt-1 font-serif text-[1.6rem] leading-none">{v.members.length} <span className="text-base text-muted">of {v.maxMembers}</span></dd></div>
          <div><dt className="t-label">Each pays</dt><dd className="mt-1 font-serif text-[1.6rem] leading-none">{local(v.amount)}</dd><dd className="mt-1 text-xs text-muted">{durationLabel(v.roundSecs)}</dd></div>
          <div><dt className="t-label">Payout</dt><dd className="mt-1 font-serif text-[1.6rem] leading-none">{local(v.amount * v.maxMembers)}</dd></div>
        </dl>
      )}
      {active && (
        <dl className="num mt-8 grid grid-cols-2 gap-y-5 border-y border-sand-deep py-5 sm:grid-cols-3">
          <div><dt className="t-label">You pay</dt><dd className="mt-1 font-serif text-[1.6rem] leading-none">{local(v.amount)}</dd><dd className="mt-1 text-xs text-muted">{durationLabel(v.roundSecs)}</dd></div>
          <div><dt className="t-label">Round</dt><dd className="mt-1 font-serif text-[1.6rem] leading-none">{v.round + 1} <span className="text-base text-muted">of {v.totalRounds}</span></dd><dd className="mt-1 text-xs text-muted">{local(v.pot)} to {v.members[v.round] === me ? "you" : name(v.members[v.round])}</dd></div>
          {myTurnRound && <div><dt className="t-label">Your payout</dt><dd className="mt-1 font-serif text-[1.6rem] leading-none">{local(v.pot)}</dd><dd className="mt-1 text-xs text-muted">{myTurnRound <= v.round ? "received" : myTurnRound === v.round + 1 ? "this round" : `round ${myTurnRound}`}</dd></div>}
        </dl>
      )}

      <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
        <LinkButton href={`/c/${v.id}`}>{due ? `Pay ${local(v.amount)}` : v.canPayout ? "Send the payout" : v.status === Status.Completed ? "Close and return deposits" : "Open orbit"}</LinkButton>
        {due && v.deadline && <span className="text-sm text-muted">due {relDay(v.deadline)}</span>}
        {due && <Link href={`/c/${v.id}`} className="tap text-sm text-forest underline decoration-forest/30 underline-offset-4">View orbit</Link>}
      </div>
    </section>
  );
}

function CircleRow({ v, me, local, name }: { v: CircleView; me: string; local: (n: number) => string; name: (a: string) => string }) {
  const l = lead(v, local, me, name);
  return (
    <li className="border-b border-sand last:border-0">
      <Link href={`/c/${v.id}`} className="group grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 py-3.5">
        <div className="min-w-0">
          <p className="truncate font-semibold text-charcoal group-hover:text-forest">{v.name}</p>
          <p className="mt-0.5 truncate text-sm text-muted">{l.title}</p>
        </div>
        <div className="text-right">
          <Money usdc={v.amount} sub={false} className="text-[15px]" />
          <p className="text-xs text-muted">{STATUS_LABEL[v.status]}</p>
        </div>
      </Link>
    </li>
  );
}
