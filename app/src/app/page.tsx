"use client";
import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/Logo";
import { Ring } from "@/components/Ring";
import { LinkButton } from "@/components/ui";
import { useWallet } from "@/lib/wallet";
import { TRADITIONS } from "@/lib/fx";
import { IntroCards } from "@/components/IntroCards";


export default function Landing() {
  const { session, ready } = useWallet();
  const router = useRouter();
  useEffect(() => {
    if (ready && session) router.replace("/home");
  }, [ready, session, router]);

  return (
    <div className="mx-auto max-w-[68rem] overflow-x-clip px-6 md:px-10">
      <header className="flex items-center justify-between py-5 md:py-7">
        <Logo />
        <Link href="/onboard?mode=signin" className="tap text-[15px] text-forest underline decoration-forest/30 underline-offset-4 hover:decoration-forest">Sign in</Link>
      </header>

      {/* Opening */}
      <section className="grid items-center gap-10 pb-16 pt-8 md:grid-cols-[1.15fr_1fr] md:pt-16">
        <div className="rise min-w-0">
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
        <div className="relative min-w-0">
          <Ring size={300} turning label="Illustration of an orbit with six members" seats={[
            { state: "received" }, { state: "received" }, { state: "receiving" }, { state: "paid" }, { state: "paid" }, { state: "waiting" },
          ]}>
            <p className="t-label">Round 3 of 6</p>
            <p className="num mt-2 font-serif text-4xl text-forest">$1,200</p>
            <p className="mt-1 text-xs text-muted">goes to Sam on Friday</p>
          </Ring>
          <p className="mt-4 text-center text-xs text-muted">Example: six people paying $200 each.</p>
        </div>
      </section>

      {/* How it works, as cards */}
      <section className="rule py-12 md:py-16">
        <h2 className="t-section mb-8">How an orbit works</h2>
        <IntroCards />
      </section>

      {/* Where the idea comes from. Background only, not product vocabulary */}
      <section className="rule grid gap-4 py-12 md:grid-cols-[1fr_1.4fr] md:gap-10">
        <h2 className="t-section">Where it comes from</h2>
        <p className="text-[15px] leading-relaxed text-muted">
          People have saved like this for centuries. You might know it as {TRADITIONS.map((t) => t.term).join(", ")}, or something else. Orbit is the same idea, with the same rules for everyone wherever they live.
        </p>
      </section>

      <footer className="rule flex flex-wrap items-center justify-between gap-4 py-8 text-sm text-muted">
        <span>Orbit runs on the Stellar test network. It uses test money, not real money.</span>
        <span className="flex gap-6">
          <Link className="tap text-forest underline decoration-forest/30 underline-offset-4" href="/proof">Check the numbers</Link>
          <a className="tap text-forest underline decoration-forest/30 underline-offset-4" href="https://github.com/lawrxxx/orbit">Source</a>
        </span>
      </footer>
    </div>
  );
}
