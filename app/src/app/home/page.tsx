"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { Ring } from "@/components/Ring";
import { Button, LinkButton, Section } from "@/components/ui";
import { Money, useLocal } from "@/components/Money";
import { useWallet } from "@/lib/wallet";
import { useToast } from "@/components/Toast";
import { explainError, getRound, listCircles, usdcBalance, STATUS_LABEL, Status } from "@/lib/orbit";
import { lead, toView, seatsFor, relDay, type CircleView } from "@/lib/view";
import { useNames } from "@/lib/names";

const LIVE = [Status.Active, Status.Defaulted, Status.Completed, Status.Forming];

/** Most urgent first: your turn, payment due, active, then everything else. */
function priority(v: CircleView, me: string) {
  if (v.status === Status.Active && v.isMember && !v.iPaid && !v.deadlinePassed) return 0;
  if (v.status === Status.Active && v.recipient === me) return 1;
  if (v.status === Status.Active && v.canPayout) return 2;
  if (v.status === Status.Defaulted || v.status === Status.Completed) return 3;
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
      mine.map(async (c) => toView(c, c.status === Status.Active || c.status === Status.Defaulted ? await getRound(c.id, c.current_round) : null, session.address)),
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
      toast({ kind: "ok", text: `${r.amount} test USDC added to your wallet.`, hash: r.hash });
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
  const tradition = session?.tradition ?? "savings circle";

  return (
    <Shell>
      <p className="mt-4 text-muted">Good to see you, {session?.name || "friend"}.</p>

      {circles == null && <div className="mt-10 h-64 animate-pulse bg-sand/60" />}

      {top && <Lead v={top} me={me} local={local} name={name} />}

      {circles && !top && (
        <section className="rise mt-10">
          <h1 className="font-serif text-[2.4rem] font-medium leading-[1.05] tracking-[-0.02em] text-forest">Start your first {tradition}.</h1>
          <p className="mt-4 text-muted">Invite the people you already save with, or join theirs with a code.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <LinkButton href="/create">Start a {tradition}</LinkButton>
            <LinkButton href="/join" tone="secondary">Join with a code</LinkButton>
          </div>
          {balance === 0 && <p className="mt-6 text-sm text-muted">You'll need test dollars first — joining sets aside one contribution. Add some below.</p>}
        </section>
      )}

      <Section label="Wallet" aside={<button onClick={() => load()} className="text-forest">Refresh</button>}>
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="num font-serif text-[2rem] leading-none text-charcoal">{balance == null ? "—" : local(balance)}</p>
            <p className="num mt-1 text-sm text-muted">{balance == null ? "" : `${balance.toFixed(2)} USDC available`}</p>
          </div>
          <Button tone="secondary" onClick={faucet} pending={funding && "Adding…"}>Get test USDC</Button>
        </div>
      </Section>

      {rest.length > 0 && (
        <Section label="Also saving with">
          <ul>
            {rest.map((c) => <CircleRow key={c.id} v={c} me={me} local={local} name={name} />)}
          </ul>
        </Section>
      )}

      {top && (
        <div className="mt-8 flex gap-6 text-[15px]">
          <Link href="/create" className="text-forest underline decoration-forest/30 underline-offset-4">Start another</Link>
          <Link href="/join" className="text-forest underline decoration-forest/30 underline-offset-4">Join with a code</Link>
        </div>
      )}

      {past.length > 0 && (
        <Section label="Finished">
          <ul>{past.map((c) => <CircleRow key={c.id} v={c} me={me} local={local} name={name} />)}</ul>
        </Section>
      )}
    </Shell>
  );
}

function Lead({ v, me, local, name }: { v: CircleView; me: string; local: (n: number) => string; name: (a: string) => string }) {
  const l = lead(v, local, me, name);
  const due = v.status === Status.Active && v.isMember && !v.iPaid && !v.deadlinePassed;
  return (
    <section className="rise mt-8">
      <p className="eyebrow">{v.term} · {v.name}</p>
      <div className="mt-4 grid grid-cols-[1fr_auto] items-center gap-4">
        <div>
          <h1 className="font-serif text-[2.5rem] font-medium leading-[1.02] tracking-[-0.025em] text-forest">{l.title}</h1>
          <p className="mt-3 leading-relaxed text-muted">{l.detail}</p>
        </div>
        <Ring size={112} showLabels={false} seats={seatsFor(v, me)}>
          {v.status === Status.Active && <span className="num text-xs text-muted">{v.round + 1}/{v.totalRounds}</span>}
        </Ring>
      </div>
      <div className="mt-7 flex flex-wrap items-center gap-4">
        <LinkButton href={`/c/${v.id}`}>{due ? `Pay ${local(v.amount)}` : v.canPayout ? "Release the pot" : v.status === Status.Completed ? "Settle & return collateral" : v.status === Status.Defaulted ? "Settle the circle" : "Open circle"}</LinkButton>
        {due && v.deadline && <span className="text-sm text-muted">due {relDay(v.deadline)}</span>}
      </div>
    </section>
  );
}

function CircleRow({ v, me, local, name }: { v: CircleView; me: string; local: (n: number) => string; name: (a: string) => string }) {
  const l = lead(v, local, me, name);
  return (
    <li className="border-b border-sand last:border-0">
      <Link href={`/c/${v.id}`} className="flex items-center justify-between gap-4 py-4">
        <div className="min-w-0">
          <p className="truncate font-serif text-xl text-charcoal">{v.name}</p>
          <p className="mt-0.5 truncate text-sm text-muted"><span className="italic">{v.term}</span> · {l.title}</p>
        </div>
        <div className="shrink-0 text-right">
          <Money usdc={v.amount} sub={false} className="text-[15px]" />
          <p className="text-xs text-olive">{STATUS_LABEL[v.status]}</p>
        </div>
      </Link>
    </li>
  );
}
