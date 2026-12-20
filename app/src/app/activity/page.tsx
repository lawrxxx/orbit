"use client";
import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { Shell } from "@/components/Shell";
import { useLocal } from "@/components/Money";
import { useWallet } from "@/lib/wallet";
import { useNames } from "@/lib/names";
import { getHistory, type HistoryItem } from "@/lib/orbit";
import { describe } from "@/lib/describe";
import { config } from "@/lib/config";

export default function ActivityPage() {
  const { session } = useWallet();
  const { name } = useNames(session);
  const local = useLocal();
  const [items, setItems] = useState<HistoryItem[] | null>(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    if (!session) return;
    getHistory({ address: session.address }).then(setItems).catch(() => setErr(true));
  }, [session]);

  return (
    <Shell title="Activity">
      <h1 className="font-display text-3xl font-bold">Activity</h1>
      <p className="mt-1 text-sm text-muted">Every entry is a confirmed Stellar testnet transaction. Tap to verify it on Stellar Expert.</p>
      <div className="card mt-5 divide-y divide-line text-sm">
        {err && <p className="p-4 text-rose">Couldn't load events from the RPC.</p>}
        {!items && !err && <p className="p-4 text-muted">Loading…</p>}
        {items?.length === 0 && <p className="p-4 text-muted">No activity in the last ~7 days (RPC event retention window).</p>}
        {items?.map((h, i) => (
          <a key={h.hash + i} href={config.explorerTx(h.hash)} target="_blank" rel="noreferrer" className="flex items-center gap-3 p-4">
            <div className="flex-1">
              <p>{describe(h, name, local)}</p>
              <p className="text-xs text-muted">{new Date(h.at).toLocaleString()} · circle #{h.circleId} · {h.hash.slice(0, 10)}…</p>
            </div>
            <ExternalLink className="size-4 text-muted" />
          </a>
        ))}
      </div>
    </Shell>
  );
}
