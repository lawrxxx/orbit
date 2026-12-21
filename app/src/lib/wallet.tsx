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
  /** Send USDC from this wallet to any Stellar address. Fees are sponsored. */
  sendUsdc: (to: string, units: bigint) => Promise<InvokeResult>;
  requestUsdc: () => Promise<{ hash: string; amount: number }>;
  /** Adds a second passkey in its own rule, so either passkey can sign alone. Returns the recovery code. */
  addBackupPasskey: () => Promise<{ hash: string; code: string }>;
  /** Backup passkeys on this wallet that this device knows about, with their recovery codes. */
  listBackups: () => Promise<{ ruleId: number; credentialId: string; code: string }[]>;
  removeBackup: (ruleId: number) => Promise<{ hash: string }>;
  /** Sign in on a new device with a backup passkey and its recovery code. */
  recoverWithBackup: (code: string, currency: Currency) => Promise<void>;
};

const WalletCtx = createContext<Ctx | null>(null);
const KEY = "orbit.session.v1";

let kitPromise: Promise<any> | null = null;
let kitStorage: any = null;
async function getKit() {
  if (!kitPromise) {
    kitPromise = import("smart-account-kit").then(({ SmartAccountKit, IndexedDBStorage }) => {
      kitStorage = new IndexedDBStorage();
      return new SmartAccountKit({
        rpcUrl: config.rpcUrl,
        networkPassphrase: config.networkPassphrase,
        accountWasmHash: config.accountWasmHash,
        webauthnVerifierAddress: config.webauthnVerifier,
        relayerUrl: config.relayerUrl.startsWith("/") ? window.location.origin + config.relayerUrl : config.relayerUrl,
        storage: kitStorage,
        rpName: "Orbit",
      });
    });
  }
  return kitPromise;
}

// Recovery code: only public data (wallet address, the backup passkey's public
// key and rule, and the wallet's creation record, all readable on-chain). It
// lets a new device find the wallet. It can't sign anything: the backup
// passkey still has to approve, and the kit re-checks everything on-chain.
type RecoveryCode = { v: 1; c: string; r: number; i: string; k: string; w: string; t: string; l: number; a: string };
const b64u = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
export function encodeRecovery(r: RecoveryCode): string {
  return "orbit1-" + b64u(new TextEncoder().encode(JSON.stringify(r)));
}
export function decodeRecovery(code: string): RecoveryCode {
  const s = code.trim().replace(/^orbit1-/, "");
  let r: RecoveryCode;
  try { r = JSON.parse(new TextDecoder().decode(unb64u(s))); } catch { throw new Error("That recovery code isn't valid. Check you copied all of it."); }
  if (r?.v !== 1 || !/^C[A-Z2-7]{55}$/.test(r.c) || typeof r.i !== "string" || !Number.isInteger(r.r)) throw new Error("That recovery code isn't valid. Check you copied all of it.");
  return r;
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

  const sendUsdc = useCallback(
    async (to: string, units: bigint): Promise<InvokeResult> => {
      if (!session) throw new Error("Sign in first.");
      const testkey = session.mode === "testkey";
      const kp = testkey ? Keypair.fromSecret(session.secret!) : null;
      const tok: any = await contract.Client.from({
        contractId: config.usdcSac,
        rpcUrl: config.rpcUrl,
        networkPassphrase: config.networkPassphrase,
        ...(kp ? { publicKey: kp.publicKey(), ...contract.basicNodeSigner(kp, config.networkPassphrase) } : {}),
      });
      if (!testkey) {
        const kit = await getKit();
        if (!kit.contractId) {
          let r = await kit.connectWallet().catch(() => null);
          if (!r || r.contractId !== session.address)
            r = await kit.connectWallet(session.credentialId ? { credentialId: session.credentialId } : { prompt: true });
          if (!r || r.contractId !== session.address) throw new Error("We couldn't reconnect your passkey. Sign out and sign in again.");
        }
        const tx = await tok.transfer({ from: session.address, to, amount: units });
        const res = await kit.signAndSubmit(tx);
        if (!res.success) throw res.error ?? new Error("Transaction failed");
        return { hash: res.hash };
      }
      const tx = await tok.transfer({ from: session.address, to, amount: units });
      const sent = await tx.signAndSend();
      const status = sent.getTransactionResponse?.status;
      if (status && status !== "SUCCESS") throw new Error(`Transaction ${status}`);
      return { hash: sent.sendTransactionResponse?.hash };
    },
    [session],
  );

  /** The kit, connected to this session's passkey wallet. */
  const connectedKit = useCallback(async () => {
    if (!session || session.mode !== "passkey") throw new Error("Backup passkeys are only for passkey wallets.");
    const kit = await getKit();
    if (!kit.contractId) {
      let r = await kit.connectWallet().catch(() => null);
      if (!r || r.contractId !== session.address)
        r = await kit.connectWallet(session.credentialId ? { credentialId: session.credentialId } : { prompt: true });
      if (!r || r.contractId !== session.address) throw new Error("We couldn't reconnect your passkey. Sign out and sign in again.");
    }
    return kit;
  }, [session]);

  const listBackups = useCallback(async () => {
    if (!session || session.mode !== "passkey") return [];
    await getKit();
    const all: any[] = await kitStorage.getAll();
    return all
      .filter((c) => c.contractId === session.address && c.isPrimary === false && c.associationVerified && c.contextRuleId != null && c.birthConstructorArgsHash)
      .map((c) => ({
        ruleId: c.contextRuleId as number,
        credentialId: c.credentialId as string,
        code: encodeRecovery({ v: 1, c: c.contractId, r: c.contextRuleId, i: c.credentialId, k: b64u(c.publicKey), w: c.birthWasmHash, t: c.creationTransactionHash, l: c.creationLedger, a: c.birthConstructorArgsHash }),
      }));
  }, [session]);

  const addBackupPasskey = useCallback(async () => {
    const kit = await connectedKit();
    const { createWebAuthnSigner, createDefaultContext, signersEqual } = await import("smart-account-kit");
    const creds: any[] = await kitStorage.getAll();
    const birth = creds.find((c) => c.contractId === session!.address && c.birthConstructorArgsHash && c.creationTransactionHash);
    if (!birth) throw new Error("This device doesn't have your wallet's records, so it can't add a backup. Use the device you signed up on.");
    const cred = await kit.credentials.create({ nickname: "Orbit backup", appName: "Orbit" });
    try {
      const signer = createWebAuthnSigner(config.webauthnVerifier, cred.publicKey, cred.credentialId);
      const tx = await kit.rules.add(createDefaultContext(), "Backup passkey", [signer], new Map());
      const ruleId = Number(tx.result?.id);
      if (!Number.isInteger(ruleId)) throw new Error("We couldn't prepare the backup. Nothing changed.");
      const res = await kit.signAndSubmitAdmin(tx);
      if (!res.success) throw res.error ?? new Error("The network rejected the change. Nothing changed.");
      // Confirm on-chain before trusting it.
      const rule = (await kit.rules.get(ruleId))?.result;
      if (!rule?.signers || rule.signers.length !== 1 || !signersEqual(rule.signers[0], signer)) throw new Error("The backup didn't show up on your wallet. Check Receipts before trying again.");
      const record = {
        ...cred, contractId: session!.address, isPrimary: false, contextRuleId: ruleId, associationVerified: true, deploymentStatus: "deployed",
        birthWasmHash: birth.birthWasmHash, creationTransactionHash: birth.creationTransactionHash, creationLedger: birth.creationLedger, birthConstructorArgsHash: birth.birthConstructorArgsHash,
      };
      await kitStorage.save(record);
      const code = encodeRecovery({ v: 1, c: record.contractId, r: ruleId, i: cred.credentialId, k: b64u(cred.publicKey), w: birth.birthWasmHash, t: birth.creationTransactionHash, l: birth.creationLedger, a: birth.birthConstructorArgsHash });
      return { hash: res.hash, code };
    } catch (e) {
      await kitStorage.delete(cred.credentialId).catch(() => {});
      throw e;
    }
  }, [connectedKit, session]);

  const removeBackup = useCallback(async (ruleId: number) => {
    if (ruleId === 0) throw new Error("You can't remove your main passkey here.");
    const kit = await connectedKit();
    const tx = await kit.rules.remove(ruleId);
    const res = await kit.signAndSubmitAdmin(tx);
    if (!res.success) throw res.error ?? new Error("The network rejected the change. Nothing changed.");
    const all: any[] = await kitStorage.getAll();
    for (const c of all) if (c.contractId === session!.address && c.contextRuleId === ruleId && c.isPrimary === false) await kitStorage.delete(c.credentialId);
    return { hash: res.hash };
  }, [connectedKit, session]);

  const recoverWithBackup = useCallback(async (code: string, currency: Currency) => {
    const r = decodeRecovery(code);
    setBusy("Waiting for your backup passkey…");
    try {
      const kit = await getKit();
      await kitStorage.save({
        credentialId: r.i, publicKey: unb64u(r.k), contractId: r.c, nickname: "Orbit backup", createdAt: Date.now(),
        isPrimary: false, contextRuleId: r.r, associationVerified: true, deploymentStatus: "deployed",
        birthWasmHash: r.w, creationTransactionHash: r.t, creationLedger: r.l, birthConstructorArgsHash: r.a,
      });
      // fresh: the kit demands a new passkey signature and re-checks the wallet's
      // creation record and live signer list on-chain before connecting.
      let res;
      try {
        res = await kit.connectWallet({ credentialId: r.i, contractId: r.c, fresh: true });
      } catch (e) {
        await kitStorage.delete(r.i).catch(() => {});
        throw e;
      }
      if (!res || res.contractId !== r.c) throw new Error("That passkey doesn't match this recovery code.");
      update({ mode: "passkey", address: r.c, name: "", currency, credentialId: r.i });
    } finally {
      setBusy(null);
    }
  }, []);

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
    () => ({ session, ready, busy, createPasskey, connectPasskey, createTestKey, invoke, sendUsdc, requestUsdc, logout, setCurrency, setCountry, addBackupPasskey, listBackups, removeBackup, recoverWithBackup }),
    [session, ready, busy, createPasskey, connectPasskey, createTestKey, invoke, sendUsdc, requestUsdc, logout, setCurrency, setCountry, addBackupPasskey, listBackups, removeBackup, recoverWithBackup],
  );
  return <WalletCtx.Provider value={value}>{children}</WalletCtx.Provider>;
}

export function useWallet() {
  const c = useContext(WalletCtx);
  if (!c) throw new Error("useWallet outside provider");
  return c;
}
