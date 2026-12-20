"use client";
import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/Logo";
import { Ring } from "@/components/Ring";
import { LinkButton } from "@/components/ui";
import { useWallet } from "@/lib/wallet";
import { TRADITIONS } from "@/lib/fx";

const STEPS = [
  { t: "Agree the amount.", d: "Pick how much each person pays, how often, and how many of you there are. Everyone sees this before they join." },
  { t: "Everyone pays in.", d: "Each round, every member pays the same amount. No one person holds the money. A smart contract does." },
  { t: "One person gets paid.", d: "Each round, one member gets the whole amount, in the order you joined. It ends when everyone has had a turn." },
];

export default function Landing() {
  const { session, ready } = useWallet();
  const router = useRouter();
  useEffect(() => {
    if (ready && session) router.replace("/home");
  }, [ready, session, router]);

  return (
    <div className="mx-auto max-w-[68rem] px-6 md:px-10">
      <header className="flex items-center justify-between py-5 md:py-7">
        <Logo />
        <Link href="/onboard?mode=signin" className="text-[15px] text-forest underline decoration-forest/30 underline-offset-4 hover:decoration-forest">Sign in</Link>
      </header>

      {/* Opening */}
      <section className="grid items-center gap-10 pb-16 pt-8 md:grid-cols-[1.15fr_1fr] md:pt-16">
        <div className="rise">
          <p className="text-[15px] font-semibold text-forest">Group savings</p>
          <h1 className="t-display mt-5">
            Save together with<br /><em className="font-normal">people you trust.</em>
          </h1>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-muted">
            Everyone pays the same amount each round, and one person gets the whole amount. Then the next person does, until everyone has had a turn. It works across countries, and nobody has to hold the cash.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-5">
            <LinkButton href="/onboard">Get started</LinkButton>
            <span className="text-sm text-muted">No password. You sign in with a passkey.</span>
          </div>
        </div>
        <div className="relative">
          <Ring size={300} turning label="Illustration of an orbit with six members" seats={[
            { state: "received" }, { state: "received" }, { state: "receiving" }, { state: "paid" }, { state: "paid" }, { state: "waiting" },
          ]}>
            <p className="t-label">Round 3 of 6</p>
            <p className="num mt-2 font-serif text-4xl text-forest">$1,200</p>
            <p className="mt-1 text-xs text-muted">goes to Sam on Friday</p>
          </Ring>
          <p className="mt-4 text-center text-xs text-olive">Example: six people paying $200 each.</p>
        </div>
      </section>

      {/* Where the idea comes from. Background only, not product vocabulary */}
      <section className="rule grid gap-4 py-12 md:grid-cols-[1fr_1.4fr] md:gap-10">
        <h2 className="t-section">Where it comes from</h2>
        <p className="text-[15px] leading-relaxed text-muted">
          People have saved like this for centuries. You might know it as {TRADITIONS.map((t) => t.term).join(", ")}, or something else. Orbit is the same idea, with the same rules for everyone wherever they live.
        </p>
      </section>

      {/* How it works */}
      <section className="rule grid gap-6 py-12 md:grid-cols-[1fr_1.4fr] md:gap-10 md:py-16">
        <h2 className="t-section">How an orbit works</h2>
        <dl>
          {STEPS.map((s) => (
            <div key={s.t} className="grid gap-1 border-b border-sand py-5 first:pt-0 last:border-0 sm:grid-cols-[14rem_1fr] sm:gap-6">
              <dt className="font-serif text-xl text-forest">{s.t}</dt>
              <dd className="leading-relaxed text-muted">{s.d}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* What happens when someone misses a payment */}
      <section className="rule grid gap-6 py-12 md:grid-cols-[1fr_1.4fr] md:gap-10 md:py-16">
        <h2 className="t-section text-[1.75rem] text-balance">What happens when someone doesn't pay</h2>
        <div className="space-y-6 text-[17px] leading-relaxed">
          <p>Everyone locks a deposit the size of one payment when they join. If someone misses a payment, their deposit pays it. The miss is also added to their history, which other orbits can see.</p>
          <p className="text-muted">A deposit only covers one missed payment. If someone misses again, payouts stop and everyone gets back what's left. We'd rather you know that up front.</p>
          <p className="text-muted">You don't need a crypto wallet, and we pay the network fees. You see amounts in your own currency, but the money is held in USDC, a digital dollar.</p>
        </div>
      </section>

      <footer className="rule flex flex-wrap items-center justify-between gap-4 py-8 text-sm text-muted">
        <span>Orbit runs on the Stellar test network. It uses test money, not real money.</span>
        <a className="text-forest underline decoration-forest/30 underline-offset-4" href="https://github.com/lawrxxx/orbit">Source</a>
      </footer>
    </div>
  );
}
