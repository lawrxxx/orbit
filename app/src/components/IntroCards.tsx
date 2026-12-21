"use client";
import Link from "next/link";
import { useRef, useState, type ReactNode, type PointerEvent } from "react";
import { LinkButton } from "./ui";

// The landing page's explainer as a deck of cards. On phones and tablets, drag
// the top card away (left for next, right for back); the next card comes
// forward from the stack. On desktop the four cards sit side by side.

const CARDS: { t: string; d: ReactNode }[] = [
  { t: "Save together.", d: "Everyone pays the same amount each round. One person gets the payout, in the order you joined, until everyone has had a turn." },
  { t: "Nobody holds the cash.", d: "A contract on Stellar holds the money and pays it out. There's no organiser who can disappear with it." },
  {
    t: "No one can run off.",
    d: <>You lock a deposit for the rounds after your turn. If someone takes their payout and stops paying, their deposit pays for them. A member who always pays can&apos;t lose money. <Link href="/proof" className="tap text-ivory underline decoration-ivory/40 underline-offset-4">Check the numbers live</Link>.</>,
  },
  { t: "No seed phrase.", d: "Sign in with Face ID or your fingerprint. See amounts in your own currency. We pay the network fees, and the money is held in USDC, a digital dollar." },
];
const N = CARDS.length;
const SWIPE = 80; // px of drag that counts as a swipe

function Face({ i, last }: { i: number; last?: boolean }) {
  const c = CARDS[i];
  return (
    <>
      <p className="num font-serif text-lg text-clay">{i + 1} of {N}</p>
      <h3 className="mt-4 font-serif text-[1.875rem] leading-tight text-ivory">{c.t}</h3>
      <p className="mt-4 text-[17px] leading-relaxed text-ivory/80">{c.d}</p>
      {last && <LinkButton href="/onboard" tone="secondary" className="mt-8">Get started</LinkButton>}
    </>
  );
}

export function IntroCards() {
  const [at, setAt] = useState(0);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [leaving, setLeaving] = useState<0 | 1 | -1>(0); // direction the top card is flying
  const start = useRef<{ x: number; y: number; id: number; locked?: "x" | "y" } | null>(null);

  const go = (to: number) => {
    if (to < 0 || to >= N || to === at || leaving) return;
    const dir = to > at ? -1 : 1;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setAt(to); setDx(0); return; }
    setLeaving(dir);
    setTimeout(() => { setAt(to); setDx(0); setLeaving(0); }, 260);
  };

  const down = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest("a,button")) return;
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const move = (e: PointerEvent) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    const mx = e.clientX - s.x, my = e.clientY - s.y;
    if (!s.locked && Math.abs(mx) + Math.abs(my) > 8) {
      s.locked = Math.abs(mx) > Math.abs(my) ? "x" : "y";
      if (s.locked === "x") {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        setDragging(true);
      }
    }
    if (s.locked === "x") setDx(mx);
  };
  const up = () => {
    const s = start.current;
    start.current = null;
    setDragging(false);
    if (!s || s.locked !== "x") return;
    if (dx < -SWIPE && at < N - 1) go(at + 1);
    else if (dx > SWIPE && at > 0) go(at - 1);
    else setDx(0);
  };

  const topX = leaving ? leaving * 520 : dx;

  return (
    <div>
      {/* Deck: phones and tablets */}
      <div className="lg:hidden" onKeyDown={(e) => { if (e.key === "ArrowRight") go(at + 1); if (e.key === "ArrowLeft") go(at - 1); }}>
        <div className="relative mx-auto h-[29rem] min-[400px]:h-[25rem] max-w-[26rem] select-none" role="group" aria-roledescription="cards" aria-label={`How an orbit works, card ${at + 1} of ${N}`}>
          {CARDS.map((c, i) => {
            const depth = i - at;
            if (depth < 0 || depth > 2) return null;
            const top = depth === 0;
            const style = top
              ? { transform: `translateX(${topX}px) rotate(${topX / 22}deg)`, transition: dragging ? "none" : "transform 260ms var(--ease-calm), opacity 260ms", opacity: leaving ? 0 : 1, touchAction: "pan-y" as const }
              : { transform: `translateY(${depth * 14}px) scale(${1 - depth * 0.05})`, transition: "transform 260ms var(--ease-calm)" };
            return (
              <div key={c.t} aria-hidden={!top} style={{ ...style, zIndex: 10 - depth }}
                onPointerDown={top ? down : undefined} onPointerMove={top ? move : undefined} onPointerUp={top ? up : undefined} onPointerCancel={top ? up : undefined}
                className={`absolute inset-0 overflow-hidden rounded-2xl p-7 shadow-[0_18px_40px_-24px_rgba(24,61,50,0.6)] ${top ? "cursor-grab bg-forest active:cursor-grabbing" : depth === 1 ? "bg-forest-soft" : "bg-sand-deep"}`}>
                {top && <Face i={i} last={i === N - 1} />}
              </div>
            );
          })}
        </div>
        <div className="mt-8 flex items-center justify-center gap-3">
          {CARDS.map((c, i) => (
            <button key={c.t} type="button" onClick={() => go(i)} aria-label={`Show card ${i + 1}: ${c.t}`} aria-current={i === at ? "true" : undefined}
              className={`tap h-2 rounded-full transition-all ${i === at ? "w-6 bg-forest" : "w-2 bg-sand-deep"}`} />
          ))}
        </div>
        <p className="mt-3 text-center text-sm text-olive">{at < N - 1 ? "Swipe the card to see the next one." : "Swipe right to go back."}</p>
      </div>

      {/* Side by side: desktop */}
      <ol aria-label="How an orbit works" className="hidden gap-5 lg:grid lg:grid-cols-4">
        {CARDS.map((c, i) => (
          <li key={c.t} className="rounded-2xl bg-forest p-7"><Face i={i} /></li>
        ))}
      </ol>
    </div>
  );
}
