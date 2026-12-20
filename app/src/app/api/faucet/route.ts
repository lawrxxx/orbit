// Testnet-only USDC faucet. Sends real Circle testnet USDC from a treasury
// account (funded via the testnet DEX — see scripts/fund-treasury.ts) to a new
// Orbit member, so passkey users never need to touch an exchange.
// TREASURY_SECRET is a server-only env var; never exposed to the browser.
import { NextResponse } from "next/server";
import { Address, Contract, Keypair, TransactionBuilder, nativeToScVal, rpc, scValToNative, StrKey } from "@stellar/stellar-sdk";
import { config, toUnits } from "@/lib/config";

const GRANT = 25; // USDC per request
const MAX_BALANCE = 60; // refuse if the wallet already holds this much
const recent = new Map<string, number>();

export async function POST(req: Request) {
  const secret = process.env.TREASURY_SECRET;
  if (!secret) return NextResponse.json({ error: "Faucet not configured (TREASURY_SECRET missing)" }, { status: 503 });
  let address = "";
  try {
    address = String((await req.json()).address ?? "");
  } catch {}
  if (!StrKey.isValidContract(address) && !StrKey.isValidEd25519PublicKey(address))
    return NextResponse.json({ error: "Invalid address" }, { status: 400 });
  const last = recent.get(address) ?? 0;
  if (Date.now() - last < 60_000) return NextResponse.json({ error: "Please wait a minute between requests" }, { status: 429 });

  const server = new rpc.Server(config.rpcUrl);
  const kp = Keypair.fromSecret(secret);
  const usdc = new Contract(config.usdcSac);
  try {
    // balance check (simulation only)
    const src = await server.getAccount(kp.publicKey());
    const balTx = new TransactionBuilder(src, { fee: "100", networkPassphrase: config.networkPassphrase })
      .addOperation(usdc.call("balance", new Address(address).toScVal()))
      .setTimeout(30)
      .build();
    const sim = await server.simulateTransaction(balTx);
    if (rpc.Api.isSimulationSuccess(sim) && sim.result) {
      const bal = Number(scValToNative(sim.result.retval)) / 1e7;
      if (bal >= MAX_BALANCE) return NextResponse.json({ error: `You already have ${bal} USDC` }, { status: 400 });
    }
    const acct = await server.getAccount(kp.publicKey());
    const tx = new TransactionBuilder(acct, { fee: "1000000", networkPassphrase: config.networkPassphrase })
      .addOperation(
        usdc.call(
          "transfer",
          new Address(kp.publicKey()).toScVal(),
          new Address(address).toScVal(),
          nativeToScVal(toUnits(GRANT), { type: "i128" }),
        ),
      )
      .setTimeout(60)
      .build();
    const prepared = await server.prepareTransaction(tx);
    prepared.sign(kp);
    const sent = await server.sendTransaction(prepared);
    if (sent.status === "ERROR") throw new Error("send failed");
    const done = await server.pollTransaction(sent.hash, { attempts: 30 });
    if (done.status !== "SUCCESS") throw new Error(`faucet tx ${done.status}`);
    recent.set(address, Date.now());
    return NextResponse.json({ hash: sent.hash, amount: GRANT });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Faucet error" }, { status: 500 });
  }
}
