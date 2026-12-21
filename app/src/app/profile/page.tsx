"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { Button, Line, Note, Section, Select } from "@/components/ui";
import { useWallet } from "@/lib/wallet";
import { useToast } from "@/components/Toast";
import { explainError, getReputation, type Reputation } from "@/lib/orbit";
import { COUNTRIES, CURRENCIES, FX_AS_OF, SETTLEMENT, fx, type Currency } from "@/lib/fx";
import { useFx } from "@/components/Money";
import { config } from "@/lib/config";

export default function ProfilePage() {
  const { session, setCurrency, setCountry, logout } = useWallet();
  useFx();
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
            <button className="tap num mt-2 text-sm text-muted underline decoration-sand-deep underline-offset-4 hover:decoration-forest" onClick={() => navigator.clipboard.writeText(session.address).then(() => toast({ kind: "ok", text: "Address copied." }))}>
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
              {fx.live ? <>We convert using daily rates from {fx.asOf}.</> : <>We convert using fixed rates from {FX_AS_OF}, not live prices.</>} {session.currency !== "USD" && <>1 USD = {+CURRENCIES[session.currency].rate.toFixed(2)} {session.currency}. </>}You always pay in {SETTLEMENT.asset}. Changing this only changes how amounts are shown.
            </p>
          </Section>

          {session.mode === "passkey" && <Backup />}

          <Section title="Account">
            <Line k="Paid in" v={`${SETTLEMENT.asset} · ${SETTLEMENT.network}`} />
            <Line k="Sign-in" v={session.mode === "passkey" ? "Passkey on this device" : "Test key"} />
            <Line k="Network fees" v={session.mode === "passkey" ? "Paid by Orbit" : "Paid by you, in test XLM"} />
            <div className="mt-6 flex flex-wrap gap-6 text-[15px]">
              <a className="tap text-forest underline decoration-forest/30 underline-offset-4" href={config.explorerAccount(session.address)} target="_blank" rel="noreferrer">Wallet on Stellar Expert ↗</a>
              <button className="tap text-clay-deep underline decoration-clay/40 underline-offset-4" onClick={async () => { await logout(); router.replace("/"); }}>Sign out</button>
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

/** Backup passkey: a second passkey that can sign on its own, so losing one device doesn't lose the wallet. */
function Backup() {
  const { addBackupPasskey, listBackups, removeBackup } = useWallet();
  const toast = useToast();
  const [backups, setBackups] = useState<{ ruleId: number; credentialId: string; code: string }[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const load = useCallback(() => listBackups().then(setBackups).catch(() => setBackups([])), [listBackups]);
  useEffect(() => { load(); }, [load]);

  async function add() {
    setBusy("add");
    try {
      const { hash, code } = await addBackupPasskey();
      setFresh(code);
      await load();
      toast({ kind: "ok", text: "Backup passkey added. Save your recovery code.", hash });
    } catch (e) {
      toast({ kind: "err", text: explainError(e) });
    } finally {
      setBusy(null);
    }
  }
  async function remove(ruleId: number) {
    setBusy("remove");
    try {
      const { hash } = await removeBackup(ruleId);
      setFresh(null);
      await load();
      toast({ kind: "ok", text: "Backup passkey removed.", hash });
    } catch (e) {
      toast({ kind: "err", text: explainError(e) });
    } finally {
      setBusy(null);
    }
  }
  const code = fresh ?? backups?.[0]?.code ?? null;
  const download = (c: string) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([`Orbit recovery code\n\n${c}\n\nUse it at ${location.origin}/recover with your backup passkey.\nThis code can't move money on its own.\n`], { type: "text/plain" }));
    a.download = "orbit-recovery.txt";
    a.click();
  };

  return (
    <Section title="Backup passkey">
      {backups == null ? <p className="text-muted">Checking…</p> : backups.length === 0 ? (
        <>
          <p className="text-[15px] leading-relaxed text-charcoal">If you lose this device, you lose your wallet and the money in it. Orbit can't get it back for you. Add a backup passkey on another device or a security key.</p>
          <Button className="mt-5" size="sm" pending={busy === "add" && "Waiting for the network…"} onClick={add}>Add a backup passkey</Button>
          <p className="mt-3 text-xs text-muted">Your browser will ask where to save the new passkey. Pick a different device, like your phone or a security key. You'll then approve with your current passkey.</p>
        </>
      ) : (
        <>
          <p className="text-[15px] leading-relaxed text-charcoal">Your wallet has a backup passkey. Either passkey can sign on its own.</p>
          {code && (
            <div className="mt-5">
              <Note tone="clay" title="Your recovery code">
                On a new device you need this code and your backup passkey. Keep the code somewhere you can reach without this device, like email or a password manager. It can't move money on its own.
                <p className="num mt-3 break-all rounded-[var(--radius-control)] bg-ivory p-3 font-mono text-xs text-charcoal" data-testid="recovery-code">{code}</p>
                <div className="mt-3 flex flex-wrap gap-3">
                  <Button size="sm" tone="secondary" onClick={() => navigator.clipboard.writeText(code).then(() => toast({ kind: "ok", text: "Recovery code copied." }))}>Copy code</Button>
                  <Button size="sm" tone="quiet" onClick={() => download(code)}>Download</Button>
                </div>
              </Note>
            </div>
          )}
          <button className="tap mt-5 text-sm text-clay-deep underline decoration-clay/40 underline-offset-4" disabled={!!busy} onClick={() => remove(backups[0].ruleId)}>{busy === "remove" ? "Removing…" : "Remove backup passkey"}</button>
        </>
      )}
    </Section>
  );
}
