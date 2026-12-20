"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { Button, Choices, Line, Monogram, Section } from "@/components/ui";
import { useWallet } from "@/lib/wallet";
import { useToast } from "@/components/Toast";
import { getReputation, type Reputation } from "@/lib/orbit";
import { COUNTRIES, CURRENCIES, FX_AS_OF, SETTLEMENT, type Currency } from "@/lib/fx";
import { config } from "@/lib/config";

export default function ProfilePage() {
  const { session, setCurrency, setCountry, logout } = useWallet();
  const toast = useToast();
  const router = useRouter();
  const [rep, setRep] = useState<Reputation | null>(null);
  const [lookup, setLookup] = useState("");
  const [other, setOther] = useState<{ addr: string; rep: Reputation } | null>(null);

  useEffect(() => {
    if (session) getReputation(session.address).then(setRep).catch(() => {});
  }, [session]);
  if (!session) return <Shell>{null}</Shell>;

  return (
    <Shell>
      <header className="mt-6 flex items-center gap-4">
        <Monogram text={session.name || "Me"} me size={52} />
        <div className="min-w-0">
          <h1 className="font-serif text-[2rem] font-medium leading-none tracking-[-0.02em] text-forest">{session.name || "Orbit member"}</h1>
          <button className="num mt-2 truncate text-sm text-muted" onClick={() => navigator.clipboard.writeText(session.address).then(() => toast({ kind: "ok", text: "Address copied." }))}>
            {session.address.slice(0, 6)}…{session.address.slice(-6)} · copy
          </button>
        </div>
      </header>

      <Section label="Orbit reputation">
        <p className="mb-5 max-w-sm leading-relaxed text-muted">Kept on the shared ledger against your address. Every orbit reads the same record, and only orbits themselves can add to it.</p>
        <Record rep={rep} />
      </Section>

      <Section label="Look up a member's record">
        <form className="flex items-end gap-4" onSubmit={async (e) => { e.preventDefault(); try { setOther({ addr: lookup.trim(), rep: await getReputation(lookup.trim()) }); } catch { toast({ kind: "err", text: "That isn't a valid Stellar address." }); } }}>
          <input className="field num text-base" placeholder="G… or C… address" value={lookup} onChange={(e) => setLookup(e.target.value)} />
          <Button tone="secondary">Look up</Button>
        </form>
        {other && <div className="mt-5"><p className="num mb-2 text-sm text-muted">{other.addr.slice(0, 6)}…{other.addr.slice(-6)}</p><Record rep={other.rep} /></div>}
      </Section>

      <Section label="Country">
        <Choices label="Country" value={session.country ?? "XX"} onChange={setCountry}
          options={COUNTRIES.map((c) => ({ value: c.code, label: c.name }))} />
      </Section>

      <Section label="Show amounts in">
        <Choices label="Display currency" value={session.currency} onChange={setCurrency}
          options={(Object.keys(CURRENCIES) as Currency[]).map((c) => ({ value: c, label: <span className="num">{c}</span> }))} />
        <p className="mt-4 text-sm leading-relaxed text-muted">
          Fixed reference rates from {FX_AS_OF}, not live prices: 1 USD = {(Object.keys(CURRENCIES) as Currency[]).filter((c) => c !== "USD").map((c) => `${CURRENCIES[c].rate} ${c}`).join(" · ")}. Every payment settles in {SETTLEMENT.asset}; the display currency never changes what you pay.
        </p>
      </Section>

      <Section label="Account">
        <Line k="Settlement asset" v={`${SETTLEMENT.asset} · ${SETTLEMENT.network}`} />
        <Line k="Sign-in" v={session.mode === "passkey" ? "Passkey on this device" : "Test key (advanced)"} />
        <Line k="Network fees" v={session.mode === "passkey" ? "Covered by Orbit" : "Paid from test XLM"} />
        <div className="mt-6 flex flex-wrap gap-6 text-[15px]">
          <a className="text-forest underline decoration-forest/30 underline-offset-4" href={config.explorerAccount(session.address)} target="_blank" rel="noreferrer">Wallet on Stellar Expert ↗</a>
          <button className="text-clay-deep underline decoration-clay/40 underline-offset-4" onClick={async () => { await logout(); router.replace("/"); }}>Sign out</button>
        </div>
        {session.mode === "testkey" && <p className="mt-3 text-xs text-muted">Signing out of a test key deletes it from this browser.</p>}
      </Section>
    </Shell>
  );
}

/** A record, not a score: plain counts with what they mean. */
function Record({ rep }: { rep: Reputation | null }) {
  const n = (x?: number) => (x == null ? "—" : x);
  return (
    <div>
      <Line k="Orbits completed" v={n(rep?.circles_completed)} strong />
      <Line k="Contributions paid on time" v={n(rep?.rounds_on_time)} />
      <Line k={<span>Missed payments <span className="text-xs text-olive">(covered by set-aside or not)</span></span>} v={<span className={rep && rep.strikes > 0 ? "text-clay-deep" : ""}>{n(rep?.strikes)}</span>} />
      <Line k="Orbits joined" v={n(rep?.circles_joined)} />
    </div>
  );
}
