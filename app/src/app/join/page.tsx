"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";
import { Button } from "@/components/ui";

export default function JoinPage() {
  const [code, setCode] = useState("");
  const router = useRouter();
  const m = code.match(/\/c\/(\d+)/);
  const id = m ? Number(m[1]) : Number(code.replace(/\D/g, ""));
  return (
    <Shell back="/home" width="narrow">
      <form className="rise mt-6" onSubmit={(e) => { e.preventDefault(); if (id) router.push(`/c/${id}`); }}>
        <h1 className="t-title">Join an orbit</h1>
        <p className="mt-3 text-muted">Paste the code or link someone sent you. You'll see the amounts before you pay anything.</p>
        <label htmlFor="code" className="mt-10 block"><span className="t-label">Invite code or link</span></label>
        <input id="code" className="field num" placeholder="ORBIT-12" value={code} onChange={(e) => setCode(e.target.value)} autoFocus />
        <Button wide className="mt-10" disabled={!id}>Continue</Button>
      </form>
    </Shell>
  );
}
