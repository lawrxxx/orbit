"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Shell } from "@/components/Shell";

export default function JoinPage() {
  const [code, setCode] = useState("");
  const router = useRouter();
  const id = Number(code.replace(/\D/g, ""));
  return (
    <Shell title="Join" back="/home">
      <h1 className="font-display text-3xl font-bold">Join a circle</h1>
      <p className="mt-1 text-muted">Paste the invite link or the circle code someone shared with you.</p>
      <form
        className="mt-6 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const m = code.match(/\/c\/(\d+)/);
          router.push(`/c/${m ? m[1] : id}`);
        }}
      >
        <input className="input text-lg" placeholder="ORBIT-12 or https://…/c/12" value={code} onChange={(e) => setCode(e.target.value)} />
        <button className="btn-primary w-full" disabled={!id}>See the rules</button>
      </form>
    </Shell>
  );
}
