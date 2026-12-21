// Payout timer. Run on a schedule (Vercel cron + GitHub Actions) so rounds
// move on even if nobody presses "Send the payout".
//
// It only does two things, both of which anyone could already do:
//   1. Calls `payout` on running orbits. The contract decides whether a payout
//      is due (everyone paid, or the deadline passed). We simulate first and
//      only submit when the simulation succeeds, so nothing is sent early.
//   2. Extends the Orbit contract's instance and code TTL when it runs low,
//      so the contract never gets archived between user transactions.
// `payout` takes no auth, so the sponsor key only pays fees. It never signs
// for anyone's money.
import { NextResponse } from "next/server";
import { Contract, Keypair, Operation, SorobanDataBuilder, TransactionBuilder, rpc, xdr } from "@stellar/stellar-sdk";
import { config } from "@/lib/config";
import { Status, getCircle, getCircleCount, type Circle } from "@/lib/orbit";

export const maxDuration = 60;

const BATCH = 25; // orbits read at once, so a big scan doesn't flood the RPC

/** Every running orbit, newest first, read in batches. */
async function runningOrbits(): Promise<Circle[]> {
  const n = await getCircleCount();
  const out: Circle[] = [];
  for (let top = n; top > 0; top -= BATCH) {
    const ids = Array.from({ length: Math.min(BATCH, top) }, (_, i) => top - i);
    const got = await Promise.all(ids.map(getCircle));
    for (const c of got) if (c && c.status === Status.Active) out.push(c);
  }
  return out;
}
const TTL_MIN = 17_280 * 7; // extend when under ~7 days left
const TTL_EXTEND = 17_280 * 30; // to ~30 days
let lastRun = 0;

async function send(server: rpc.Server, kp: Keypair, build: (b: TransactionBuilder) => TransactionBuilder, data?: xdr.SorobanTransactionData) {
  const source = await server.getAccount(kp.publicKey());
  let b = new TransactionBuilder(source, { fee: "100", networkPassphrase: config.networkPassphrase });
  if (data) b = b.setSorobanData(data);
  const tx = build(b).setTimeout(60).build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) return { ok: false as const, error: sim.error };
  const prepared = rpc.assembleTransaction(tx, sim).build();
  prepared.sign(kp);
  const sent = await server.sendTransaction(prepared);
  if (sent.status === "ERROR") return { ok: false as const, error: "rejected" };
  const done = await server.pollTransaction(sent.hash, { attempts: 20 });
  return done.status === "SUCCESS" ? { ok: true as const, hash: sent.hash } : { ok: false as const, error: String(done.status), hash: sent.hash };
}

async function keepAlive(server: rpc.Server, kp: Keypair) {
  const instanceKey = new Contract(config.orbitContractId).getFootprint();
  const [inst] = (await server.getLedgerEntries(instanceKey)).entries;
  if (!inst) return { skipped: "instance not found" };
  // Same shape the relay reads (see api/relay walletWasmHash).
  const exe = (inst.val as any).contractData.val.instance.executable;
  const hash = Buffer.from(exe.wasmHash?.value ?? exe.wasmHash);
  const codeKey = xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash }));
  const { entries, latestLedger } = await server.getLedgerEntries(instanceKey, codeKey);
  const min = process.env.CRANK_FORCE_TTL === "1" ? Infinity : TTL_MIN; // force flag is for testing the extend path
  const low = entries.filter((e) => (e.liveUntilLedgerSeq ?? 0) - latestLedger < min).map((e) => e.key);
  if (low.length === 0) return { skipped: "ttl fine" };
  const data = new SorobanDataBuilder().setReadOnly(low).build();
  return send(server, kp, (b) => b.addOperation(Operation.extendFootprintTtl({ extendTo: TTL_EXTEND })), data);
}

async function run(req: Request) {
  const want = process.env.CRON_SECRET;
  if (want && req.headers.get("authorization") !== `Bearer ${want}`) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const secret = process.env.SPONSOR_SECRET || process.env.TREASURY_SECRET;
  if (!secret) return NextResponse.json({ error: "Not configured" }, { status: 503 });
  if (Date.now() - lastRun < 30_000) return NextResponse.json({ skipped: "ran less than 30s ago" });
  lastRun = Date.now();

  const server = new rpc.Server(config.rpcUrl);
  const kp = Keypair.fromSecret(secret);
  const orbit = new Contract(config.orbitContractId);
  const now = BigInt(Math.floor(Date.now() / 1000));

  const running = await runningOrbits();
  const payouts: { orbit: number; result: string }[] = [];
  for (const c of running) {
    // Cheap pre-filter: past the deadline. Fully paid rounds are usually paid out by the app already.
    if (BigInt(c.round_deadline) >= now) continue;
    const r = await send(server, kp, (b) => b.addOperation(orbit.call("payout", xdr.ScVal.scvU32(c.id))));
    payouts.push({ orbit: c.id, result: r.ok ? `sent ${r.hash}` : `not sent (${r.error.slice(0, 80)})` });
  }
  let ttl: unknown;
  try {
    ttl = await keepAlive(server, kp);
  } catch (e) {
    ttl = { error: e instanceof Error ? e.message : "ttl check failed" };
  }
  return NextResponse.json({ checked: running.length, payouts, ttl });
}

export const GET = run;
export const POST = run;
