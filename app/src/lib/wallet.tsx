"use client";
// Wallet layer. Two modes:
//  - "passkey" (default): smart-account-kit smart wallet (C-address) secured by a
//    WebAuthn passkey. Deployment and every Orbit call are fee-sponsored through
//    the SDF testnet relayer proxy — the user never holds XLM.
//  - "testkey" (Advanced): a browser-generated ed25519 key (G-address) funded by
//    Friendbot. Pays its own (testnet) fees. Exists so judges can quickly open
//    several member accounts in different browser profiles.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Keypair, contract, TransactionBuilder, Operation, Asset, Horizon, BASE_FEE } from "@stellar/stellar-sdk";
import { Client } from "orbit-client";
import { config } from "./config";
import type { Currency } from "./fx";

type Mode = "passkey" | "testkey";
export type Session = { mode: Mode; address: string; name: string; currency: Currency; secret?: string; credentialId?: string; country?: string };
type InvokeResult = { hash: string };

type Ctx = {
  session: Session | null;
  ready: boolean;
  busy: string | null;
  createPasskey: (name: string, currency: Currency, country?: string) => Promise<void>;
  connectPasskey: (currency?: Currency) => Promise<void>;
  createTestKey: (name: string, currency: Currency, country?: string) => Promise<void>;
  setCurrency: (c: Currency) => void;
  setCountry: (c: string) => void;
  logout: () => Promise<void>;
  /** Build, sign, submit an Orbit call. Resolves only after the network confirms success. */
  invoke: (method: string, args: Record<string, unknown>) => Promise<InvokeResult>;
  requestUsdc: () => Promise<{ hash: string; amount: number }>;
};

const WalletCtx = createContext<Ctx | null>(null);
const KEY = "orbit.session.v1";

let kitPromise: Promise<any> | null = null;
async function getKit() {
  if (!kitPromise) {
    kitPromise = import("smart-account-kit").then(({ SmartAccountKit, IndexedDBStorage }) => {
      return new SmartAccountKit({
        rpcUrl: config.rpcUrl,
        networkPassphrase: config.networkPassphrase,
        accountWasmHash: config.accountWasmHash,
        webauthnVerifierAddress: config.webauthnVerifier,
        relayerUrl: config.relayerUrl.startsWith("/") ? window.location.origin + config.relayerUrl : config.relayerUrl,
        storage: new IndexedDBStorage(),
        rpName: "Orbit",
      });
    });
  }
  return kitPromise;
}

function save(s: Session | null) {
  if (s) localStorage.setItem(KEY, JSON.stringify(s));
  else localStorage.removeItem(KEY);
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      try {
        setSession(JSON.parse(raw));
      } catch {}
    }
    setReady(true);
  }, []);

  const update = (s: Session | null) => {
    setSession(s);
    save(s);
  };

  const createPasskey = useCallback(async (name: string, currency: Currency, country?: string) => {
    setBusy("Creating your passkey wallet…");
    try {
      const kit = await getKit();
      const res = await kit.createWallet("Orbit", name || "Orbit member", { autoSubmit: true });
      if (res?.submitResult && res.submitResult.success === false) throw res.submitResult.error;
      update({ mode: "passkey", address: res.contractId, name, currency, credentialId: res.credentialId, country });
    } finally {
      setBusy(null);
    }
  }, []);

  const connectPasskey = useCallback(async (currency: Currency = "USD") => {
    setBusy("Waiting for your passkey…");
    try {
      const kit = await getKit();
      const r = await kit.connectWallet({ prompt: true });
      if (!r) throw new Error("We couldn't find an Orbit wallet for that passkey. Try the passkey you used to sign up.");
      update({ mode: "passkey", address: r.contractId, name: "", currency, credentialId: r.credentialId });
    } finally {
      setBusy(null);
    }
  }, []);

  const createTestKey = useCallback(async (name: string, currency: Currency, country?: string) => {
    setBusy("Creating a test account…");
    try {
      const kp = Keypair.random();
      const fb = await fetch(`https://friendbot.stellar.org/?addr=${kp.publicKey()}`);
      if (!fb.ok) throw new Error("We couldn't set up your test account. Try again in a minute.");
      // Trustline so a G-account can hold testnet USDC.
      const horizon = new Horizon.Server(config.horizonUrl);
      const acct = await horizon.loadAccount(kp.publicKey());
      const tx = new TransactionBuilder(acct, { fee: BASE_FEE, networkPassphrase: config.networkPassphrase })
        .addOperation(Operation.changeTrust({ asset: new Asset("USDC", config.usdcIssuer) }))
        .setTimeout(60)
        .build();
      tx.sign(kp);
      await horizon.submitTransaction(tx);
      update({ mode: "testkey", address: kp.publicKey(), name, currency, secret: kp.secret(), country });
    } finally {
      setBusy(null);
    }
  }, []);

  const invoke = useCallback(
    async (method: string, args: Record<string, unknown>): Promise<InvokeResult> => {
      if (!session) throw new Error("Sign in first.");
      if (session.mode === "testkey") {
        const kp = Keypair.fromSecret(session.secret!);
        const client = new Client({
          contractId: config.orbitContractId,
          rpcUrl: config.rpcUrl,
          networkPassphrase: config.networkPassphrase,
          publicKey: kp.publicKey(),
          ...contract.basicNodeSigner(kp, config.networkPassphrase),
        });
        const tx = await (client as any)[method](args);
        const sent = await tx.signAndSend();
        const status = sent.getTransactionResponse?.status;
        if (status && status !== "SUCCESS") throw new Error(`Transaction ${status}`);
        return { hash: sent.sendTransactionResponse?.hash };
      }
      const kit = await getKit();
      if (!kit.contractId) {
        // Silent restore from the kit's IndexedDB session, else ask for the passkey.
        let r = await kit.connectWallet().catch(() => null);
        if (!r || r.contractId !== session.address)
          r = await kit.connectWallet(session.credentialId ? { credentialId: session.credentialId } : { prompt: true });
        if (!r || r.contractId !== session.address) throw new Error("We couldn't reconnect your passkey. Sign out and sign in again.");
      }
      const client = new Client({
        contractId: config.orbitContractId,
        rpcUrl: config.rpcUrl,
        networkPassphrase: config.networkPassphrase,
      });
      const tx = await (client as any)[method](args);
      const res = await kit.signAndSubmit(tx);
      if (!res.success) throw res.error ?? new Error("Transaction failed");
      return { hash: res.hash };
    },
    [session],
  );

  const requestUsdc = useCallback(async () => {
    if (!session) throw new Error("Sign in first.");
    const r = await fetch("/api/faucet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: session.address }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error ?? "We couldn't add test USDC. Try again in a minute.");
    return j;
  }, [session]);

  const logout = useCallback(async () => {
    if (session?.mode === "passkey") {
      try {
        (await getKit()).disconnect();
      } catch {}
    }
    update(null);
  }, [session]);

  const setCurrency = useCallback(
    (c: Currency) => {
      if (session) update({ ...session, currency: c });
    },
    [session],
  );

  const setCountry = useCallback(
    (c: string) => {
      if (session) update({ ...session, country: c });
    },
    [session],
  );

  const value = useMemo(
    () => ({ session, ready, busy, createPasskey, connectPasskey, createTestKey, invoke, requestUsdc, logout, setCurrency, setCountry }),
    [session, ready, busy, createPasskey, connectPasskey, createTestKey, invoke, requestUsdc, logout, setCurrency, setCountry],
  );
  return <WalletCtx.Provider value={value}>{children}</WalletCtx.Provider>;
}

export function useWallet() {
  const c = useContext(WalletCtx);
  if (!c) throw new Error("useWallet outside provider");
  return c;
}
