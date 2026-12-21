"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Logo } from "@/components/Logo";
import { Line, Note, Section } from "@/components/ui";
import { getCircleCount, getCircle, usdcBalance, STATUS_LABEL, Status, type Circle } from "@/lib/orbit";
import { config, fromUnits } from "@/lib/config";
import { formatUsdc } from "@/lib/fx";

// Public, read-only. Everything here is read from the contract and the USDC
// token contract when the page loads. Nothing is cached or typed in by hand.

type Facts = { circles: Circle[]; balance: number; at: Date };

const RUNS = [
  { k: "Script run: a missed payment becomes an IOU", h: "a71ab1317d67b7c0a91d55426e675cbe35de961e731c5d46deec63c3747f7308" },
  { k: "Script run: the IOU is repaid from the late member's payout", h: "635240fa593d8ec07ffe2909ea88ab1a7f2e97b26d556792399f3b0e957213e2" },
  { k: "Script run: close, everyone even, contract holds 0", h: "80e81057eb9294bc7282d6b5be0722d93f2cca0de3fe841e186c2bac07c73183" },
  { k: "Passkey run: member leaves before start", h: "b76651aac900c8cadc4e4a71a5a569f8a5eb520177ed1287d3f3e109b30dd30f" },
  { k: "Passkey run: fee-sponsored payment", h: "3f69f7aef54bbb1761d5b8e449593fb62a4cc3d8b5eef4ee8ecbaf9d3205f2f1" },
];

const link = "tap text-forest underline decoration-forest/30 underline-offset-4";

export default function ProofPage() {
  const [f, setF] = useState<Facts | null>(null);
  const [err, setErr] = useState(false);

  async function load() {
    setErr(false);
    try {
      const n = await getCircleCount();
      const ids = Array.from({ length: Math.min(n, 200) }, (_, i) => i + 1);
      const [circles, balance] = await Promise.all([
        Promise.all(ids.map(getCircle)).then((cs) => cs.filter((c): c is Circle => !!c)),
        usdcBalance(config.orbitContractId),
      ]);
      setF({ circles, balance, at: new Date() });
    } catch {
      setErr(true);
    }
  }
  useEffect(() => { load(); }, []);

  const held = f ? f.circles.reduce((s, c) => s + fromUnits(c.held), 0) : 0;
  const ok = f ? Math.abs(held - f.balance) < 1e-7 : false;
  const by = (s: Status) => f?.circles.filter((c) => c.status === s).length ?? 0;
  const payouts = f ? f.circles.reduce((s, c) => s + (c.status === Status.Active ? c.current_round : c.status === Status.Completed || c.status === Status.Closed ? c.members.length : 0), 0) : 0;
  const members = f ? f.circles.reduce((s, c) => s + c.members.length, 0) : 0;

  return (
    <main className="mx-auto max-w-[68rem] px-6 pb-16 md:px-10">
      <header className="flex items-center justify-between py-5 md:py-7">
        <Link href="/" aria-label="Orbit home" className="tap"><Logo /></Link>
        <span className="text-[15px] text-muted">Testnet</span>
      </header>

      <div className="max-w-[46rem]">
        <h1 className="t-title mt-6">Check the numbers yourself</h1>
        <p className="mt-4 text-[17px] leading-relaxed text-muted">
          This page reads the Orbit contract on the Stellar test network right now. Every orbit records how much USDC it holds. Added up, that must equal what the contract really holds. If it didn't, money would be missing or unaccounted for.
        </p>
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-2">
        <div>
          {err && <Note tone="clay" title="Couldn't read the network">Nothing was checked. <button className={link} onClick={load}>Try again</button></Note>}
          {!f && !err && <p className="text-muted">Reading the contract…</p>}
          {f && (
            <>
              <Note tone={ok ? "forest" : "clay"} title={ok ? "The books balance" : "The books don't balance"}>
                {ok
                  ? "What the orbits say they hold is exactly what the contract holds."
                  : "What the orbits say they hold is different from the contract's balance. Please report this."}
              </Note>
              <div className="mt-6">
                <Line k="Held, added up across orbits" v={<span className="num">{formatUsdc(held)}</span>} strong />
                <Line k="Contract's real USDC balance" v={<span className="num">{formatUsdc(f.balance)}</span>} strong />
                <Line k="Difference" v={<span className="num">{formatUsdc(Math.abs(held - f.balance))}</span>} />
              </div>
              <p className="mt-3 text-sm text-muted">Read at {f.at.toLocaleTimeString()}. <button className={link} onClick={load}>Read again</button></p>
            </>
          )}
        </div>

        {f && (
          <Section title="On the contract" className="lg:mt-0 lg:border-t-0 lg:pt-0">
            <Line k="Orbits" v={<span className="num">{f.circles.length}</span>} />
            {[Status.Forming, Status.Active, Status.Completed, Status.Closed, Status.Cancelled].map((s) => (
              <Line key={s} k={STATUS_LABEL[s]} v={<span className="num">{by(s)}</span>} />
            ))}
            <Line k="Seats filled" v={<span className="num">{members}</span>} />
            <Line k="Payouts sent" v={<span className="num">{payouts}</span>} />
          </Section>
        )}
      </div>

      <Section title="How this is checked" className="mt-12">
        <div className="max-w-[46rem] space-y-4 text-[15px] leading-relaxed text-muted">
          <p>The contract has no admin and no upgrade function. Nobody can move money except through its rules.</p>
          <p>Its tests check the same balance after every step of 200 random orbits, with members missing payments and accounts frozen. In every one, members who always paid ended exactly even, and the contract ended holding nothing.</p>
          <p>These checks are not an audit. Read the <a className={link} href="https://github.com/lawrxxx/orbit/blob/claude/eager-allen-nor8ai/SECURITY_AUDIT.md">security review</a> for what is and isn't covered.</p>
        </div>
        <div className="mt-6">
          <Line k="Orbit contract" v={<a className={link} href={config.explorerAccount(config.orbitContractId)} target="_blank" rel="noreferrer">{config.orbitContractId.slice(0, 8)}… ↗</a>} />
          <Line k="USDC token" v={<a className={link} href={config.explorerAccount(config.usdcSac)} target="_blank" rel="noreferrer">{config.usdcSac.slice(0, 8)}… ↗</a>} />
        </div>
      </Section>

      <Section title="Test runs on this contract">
        {RUNS.map((r) => (
          <Line key={r.h} k={r.k} v={<a className={link} href={config.explorerTx(r.h)} target="_blank" rel="noreferrer"><span className="whitespace-nowrap">{r.h.slice(0, 6)}… ↗</span></a>} />
        ))}
      </Section>
    </main>
  );
}
