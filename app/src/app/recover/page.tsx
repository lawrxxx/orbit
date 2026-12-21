"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { Button, Note } from "@/components/ui";
import { useWallet } from "@/lib/wallet";
import { useToast } from "@/components/Toast";

export default function RecoverPage() {
  const { recoverWithBackup, busy } = useWallet();
  const toast = useToast();
  const router = useRouter();
  const [code, setCode] = useState("");

  async function go() {
    try {
      await recoverWithBackup(code, "USD");
      toast({ kind: "ok", text: "You're back in. Add a new backup passkey from your profile." });
      router.replace("/home");
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      toast({ kind: "err", text: /NotAllowedError|cancel/i.test(m) ? "You cancelled the passkey prompt." : /recovery code/i.test(m) ? m : "That backup passkey doesn't match this recovery code, or it was removed from the wallet. Nothing changed." });
    }
  }

  return (
    <main className="mx-auto min-h-dvh max-w-[34rem] px-6 pb-16 md:pt-8">
      <header className="py-6"><Link href="/" className="tap" aria-label="Orbit home"><Logo /></Link></header>
      <div className="rise pt-10">
        <h1 className="t-title">Use your backup passkey</h1>
        <p className="mt-3 text-muted">Paste the recovery code you saved when you added the backup. Then approve with the backup passkey.</p>
        <label className="mt-10 block" htmlFor="code"><span className="t-label">Recovery code</span></label>
        <textarea id="code" className="field num min-h-28 resize-y font-mono text-sm" placeholder="orbit1-…" value={code} onChange={(e) => setCode(e.target.value)} />
        <Button wide className="mt-8" disabled={!code.trim()} pending={busy} onClick={go}>Continue with backup passkey</Button>
        <div className="mt-8">
          <Note title="No backup?">Without a backup passkey, a lost wallet can't be recovered. Orbit has no master key, by design.</Note>
        </div>
        <p className="mt-6 text-center text-sm text-muted"><Link className="tap text-forest underline underline-offset-4" href="/onboard?mode=signin">Back to sign in</Link></p>
      </div>
    </main>
  );
}
