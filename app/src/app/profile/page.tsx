"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, ExternalLink, LogOut, Fingerprint, KeyRound } from "lucide-react";
import { Shell } from "@/components/Shell";
import { Avatar } from "@/components/Avatar";
import { useWallet } from "@/lib/wallet";
import { useToast } from "@/components/Toast";
import { getReputation, type Reputation } from "@/lib/orbit";
import { CURRENCIES, FX_AS_OF, FX_SOURCE, type Currency } from "@/lib/fx";
import { config } from "@/lib/config";

export default function ProfilePage() {
  const { session, setCurrency, logout } = useWallet();
  const toast = useToast();
  const router = useRouter();
  const [rep, setRep] = useState<Reputation | null>(null);
  const [lookup, setLookup] = useState("");
  const [other, setOther] = useState<Reputation | null>(null);

  useEffect(() => {
    if (session) getReputation(session.address).then(setRep).catch(() => {});
  }, [session]);
  if (!session) return <Shell>{null}</Shell>;

  return (
    <Shell title="Profile">
      <section className="card flex items-center gap-4 p-5">
        <Avatar address={session.address} label={session.name || "Me"} size={52} />
        <div className="min-w-0">
          <p className="text-lg font-semibold">{session.name || "Orbit member"}</p>
          <p className="flex items-center gap-1 text-xs text-muted">
            {session.mode === "passkey" ? <><Fingerprint className="size-3" /> Passkey smart wallet · fees sponsored</> : <><KeyRound className="size-3" /> Test key (advanced)</>}
          </p>
          <button className="mt-1 flex items-center gap-1 truncate font-mono text-xs" onClick={() => navigator.clipboard.writeText(session.address).then(() => toast({ kind: "ok", text: "Address copied." }))}>
            {session.address.slice(0, 10)}…{session.address.slice(-6)} <Copy className="size-3" />
          </button>
        </div>
      </section>

      <section className="mt-6">
        <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-muted">Your Orbit record</h2>
        <p className="mb-3 text-sm text-muted">Stored on-chain against your address. Every Orbit circle reads and updates the same record — only the contract can change it.</p>
        <RepGrid rep={rep} />
      </section>

      <section className="mt-6">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Check someone's record</h2>
        <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); try { setOther(await getReputation(lookup.trim())); } catch { toast({ kind: "err", text: "Not a valid Stellar address." }); } }}>
          <input className="input" placeholder="G… or C… address" value={lookup} onChange={(e) => setLookup(e.target.value)} />
          <button className="btn-ghost">Look up</button>
        </form>
        {other && <div className="mt-3"><RepGrid rep={other} /></div>}
      </section>

      <section className="mt-6">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Display currency</h2>
        <div className="grid grid-cols-4 gap-2">
          {(Object.keys(CURRENCIES) as Currency[]).map((c) => (
            <button key={c} onClick={() => setCurrency(c)} className={`rounded-2xl border px-2 py-3 text-sm font-semibold ${session.currency === c ? "border-ink bg-ink text-cream" : "border-line bg-white"}`}>
              {CURRENCIES[c].flag} {c}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">Local amounts use {FX_SOURCE} as of {FX_AS_OF}: 1 USD = {(Object.keys(CURRENCIES) as Currency[]).filter((c) => c !== "USD").map((c) => `${CURRENCIES[c].rate} ${c}`).join(", ")}. All payments settle in USDC.</p>
      </section>

      <section className="mt-6 space-y-2">
        <a className="btn-ghost w-full" href={config.explorerAccount(session.address)} target="_blank" rel="noreferrer">View wallet on Stellar Expert <ExternalLink className="size-4" /></a>
        <button className="btn-ghost w-full text-rose" onClick={async () => { await logout(); router.replace("/"); }}><LogOut className="size-4" /> Sign out</button>
        {session.mode === "testkey" && <p className="text-xs text-muted">Signing out of a test key account deletes its key from this browser.</p>}
      </section>
    </Shell>
  );
}

function RepGrid({ rep }: { rep: Reputation | null }) {
  const items = [
    { k: "Circles completed", v: rep?.circles_completed },
    { k: "Rounds paid on time", v: rep?.rounds_on_time },
    { k: "Missed payments (strikes)", v: rep?.strikes, bad: true },
    { k: "Circles joined", v: rep?.circles_joined },
  ];
  return (
    <div className="grid grid-cols-2 gap-2">
      {items.map((i) => (
        <div key={i.k} className="card p-4">
          <p className={`font-display text-3xl font-bold ${i.bad && (i.v ?? 0) > 0 ? "text-rose" : ""}`}>{i.v ?? "…"}</p>
          <p className="text-xs text-muted">{i.k}</p>
        </div>
      ))}
    </div>
  );
}
