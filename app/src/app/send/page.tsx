"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { StrKey } from "@stellar/stellar-sdk";
import { Shell } from "@/components/Shell";
import { Button, Line, Note } from "@/components/ui";
import { useLocal } from "@/components/Money";
import { useToast } from "@/components/Toast";
import { useWallet } from "@/lib/wallet";
import { explainError, usdcBalance } from "@/lib/orbit";
import { toUnits } from "@/lib/config";

/** USDC token errors use their own numbers, so don't read them as Orbit errors. */
function sendError(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/trustline|#13\b/i.test(m)) return "That address can't receive USDC yet. It needs to add USDC first. No money moved.";
  if (/balance/i.test(m)) return "You don't have enough USDC for this. No money moved.";
  if (/Error\(Contract, #\d+\)/.test(m)) return "The USDC token rejected this transfer. No money moved.";
  return explainError(e);
}

export default function SendPage() {
  const { session, ready, sendUsdc } = useWallet();
  const local = useLocal();
  const toast = useToast();
  const router = useRouter();
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  const [balance, setBalance] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    if (session) usdcBalance(session.address).then(setBalance).catch(() => setBalance(null));
  }, [session]);
  useEffect(() => {
    if (ready && !session) router.replace("/onboard");
    load();
  }, [ready, session, router, load]);
  if (!session) return <Shell width="narrow">{null}</Shell>;

  const addr = to.trim();
  const amt = Number(amount) || 0;
  const validAddr = StrKey.isValidEd25519PublicKey(addr) || StrKey.isValidContract(addr);
  const self = addr === session.address;
  const tooMuch = balance != null && amt > balance;
  const addrError = addr && !validAddr ? "That isn't a Stellar address. It starts with G or C and is 56 characters long." : self ? "That's your own wallet." : null;
  const ok = validAddr && !self && amt > 0 && !tooMuch && balance != null;

  async function send() {
    setBusy(true);
    try {
      const { hash } = await sendUsdc(addr, toUnits(amt));
      load(); // re-read the real balance before saying anything changed
      setAmount("");
      setTo("");
      toast({ kind: "ok", text: `Sent ${local(amt)} (${amt.toFixed(2)} USDC).`, hash });
    } catch (e) {
      toast({ kind: "err", text: sendError(e) });
      load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell width="narrow" back="/home">
      <h1 className="t-title mt-4">Send USDC</h1>
      <p className="mt-3 text-muted">Send money from your wallet to any Stellar address, like another wallet or an exchange. Orbit pays the network fee.</p>

      <form className="mt-10" onSubmit={(e) => { e.preventDefault(); if (ok) send(); }}>
        <label className="block" htmlFor="to"><span className="t-label">To</span></label>
        <input id="to" className="field num text-base" placeholder="G… or C…" autoComplete="off" autoCapitalize="off" spellCheck={false} value={to} onChange={(e) => setTo(e.target.value)} aria-invalid={!!addrError} aria-describedby={addrError ? "to-err" : undefined} />
        {addrError && <p id="to-err" className="mt-2 text-sm text-clay-deep">{addrError}</p>}

        <label className="mt-8 block" htmlFor="amt"><span className="t-label">Amount</span></label>
        <div className="flex items-baseline border-b border-sand-deep focus-within:border-forest">
          <input id="amt" className="num w-full bg-transparent py-2 font-serif text-[2.5rem] leading-none text-charcoal outline-none" inputMode="decimal" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} aria-describedby="amt-hint" />
          <span className="text-muted">USDC</span>
        </div>
        <p id="amt-hint" className="num mt-2 text-sm text-muted">
          {amt > 0 && <>About {local(amt)}. </>}
          {balance == null ? "Checking your balance…" : <>You have {balance.toFixed(2)} USDC. <button type="button" className="tap text-forest underline decoration-forest/30 underline-offset-4" onClick={() => setAmount(String(balance))}>Send all</button></>}
        </p>
        {tooMuch && <p className="mt-2 text-sm text-clay-deep">That's more than you have.</p>}

        {ok && (
          <div className="mt-8">
            <Line k="To" v={`${addr.slice(0, 6)}…${addr.slice(-6)}`} />
            <Line k="Amount" v={`${amt.toFixed(2)} USDC`} strong />
            <Line k="Network fee" v="Paid by Orbit" />
          </div>
        )}

        <Button wide className="mt-8" disabled={!ok || busy} pending={busy && "Sending…"}>{ok ? `Send ${local(amt)}` : "Send"}</Button>
      </form>

      <div className="mt-10">
        <Note title="Check the address">Payments on Stellar can't be reversed. If you send to an exchange, make sure it accepts USDC on Stellar testnet. An account that has never held USDC can't receive it until it adds USDC.</Note>
      </div>
    </Shell>
  );
}
