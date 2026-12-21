// Orbit fee sponsor. Speaks smart-account-kit's relayer protocol
// (POST {func, auth} → {success, hash}) so passkey users never need XLM.
//
// Scope is deliberately narrow — the sponsor key only ever pays fees for:
//   1. invokeContract on the Orbit contract (allowlisted methods), or
//   2. createContractV2 of the smart-account WASM by the kit's shared deployer
//      (= creating a new passkey wallet), or
//   3. add_context_rule / remove_context_rule on a passkey wallet running the
//      approved wallet WASM, authorised by that wallet itself (= adding or
//      removing a backup passkey). Nothing else on a wallet is sponsored.
//   4. USDC `transfer` where `from` is a passkey wallet running the approved
//      wallet WASM and that wallet alone authorises it (= a member sending
//      their own USDC out). No other token, method or sender.
// Auth entries using source-account credentials are rejected, so the sponsor
// account can never be made to authorize anything itself (e.g. a transfer).
import { NextResponse } from "next/server";
import { Address, Keypair, Operation, TransactionBuilder, rpc, xdr } from "@stellar/stellar-sdk";
import { config } from "@/lib/config";

const ORBIT_METHODS = new Set(["create_circle", "join", "start", "contribute", "payout", "close_circle", "leave", "claim"]);
const WALLET_METHODS = new Set(["add_context_rule", "remove_context_rule"]);
const SHARED_DEPLOYER = "GAAH4OT36RRCCAGKARGPN2HLHT2NOBVFHO4GUHA6CF7UKQ4MMV24WQ4N";
const MAX_FEE_STROOPS = 50_000_000; // 5 XLM hard cap per tx
const WINDOW_MS = 60_000;
const PER_IP = 30;
const hits = new Map<string, number[]>();

const fail = (error: string, status = 400, errorCode = "INVALID_PARAMS") =>
  NextResponse.json({ success: false, error, errorCode }, { status });

const hex = (h: any) => Buffer.from(h?.value ?? h).toString("hex");

async function walletWasmHash(server: rpc.Server, id: string): Promise<string | null> {
  try {
    const inst = await server.getContractData(id, xdr.ScVal.scvLedgerKeyContractInstance());
    const exe = (inst.val as any).contractData.val.instance.executable;
    return exe.type === "contractExecutableWasm" ? hex(exe.wasmHash) : null;
  } catch {
    return null;
  }
}

function authAddress(a: xdr.SorobanAuthorizationEntry): string | null {
  try {
    const c = (a as any).credentials;
    const creds = c.address ?? c.addressV2 ?? c.value;
    return Address.fromScAddress(creds.address).toString();
  } catch {
    return null;
  }
}

async function validate(func: xdr.HostFunction, auth: xdr.SorobanAuthorizationEntry[], server: rpc.Server): Promise<string | null> {
  for (const a of auth) {
    const t = (a as any).credentials.type as string;
    if (t !== "sorobanCredentialsAddress" && t !== "sorobanCredentialsAddressV2") return "Only address-credential auth is sponsored";
  }
  const f = func as any;
  if (f.type === "hostFunctionTypeInvokeContract") {
    const ic = f.invokeContract;
    const target = Address.fromScAddress(ic.contractAddress).toString();
    const fn = String(ic.functionName);
    if (target === config.usdcSac) {
      if (fn !== "transfer") return "Only USDC transfers are sponsored";
      let from: string;
      try { from = Address.fromScVal(ic.args[0]).toString(); } catch { return "Bad transfer arguments"; }
      if (!from.startsWith("C") || (await walletWasmHash(server, from)) !== config.accountWasmHash) return "Only transfers from Orbit passkey wallets are sponsored";
      if (auth.length === 0 || auth.some((a) => authAddress(a) !== from)) return "A wallet can only send its own USDC";
      return null;
    }
    if (target !== config.orbitContractId) {
      if (!WALLET_METHODS.has(fn)) return "Only Orbit calls are sponsored";
      if ((await walletWasmHash(server, target)) !== config.accountWasmHash) return "Only Orbit passkey wallets are sponsored";
      if (auth.length === 0 || auth.some((a) => authAddress(a) !== target)) return "A wallet can only change its own signers";
      return null;
    }
    if (!ORBIT_METHODS.has(fn)) return `Method ${fn} is not sponsored`;
    return null;
  }
  if (f.type === "hostFunctionTypeCreateContractV2") {
    const cc = f.createContractV2;
    if (cc.executable.type !== "contractExecutableWasm") return "Only wallet WASM deployments are sponsored";
    if (hex(cc.executable.wasmHash) !== config.accountWasmHash) return "Wallet WASM hash not allowed";
    const pre = cc.contractIdPreimage;
    if (pre.type !== "contractIdPreimageFromAddress") return "Unsupported deploy preimage";
    const deployer = Address.fromScAddress(pre.fromAddress.address).toString();
    if (deployer !== SHARED_DEPLOYER) return "Deployer not allowed";
    return null;
  }
  return "Unsupported host function";
}

export async function POST(req: Request) {
  const secret = process.env.SPONSOR_SECRET || process.env.TREASURY_SECRET;
  if (!secret) return fail("Fee sponsor not configured", 503, "UNAUTHORIZED");

  const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= PER_IP) return fail("Too many requests, slow down", 429, "POOL_CAPACITY");
  hits.set(ip, [...recent, now]);

  let func: xdr.HostFunction;
  let auth: xdr.SorobanAuthorizationEntry[];
  try {
    const body = await req.json();
    if (typeof body.func !== "string" || !Array.isArray(body.auth)) return fail("Expected {func, auth}");
    func = xdr.HostFunction.fromXDR(body.func, "base64");
    auth = body.auth.map((a: string) => xdr.SorobanAuthorizationEntry.fromXDR(a, "base64"));
  } catch {
    return fail("Invalid XDR", 400, "INVALID_XDR");
  }
  const server = new rpc.Server(config.rpcUrl);
  const reason = await validate(func, auth, server);
  if (reason) return fail(reason, 403, "UNAUTHORIZED");

  const kp = Keypair.fromSecret(secret);
  try {
    const source = await server.getAccount(kp.publicKey());
    const tx = new TransactionBuilder(source, { fee: "100", networkPassphrase: config.networkPassphrase })
      .addOperation(Operation.invokeHostFunction({ func, auth }))
      .setTimeout(120)
      .build();
    const sim = await server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim)) return fail(sim.error, 400, "SIMULATION_FAILED");
    if (Number(sim.minResourceFee) > MAX_FEE_STROOPS) return fail(`Fee above sponsor cap (${sim.minResourceFee} stroops)`, 400, "FEE_LIMIT_EXCEEDED");
    const prepared = rpc.assembleTransaction(tx, sim).build();
    prepared.sign(kp);
    const sent = await server.sendTransaction(prepared);
    if (sent.status === "ERROR") return fail("Submission rejected by the network", 400, "ONCHAIN_FAILED");
    return NextResponse.json({ success: true, hash: sent.hash, status: sent.status });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Relay error", 500, "ONCHAIN_FAILED");
  }
}

export async function GET() {
  return NextResponse.json({ ok: true, sponsors: ["orbit:" + config.orbitContractId, "wallet-deploy"] });
}
