"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { Button, Line, Section, Select } from "@/components/ui";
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

  const summary = !rep ? "Loading your history…"
    : rep.circles_joined === 0 ? "No orbits yet. Your history starts with the first one you join."
    : `${rep.circles_joined} orbit${rep.circles_joined === 1 ? "" : "s"} joined, ${rep.circles_completed} completed. ${rep.rounds_on_time} contribution${rep.rounds_on_time === 1 ? "" : "s"} paid on time${rep.strikes ? `, ${rep.strikes} missed` : ", none missed"}.`;

  return (
    <Shell>
      <header className="mt-4">
            <h1 className="t-title">{session.name || "Orbit member"}</h1>
            <button className="num mt-2 text-sm text-muted underline decoration-sand-deep underline-offset-4 hover:decoration-forest" onClick={() => navigator.clipboard.writeText(session.address).then(() => toast({ kind: "ok", text: "Address copied." }))}>
              {session.address.slice(0, 6)}…{session.address.slice(-6)} · Copy address
            </button>
          </header>
      <div className="lg:grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-20">
        <div>

          <Section title="Your savings history">
            <p className="max-w-[52ch] text-lg leading-relaxed text-charcoal">{summary}</p>
            <p className="mt-2 max-w-[52ch] text-sm leading-relaxed text-muted">This is stored on the blockchain against your address, and other members can see it. Only the Orbit contract can add to it, so nobody can edit it by hand.</p>
            <div className="mt-6"><Record rep={rep} /></div>
          </Section>

          <Section title="Check someone's history">
            <form className="flex items-end gap-4" onSubmit={async (e) => { e.preventDefault(); try { setOther({ addr: lookup.trim(), rep: await getReputation(lookup.trim()) }); } catch { toast({ kind: "err", text: "That isn't a valid Stellar address. It should start with G or C." }); } }}>
              <label className="min-w-0 flex-1">
                <span className="t-label">Their Stellar address</span>
                <input className="field num text-base" placeholder="G… or C…" value={lookup} onChange={(e) => setLookup(e.target.value)} />
              </label>
              <Button tone="secondary" size="sm" disabled={!lookup.trim()}>Check</Button>
            </form>
            {other && <div className="mt-6"><p className="num mb-1 text-sm text-muted">{other.addr.slice(0, 6)}…{other.addr.slice(-6)}</p><Record rep={other.rep} /></div>}
          </Section>
        </div>

        <aside>
          <Section title="Settings">
            <div className="space-y-6">
              <Select label="Country" value={session.country ?? "XX"} onChange={setCountry}>
                {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
              </Select>
              <Select label="Show amounts in" value={session.currency} onChange={(c) => setCurrency(c as Currency)}>
                {(Object.keys(CURRENCIES) as Currency[]).map((c) => <option key={c} value={c}>{c}, {CURRENCIES[c].label}</option>)}
              </Select>
            </div>
            <p className="num mt-4 text-sm leading-relaxed text-muted">
              We convert using fixed rates from {FX_AS_OF}, not live prices. {session.currency !== "USD" && <>1 USD = {CURRENCIES[session.currency].rate} {session.currency}. </>}You always pay in {SETTLEMENT.asset}. Changing this only changes how amounts are shown.
            </p>
          </Section>

          <Section title="Account">
            <Line k="Paid in" v={`${SETTLEMENT.asset} · ${SETTLEMENT.network}`} />
            <Line k="Sign-in" v={session.mode === "passkey" ? "Passkey on this device" : "Test key"} />
            <Line k="Network fees" v={session.mode === "passkey" ? "Paid by Orbit" : "Paid by you, in test XLM"} />
            <div className="mt-6 flex flex-wrap gap-6 text-[15px]">
              <a className="text-forest underline decoration-forest/30 underline-offset-4" href={config.explorerAccount(session.address)} target="_blank" rel="noreferrer">Wallet on Stellar Expert ↗</a>
              <button className="text-clay-deep underline decoration-clay/40 underline-offset-4" onClick={async () => { await logout(); router.replace("/"); }}>Sign out</button>
            </div>
            {session.mode === "testkey" && <p className="mt-3 text-xs text-muted">Signing out deletes this test key from the browser. You can't get it back.</p>}
          </Section>
        </aside>
      </div>
    </Shell>
  );
}

/** A record, not a score: plain counts with what they mean. */
function Record({ rep }: { rep: Reputation | null }) {
  const n = (x?: number) => (x == null ? "…" : x);
  return (
    <div>
      <Line k="Orbits finished" v={n(rep?.circles_completed)} strong />
      <Line k="Payments made on time" v={n(rep?.rounds_on_time)} />
      <Line k="Missed payments" v={<span className={rep && rep.strikes > 0 ? "text-clay-deep" : ""}>{n(rep?.strikes)}</span>} />
      <Line k="Orbits joined" v={n(rep?.circles_joined)} />
    </div>
  );
}
