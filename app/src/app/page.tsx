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
  { t: "Agree the rules once.", d: "How much, how often, how many of you. Everyone sees the same terms before they join." },
  { t: "Everyone puts in.", d: "Each round, every member contributes the same amount. Nobody holds the money — the shared ledger does." },
  { t: "One person takes the pot.", d: "In the order you joined. Round after round, until everyone has had a turn." },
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
          <p className="text-[15px] font-semibold text-forest">One savings product, everywhere</p>
          <h1 className="t-display mt-5">
            People everywhere<br /><em className="font-normal">save together.</em>
          </h1>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-muted">
            Start an orbit with people you trust. Everyone puts in the same amount each round, and each round one member takes the pot — wherever they live, with nobody left holding the cash.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-5">
            <LinkButton href="/onboard">Start or join an orbit</LinkButton>
            <span className="text-sm text-muted">Sign in with your face or fingerprint.</span>
          </div>
        </div>
        <div className="relative">
          <Ring size={300} turning label="Illustration of an orbit with six members" seats={[
            { state: "received" }, { state: "received" }, { state: "receiving" }, { state: "paid" }, { state: "paid" }, { state: "waiting" },
          ]}>
            <p className="t-label">Round 3 of 6</p>
            <p className="num mt-2 font-serif text-4xl text-forest">$1,200</p>
            <p className="mt-1 text-xs text-muted">to Sam this Friday</p>
          </Ring>
          <p className="mt-4 text-center text-xs text-olive">Illustration. Six members, $200 each, shown in your own currency in the app.</p>
        </div>
      </section>

      {/* Where the idea comes from — background, not product vocabulary */}
      <section className="rule grid gap-4 py-12 md:grid-cols-[1fr_1.4fr] md:gap-10">
        <h2 className="t-section">Where it comes from</h2>
        <p className="text-[15px] leading-relaxed text-muted">
          People have saved this way for centuries, under many names — {TRADITIONS.map((t) => t.term).join(", ")}. Orbit is one global product built on that shared practice: the same rules, the same record and the same experience for every member, in any country.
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

      {/* Trust — the honest part */}
      <section className="rule grid gap-6 py-12 md:grid-cols-[1fr_1.4fr] md:gap-10 md:py-16">
        <h2 className="t-section text-[1.75rem] text-balance">What happens when someone doesn't pay</h2>
        <div className="space-y-6 text-[17px] leading-relaxed">
          <p>Everyone sets aside one contribution when they join. If a payment is missed, that money covers it, and the missed payment is written to the member's record — a record every future orbit can read.</p>
          <p className="text-muted">It covers one missed round per person, not unlimited ones. If someone misses twice, the orbit pauses and everyone can take back what's theirs. We'd rather tell you that now.</p>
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
