"use client";
import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Fingerprint, ShieldCheck, Globe2, RefreshCw } from "lucide-react";
import { Logo } from "@/components/Logo";
import { useWallet } from "@/lib/wallet";
import { TERMS } from "@/lib/fx";

export default function Landing() {
  const { session, ready } = useWallet();
  const router = useRouter();
  useEffect(() => {
    if (ready && session) router.replace("/home");
  }, [ready, session, router]);

  return (
    <div className="mx-auto max-w-md px-6 pb-16">
      <header className="flex items-center justify-between py-5">
        <Logo />
        <Link href="/onboard?mode=signin" className="text-sm font-semibold text-muted">Sign in</Link>
      </header>

      <section className="pt-6">
        <div className="relative mx-auto mb-8 size-56">
          <div className="absolute inset-0 rounded-full border-2 border-dashed border-line orbit-spin" />
          <div className="absolute inset-10 rounded-full border border-line" />
          <div className="absolute inset-[76px] rounded-full bg-sun shadow-[0_0_60px_rgba(255,122,69,0.45)]" />
          {["🇳🇬", "🇲🇽", "🇮🇳", "🇵🇭", "🇬🇧", "🇯🇲"].map((f, i) => {
            const a = (i / 6) * Math.PI * 2;
            return (
              <span key={f} className="absolute flex size-11 items-center justify-center rounded-full bg-white text-xl shadow" style={{ left: `calc(50% + ${Math.cos(a) * 100}px - 22px)`, top: `calc(50% + ${Math.sin(a) * 100}px - 22px)` }}>
                {f}
              </span>
            );
          })}
        </div>
        <h1 className="font-display text-[2.6rem] leading-[1.05] font-bold">Your people.<br />One savings circle.</h1>
        <p className="mt-4 text-lg text-muted">
          The savings circle your family already runs — now trustless and cross-border. Everyone puts in the same amount each round; one person takes home the whole pot, until everyone has had a turn.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          {TERMS.slice(0, 8).map((t) => (
            <span key={t.term} className="pill bg-sand text-ink" title={t.region}>{t.term}</span>
          ))}
        </div>
        <Link href="/onboard" className="btn-sun mt-8 w-full text-lg">Start or join a circle</Link>
        <p className="mt-3 text-center text-xs text-muted">No app download. No seed phrase. Sign in with your face or fingerprint.</p>
      </section>

      <section className="mt-12 space-y-3">
        {[
          { icon: Fingerprint, t: "Passkey sign-in", d: "Your phone's Face ID or fingerprint is your wallet. Nothing to write down." },
          { icon: ShieldCheck, t: "Collateral keeps it fair", d: "Everyone locks one contribution up front. Miss a round and it covers you — and it's recorded." },
          { icon: RefreshCw, t: "Rules run themselves", d: "A smart contract holds the pot and pays the next person in line. No treasurer to chase." },
          { icon: Globe2, t: "Works across borders", d: "Lagos, London, Manila — contribute in digital dollars, see amounts in your own currency." },
        ].map(({ icon: Icon, t, d }) => (
          <div key={t} className="card flex gap-4 p-5">
            <Icon className="size-6 shrink-0 text-sun" />
            <div>
              <h3 className="font-semibold">{t}</h3>
              <p className="text-sm text-muted">{d}</p>
            </div>
          </div>
        ))}
      </section>

      <footer className="mt-12 text-center text-xs text-muted">
        Running on Stellar testnet with test USDC. Not real money.{" "}
        <a className="underline" href="https://github.com/lawrxxx/orbit">Source</a>
      </footer>
    </div>
  );
}
