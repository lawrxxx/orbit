"use client";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";

// The landing page's explainer. Swipe on phones (native scroll-snap, the next
// card peeks in), 2x2 on tablets, four across on desktop. Ruled panels, not boxes.

const CARDS: { t: string; d: ReactNode }[] = [
  { t: "Save together.", d: "Everyone pays the same amount each round. One person gets the whole pot, in the order you joined, until everyone has had a turn." },
  { t: "Nobody holds the cash.", d: "A contract on Stellar holds the money and pays it out. There's no organiser who can disappear with it." },
  {
    t: "No one can run off.",
    d: <>You lock a deposit for the rounds after your turn. If someone takes their payout and stops paying, their deposit pays for them. A member who always pays can't lose money. <Link href="/proof" className="tap text-forest underline decoration-forest/30 underline-offset-4">Check the numbers live</Link>.</>,
  },
  { t: "No seed phrase.", d: "Sign in with Face ID or your fingerprint. See amounts in your own currency. We pay the network fees, and the money is held in USDC, a digital dollar." },
];

export function IntroCards() {
  const row = useRef<HTMLOListElement>(null);
  const [at, setAt] = useState(0);

  const onScroll = () => {
    const el = row.current;
    if (!el) return;
    const w = (el.firstElementChild as HTMLElement | null)?.offsetWidth ?? el.clientWidth;
    setAt(Math.min(CARDS.length - 1, Math.round(el.scrollLeft / (w + 16))));
  };
  const go = (i: number) => {
    const el = row.current, card = el?.children[i] as HTMLElement | undefined;
    if (el && card) el.scrollTo({ left: card.offsetLeft - el.offsetLeft - 24, behavior: "smooth" });
  };

  return (
    <div>
      <ol ref={row} onScroll={onScroll} aria-label="How an orbit works"
        className="-mx-6 flex snap-x snap-mandatory scroll-px-6 gap-4 overflow-x-auto px-6 pb-2 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-2 md:gap-x-10 md:gap-y-12 md:overflow-visible md:px-0 lg:grid-cols-4 lg:gap-8 [&::-webkit-scrollbar]:hidden">
        {CARDS.map((c, i) => (
          <li key={c.t} aria-label={`${i + 1} of ${CARDS.length}`} className="w-[85%] shrink-0 snap-start border-t-2 border-forest pt-5 md:w-auto">
            <p className="num font-serif text-lg text-olive">{i + 1}</p>
            <h3 className="mt-3 font-serif text-[1.625rem] leading-tight text-forest">{c.t}</h3>
            <p className="mt-3 text-[17px] leading-relaxed text-muted md:text-base">{c.d}</p>
          </li>
        ))}
      </ol>
      <div className="mt-6 flex justify-center gap-3 md:hidden">
        {CARDS.map((c, i) => (
          <button key={c.t} type="button" onClick={() => go(i)} aria-label={`Show card ${i + 1}: ${c.t}`} aria-current={i === at ? "true" : undefined}
            className={`tap size-2 rounded-full transition-colors ${i === at ? "bg-forest" : "bg-sand-deep"}`} />
        ))}
      </div>
    </div>
  );
}
