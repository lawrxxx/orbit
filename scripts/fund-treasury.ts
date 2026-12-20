// Create/fund the testnet treasury used by the app's USDC faucet and fee sponsor.
//   npm run fund
// 1. Friendbot XLM  2. USDC trustline  3. swap XLM -> real Circle testnet USDC on the DEX.
// Prints the public key. The secret stays in scripts/.keys/treasury.secret (gitignored);
// copy it into TREASURY_SECRET for the app (never commit it).
import { buyUsdc, ensureTrustline, expert, friendbot, loadOrCreate, usdcBalance } from "./lib.ts";

async function main() {
  const t = loadOrCreate("treasury");
  await friendbot(t.publicKey());
  await ensureTrustline(t);
  const bal = await usdcBalance(t.publicKey());
  if (bal < 500) console.log("bought USDC:", expert(await buyUsdc(t, process.env.XLM ?? "5000")));
  console.log("treasury", t.publicKey(), "USDC", await usdcBalance(t.publicKey()));
}
main().catch((e) => { console.error(e); process.exit(1); });
