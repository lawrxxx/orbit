// End-to-end verification on Stellar testnet with REAL Circle testnet USDC.
//   npm run e2e
// Creates a 3-member circle with 60s rounds. In round 0, "raj" misses his
// contribution; after the deadline anyone triggers payout, raj's collateral
// covers the gap, and a strike lands on his portable reputation. The circle
// completes, close_circle refunds unused collateral. Every tx hash is printed
// and appended to scripts/e2e-results.json.
import fs from "node:fs";
import path from "node:path";
import {
  buyUsdc, ensureTrustline, expert, friendbot, loadOrCreate, orbit, send, sendUsdc, sleep, usdcBalance, CONTRACT_ID,
} from "./lib.ts";

const AMOUNT = 1_0000000n; // 1 USDC per round
const ROUND_SECS = 60n;
const log: { step: string; hash: string }[] = [];

async function step<T>(name: string, p: Promise<{ hash: string; result: T }>) {
  const r = await p;
  console.log(`✔ ${name}\n   ${expert(r.hash)}`);
  log.push({ step: name, hash: r.hash });
  return r.result;
}

async function main() {
  console.log(`Orbit contract ${CONTRACT_ID}\n`);
  const treasury = loadOrCreate("treasury");
  const names = ["ada", "lupe", "raj"];
  const members = names.map((n) => loadOrCreate(`e2e-${n}`));

  // fund + trustlines + real USDC
  await friendbot(treasury.publicKey());
  await ensureTrustline(treasury);
  if ((await usdcBalance(treasury.publicKey())) < 20) {
    const h = await buyUsdc(treasury, "2000");
    console.log(`treasury bought testnet USDC on DEX: ${expert(h)}`);
  }
  for (const m of members) {
    await friendbot(m.publicKey());
    await ensureTrustline(m);
    if ((await usdcBalance(m.publicKey())) < 5) await sendUsdc(treasury, m.publicKey(), "5");
  }
  const [ada, lupe, raj] = members;
  const before = await Promise.all(members.map((m) => usdcBalance(m.publicKey())));
  console.log("USDC before:", Object.fromEntries(names.map((n, i) => [n, before[i]])));

  const circleId = await step(
    "create_circle (ada is first of 3, locks 2 USDC)",
    send(await orbit(ada).create_circle({
      creator: ada.publicKey(), name: "E2E family ajo", term: "ajo",
      amount: AMOUNT, max_members: 3, round_secs: ROUND_SECS,
    })),
  );
  console.log(`   circle id = ${circleId}`);
  await step("join (lupe)", send(await orbit(lupe).join({ circle_id: circleId, member: lupe.publicKey() })));
  await step("join (raj)", send(await orbit(raj).join({ circle_id: circleId, member: raj.publicKey() })));
  await step("start", send(await orbit(ada).start({ circle_id: circleId, caller: ada.publicKey() })));

  const repBefore = (await orbit(ada).get_reputation({ who: raj.publicKey() })).result;

  // round 0: raj misses
  for (const [n, m] of [["ada", ada], ["lupe", lupe]] as const)
    await step(`contribute round 0 (${n})`, send(await orbit(m).contribute({ circle_id: circleId, member: m.publicKey(), round: 0 })));

  const c0 = (await orbit(ada).get_circle({ circle_id: circleId })).result;
  const wait = Number(c0.round_deadline) * 1000 - Date.now() + 8000;
  console.log(`… waiting ${Math.ceil(wait / 1000)}s for round 0 deadline (raj deliberately misses)`);
  await sleep(Math.max(wait, 0));

  const adaBefore = await usdcBalance(ada.publicKey());
  await step("payout round 0 — triggered by lupe after deadline; raj's miss becomes an IOU to ada", send(await orbit(lupe).payout({ circle_id: circleId })));
  const adaAfter = await usdcBalance(ada.publicKey());
  const rajMember = (await orbit(ada).get_member({ circle_id: circleId, member: raj.publicKey() })).result;
  const repAfter = (await orbit(ada).get_reputation({ who: raj.publicKey() })).result;
  console.log(`   ada received ${(adaAfter - adaBefore).toFixed(7)} USDC now (expected 2; raj owes 1 more)`);
  console.log(`   raj debt ${rajMember.debt} (expected ${AMOUNT}), strikes ${rajMember.strikes}`);
  console.log(`   raj reputation strikes ${repBefore.strikes} -> ${repAfter.strikes}`);
  if (Math.abs(adaAfter - adaBefore - 2) > 1e-7) throw new Error("payout amount mismatch");
  if (rajMember.debt !== AMOUNT) throw new Error("IOU not recorded");
  if (repAfter.strikes !== repBefore.strikes + 1) throw new Error("strike not recorded");

  // rounds 1 & 2: everyone pays, immediate payout
  for (const round of [1, 2]) {
    for (const [n, m] of [["ada", ada], ["lupe", lupe], ["raj", raj]] as const)
      await step(`contribute round ${round} (${n})`, send(await orbit(m).contribute({ circle_id: circleId, member: m.publicKey(), round })));
    await step(`payout round ${round}`, send(await orbit(ada).payout({ circle_id: circleId })));
  }

  const c = (await orbit(ada).get_circle({ circle_id: circleId })).result;
  console.log(`   status after last payout: ${c.status} (2 = Completed)`);
  await step("close_circle — return unused deposits", send(await orbit(raj).close_circle({ circle_id: circleId, caller: raj.publicKey() })));
  const after = await Promise.all(members.map((m) => usdcBalance(m.publicKey())));
  console.log("USDC after:", Object.fromEntries(names.map((n, i) => [n, after[i]])));
  console.log("net:", Object.fromEntries(names.map((n, i) => [n, (after[i] - before[i]).toFixed(7)])));
  const final = (await orbit(ada).get_circle({ circle_id: circleId })).result;
  console.log(`   final status ${final.status} (4 = Closed), held ${final.held}`);
  if (final.held !== 0n) throw new Error("funds left in circle");
  // raj's IOU was repaid to ada from raj's own payout, so everyone ends even.
  for (let i = 0; i < 3; i++) if (Math.abs(after[i] - before[i]) > 1e-7) throw new Error(`${names[i]} not even`);

  const out = path.join(import.meta.dirname, "e2e-results.json");
  const prev = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, "utf8")) : [];
  prev.push({ at: new Date().toISOString(), contract: CONTRACT_ID, circleId, txs: log });
  fs.writeFileSync(out, JSON.stringify(prev, null, 2));
  console.log("\nALL GATES PASSED ✅");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
