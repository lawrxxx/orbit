// Shared helpers for Orbit testnet scripts. Keys live in scripts/.keys (gitignored).
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import {
  Asset,
  BASE_FEE,
  Horizon,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  contract,
} from "@stellar/stellar-sdk";
import { Client } from "../packages/orbit-client/src/index.ts";

export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL ?? "https://soroban-testnet.stellar.org";
export const HORIZON_URL = process.env.HORIZON_URL ?? "https://horizon-testnet.stellar.org";
export const PASSPHRASE = Networks.TESTNET;
export const CONTRACT_ID =
  process.env.NEXT_PUBLIC_ORBIT_CONTRACT_ID ?? "CCPT3YXJMBMHVR4RNEXXPYCNRGUR6SMORNCURWGEH3PAPPUGBUV3TO4A";
export const USDC_ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
export const USDC = new Asset("USDC", USDC_ISSUER);
export const USDC_SAC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
export const horizon = new Horizon.Server(HORIZON_URL);
export const expert = (h: string) => `https://stellar.expert/explorer/testnet/tx/${h}`;

const KEY_DIR = path.join(import.meta.dirname, ".keys");

export function loadOrCreate(name: string): Keypair {
  fs.mkdirSync(KEY_DIR, { recursive: true });
  const f = path.join(KEY_DIR, `${name}.secret`);
  if (fs.existsSync(f)) return Keypair.fromSecret(fs.readFileSync(f, "utf8").trim());
  const kp = Keypair.random();
  fs.writeFileSync(f, kp.secret(), { mode: 0o600 });
  return kp;
}

export async function friendbot(pub: string) {
  try {
    await horizon.loadAccount(pub);
    return;
  } catch {}
  const r = await fetch(`https://friendbot.stellar.org/?addr=${pub}`);
  if (!r.ok) throw new Error(`friendbot ${r.status}: ${await r.text()}`);
}

async function submitClassic(kp: Keypair, ops: any[]) {
  const acct = await horizon.loadAccount(kp.publicKey());
  const b = new TransactionBuilder(acct, { fee: (Number(BASE_FEE) * 10).toString(), networkPassphrase: PASSPHRASE });
  ops.forEach((o) => b.addOperation(o));
  const tx = b.setTimeout(60).build();
  tx.sign(kp);
  const res = await horizon.submitTransaction(tx);
  return res.hash;
}

export async function usdcBalance(pub: string): Promise<number> {
  const a = await horizon.loadAccount(pub);
  const b = a.balances.find((x: any) => x.asset_code === "USDC" && x.asset_issuer === USDC_ISSUER) as any;
  return b ? Number(b.balance) : -1;
}

export async function ensureTrustline(kp: Keypair) {
  if ((await usdcBalance(kp.publicKey())) >= 0) return;
  await submitClassic(kp, [Operation.changeTrust({ asset: USDC })]);
}

/** Swap XLM -> real Circle testnet USDC on the testnet DEX. */
export async function buyUsdc(kp: Keypair, xlm: string) {
  return submitClassic(kp, [
    Operation.pathPaymentStrictSend({
      sendAsset: Asset.native(),
      sendAmount: xlm,
      destination: kp.publicKey(),
      destAsset: USDC,
      destMin: "0.0000001",
      path: [],
    }),
  ]);
}

export async function sendUsdc(from: Keypair, to: string, amount: string) {
  return submitClassic(from, [Operation.payment({ destination: to, asset: USDC, amount })]);
}

export function orbit(kp: Keypair) {
  return new Client({
    contractId: CONTRACT_ID,
    rpcUrl: RPC_URL,
    networkPassphrase: PASSPHRASE,
    publicKey: kp.publicKey(),
    ...contract.basicNodeSigner(kp, PASSPHRASE),
  });
}

/** sign+send an AssembledTransaction, return hash + result */
export async function send<T>(tx: contract.AssembledTransaction<T>) {
  const sent = await tx.signAndSend();
  const hash = sent.sendTransactionResponse?.hash ?? (sent as any).getTransactionResponse?.txHash;
  return { hash: hash as string, result: sent.result };
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
