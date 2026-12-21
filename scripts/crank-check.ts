// Checks the payout timer (/api/crank) on testnet with real USDC.
//   CRANK_URL=http://localhost:3000/api/crank npx tsx scripts/crank-check.ts
// Makes a 3-member orbit with 60s rounds where raj misses round 0, waits for the
// deadline, then calls the timer instead of anyone pressing payout. Passes only
// if the contract shows round 0 paid out afterwards.
import { expert, loadOrCreate, orbit, send, sleep, usdcBalance } from "./lib.ts";

const URL_ = process.env.CRANK_URL ?? "http://localhost:3000/api/crank";

async function main() {
  const [ada, lupe, raj] = ["ada", "lupe", "raj"].map((n) => loadOrCreate(`e2e-${n}`));
  for (const m of [ada, lupe, raj]) if ((await usdcBalance(m.publicKey())) < 3) throw new Error("e2e accounts need USDC: run npm run e2e once");
  const c = await send(await orbit(ada).create_circle({ creator: ada.publicKey(), name: "Timer check", term: "ajo", amount: 1_0000000n, max_members: 3, round_secs: 60n }));
  const id = c.result;
  console.log(`✔ create orbit ${id} ${expert(c.hash)}`);
  for (const m of [lupe, raj]) await send(await orbit(m).join({ circle_id: id, member: m.publicKey() }));
  await send(await orbit(ada).start({ circle_id: id, caller: ada.publicKey() }));
  for (const m of [ada, lupe]) await send(await orbit(m).contribute({ circle_id: id, member: m.publicKey(), round: 0 }));
  console.log("✔ joined, started, ada and lupe paid, raj misses");
  const c0 = (await orbit(ada).get_circle({ circle_id: id })).result;
  const wait = Number(c0.round_deadline) * 1000 - Date.now() + 10_000;
  console.log(`… waiting ${Math.ceil(wait / 1000)}s for the deadline`);
  await sleep(Math.max(wait, 0));
  const res = await fetch(URL_, { headers: process.env.CRON_SECRET ? { authorization: `Bearer ${process.env.CRON_SECRET}` } : {} });
  const body = await res.json();
  console.log("timer said:", JSON.stringify(body));
  const after = (await orbit(ada).get_circle({ circle_id: id })).result;
  if (after.current_round !== 1) throw new Error(`round did not move: current_round=${after.current_round}`);
  console.log(`✔ contract shows round 0 paid out (current_round ${after.current_round}). CRANK CHECK PASSED`);
}
main().catch((e) => { console.error("✘", e.message ?? e); process.exit(1); });
