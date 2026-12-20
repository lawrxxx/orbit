"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Plus, Ticket, Droplets, RefreshCcw } from "lucide-react";
import { Shell } from "@/components/Shell";
import { Money, useLocal } from "@/components/Money";
import { useWallet } from "@/lib/wallet";
import { useToast } from "@/components/Toast";
import { explainError, getRound, listCircles, usdcBalance, STATUS_LABEL, Status } from "@/lib/orbit";
import { headline, toView, relDay, type CircleView } from "@/lib/view";
import { useNames } from "@/lib/names";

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

  const live = circles?.filter((c) => [Status.Forming, Status.Active, Status.Defaulted, Status.Completed].includes(c.status)) ?? [];
  const past = circles?.filter((c) => [Status.Closed, Status.Cancelled].includes(c.status)) ?? [];
  const due = live.filter((c) => c.status === Status.Active && !c.iPaid && !c.deadlinePassed);

  return (
    <Shell>
      <p className="text-muted">Hi {session?.name || "there"} 👋</p>
      <section className="card mt-3 bg-ink p-6 text-cream">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm opacity-70">Wallet balance</p>
            <p className="mt-1 font-display text-4xl font-bold">{balance == null ? "…" : local(balance)}</p>
            <p className="mt-1 text-sm opacity-70">{balance == null ? "" : `${balance.toFixed(2)} USDC`}</p>
          </div>
          <button onClick={() => load()} aria-label="Refresh" className="rounded-full bg-white/10 p-2"><RefreshCcw className="size-4" /></button>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button onClick={faucet} disabled={funding} className="btn bg-white/10 py-3 text-sm text-cream hover:bg-white/20">
            <Droplets className="size-4" /> {funding ? "Sending…" : "Get test USDC"}
          </button>
          <Link href="/join" className="btn bg-white/10 py-3 text-sm text-cream hover:bg-white/20"><Ticket className="size-4" /> Join with code</Link>
        </div>
      </section>

      {due.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Upcoming payments</h2>
          <div className="space-y-2">
            {due.map((c) => (
              <Link key={c.id} href={`/c/${c.id}`} className="card flex items-center justify-between p-4">
                <div>
                  <p className="font-semibold">{c.name}</p>
                  <p className="text-sm text-muted">Round {c.round + 1} · due {c.deadline ? relDay(c.deadline) : ""}</p>
                </div>
                <Money usdc={c.amount} className="font-semibold" sub={false} />
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="mt-6">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Your circles</h2>
          <Link href="/create" className="text-sm font-semibold text-sun">+ New</Link>
        </div>
        {circles == null && <div className="card h-28 animate-pulse" />}
        {circles && live.length === 0 && (
          <div className="card p-6 text-center">
            <p className="font-semibold">No circles yet</p>
            <p className="mt-1 text-sm text-muted">Start one with family or friends, or join with an invite code.</p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Link href="/create" className="btn-sun py-3 text-sm"><Plus className="size-4" /> Start a circle</Link>
              <Link href="/join" className="btn-ghost py-3 text-sm">Join</Link>
            </div>
            {balance === 0 && <p className="mt-4 text-xs text-muted">Tip: tap “Get test USDC” first — joining locks one contribution as collateral.</p>}
          </div>
        )}
        <div className="space-y-3">
          {live.map((c) => (
            <CircleCard key={c.id} v={c} line={headline(c, local, session?.address, name)} />
          ))}
        </div>
        {past.length > 0 && (
          <>
            <h2 className="mb-2 mt-8 text-sm font-semibold uppercase tracking-wide text-muted">Past circles</h2>
            <div className="space-y-3 opacity-80">
              {past.map((c) => (
                <CircleCard key={c.id} v={c} line={headline(c, local, session?.address, name)} />
              ))}
            </div>
          </>
        )}
      </section>
    </Shell>
  );
}

function CircleCard({ v, line }: { v: CircleView; line: string }) {
  const progress = v.status === Status.Active ? (v.paid.length + v.covered.length) / v.totalRounds : 0;
  return (
    <Link href={`/c/${v.id}`} className="card block p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-sun">{v.term}</p>
          <p className="text-lg font-semibold">{v.name}</p>
        </div>
        <span className={`pill ${v.status === Status.Defaulted ? "bg-rose-soft text-rose" : v.status === Status.Active ? "bg-leaf-soft text-leaf" : "bg-sand text-muted"}`}>{STATUS_LABEL[v.status]}</span>
      </div>
      <p className="mt-2 text-sm">{line}</p>
      {v.status === Status.Active && (
        <>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-sand">
            <div className="h-full rounded-full bg-leaf transition-all" style={{ width: `${progress * 100}%` }} />
          </div>
          <p className="mt-2 text-xs text-muted">Round {v.round + 1} of {v.totalRounds} · pot <Money usdc={v.pot} sub={false} /></p>
        </>
      )}
    </Link>
  );
}
