"use client";
import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/Logo";
import { Ring } from "@/components/Ring";
import { LinkButton } from "@/components/ui";
import { useWallet } from "@/lib/wallet";
import { TERMS } from "@/lib/fx";

const STEPS = [
  { n: "01", t: "Agree the rules once.", d: "How much, how often, how many of you. Everyone sees the same terms before they join." },
  { n: "02", t: "Everyone puts in.", d: "Each round, every member contributes the same amount. Nobody holds the money — the shared ledger does." },
  { n: "03", t: "One person takes the pot.", d: "In the order you joined. Round after round, until everyone has had a turn." },
];

export default function Landing() {
  const { session, ready } = useWallet();
  const router = useRouter();
  useEffect(() => {
    if (ready && session) router.replace("/home");
  }, [ready, session, router]);

  return (
    <div className="mx-auto max-w-5xl px-6">
      <header className="flex items-center justify-between py-6">
        <Logo />
        <Link href="/onboard?mode=signin" className="text-[15px] text-forest">Sign in</Link>
      </header>

      {/* Opening */}
      <section className="grid items-center gap-10 pb-16 pt-8 md:grid-cols-[1.15fr_1fr] md:pt-16">
        <div className="rise">
          <p className="eyebrow">Savings circles, kept honest</p>
          <h1 className="mt-5 font-serif text-[3.2rem] font-medium leading-[0.98] tracking-[-0.03em] text-forest md:text-[4.6rem]">
            Your people.<br /><em className="font-normal">One savings circle.</em>
          </h1>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-muted">
            The circle your family already runs — the same amount, every round, one person takes the pot — now across borders, with nobody left holding the cash.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-5">
            <LinkButton href="/onboard">Start or join a circle</LinkButton>
            <span className="text-sm text-muted">Sign in with your face or fingerprint.</span>
          </div>
        </div>
        <div className="relative">
          <Ring size={300} turning showLabels={false} seats={[
            { state: "received" }, { state: "received" }, { state: "receiving" }, { state: "paid" }, { state: "paid" }, { state: "waiting" },
          ]}>
            <p className="eyebrow">Round 3 of 6</p>
            <p className="num mt-2 font-serif text-4xl text-forest">₦450,000</p>
            <p className="mt-1 text-xs text-muted">to Chiamaka this Friday</p>
          </Ring>
          <p className="mt-4 text-center text-xs text-olive">Illustration. Six members, ₦75,000 each.</p>
        </div>
      </section>

      {/* Traditions — language, not decoration */}
      <section className="rule py-8">
        <p className="text-[15px] leading-loose text-muted">
          {TERMS.map((t, i) => (
            <span key={t.term}>
              <span className="font-serif text-lg italic text-charcoal">{t.term}</span>
              <span className="text-olive"> · {t.region}</span>
              {i < TERMS.length - 1 && <span className="mx-3 text-sand-deep">/</span>}
            </span>
          ))}
        </p>
        <p className="mt-3 text-sm text-muted">Different names, the same promise. Orbit speaks the one your family uses.</p>
      </section>

      {/* How it works */}
      <section className="rule grid gap-10 py-14 md:grid-cols-3">
        {STEPS.map((s) => (
          <div key={s.n}>
            <p className="num font-serif text-2xl text-clay">{s.n}</p>
            <h3 className="mt-3 font-serif text-2xl font-medium tracking-[-0.01em] text-forest">{s.t}</h3>
            <p className="mt-2 leading-relaxed text-muted">{s.d}</p>
          </div>
        ))}
      </section>

      {/* Trust — the honest part */}
      <section className="rule grid gap-10 py-14 md:grid-cols-[1fr_1.4fr]">
        <h2 className="font-serif text-[2.2rem] font-medium leading-tight tracking-[-0.02em] text-forest">What happens when someone doesn't pay.</h2>
        <div className="space-y-6 text-[17px] leading-relaxed">
          <p>Everyone sets aside one contribution when they join. If a payment is missed, that money covers it, and the missed payment is written to the member's record — a record every future circle can read.</p>
          <p className="text-muted">It covers one missed round per person, not unlimited ones. If someone misses twice, the circle pauses and everyone can take back what's theirs. We'd rather tell you that now.</p>
          <p className="text-muted">You never need a crypto wallet or to buy anything to pay network fees. Amounts show in your own currency; the money itself is held in digital dollars (USDC).</p>
        </div>
      </section>

      <footer className="rule flex flex-wrap items-center justify-between gap-4 py-8 text-sm text-muted">
        <span>Orbit runs on the Stellar test network with test dollars. Not real money.</span>
        <a className="text-forest underline decoration-forest/30 underline-offset-4" href="https://github.com/lawrxxx/orbit">Source</a>
      </footer>
    </div>
  );
}
