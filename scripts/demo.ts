// One command for judges: `npm run demo`.
// 1. Creates and funds a testnet treasury (faucet + fee sponsor) if there isn't one.
// 2. Writes app/.env.local with TREASURY_SECRET if it isn't set.
// 3. Builds the app and starts it on http://localhost:3000.
// The secret stays in gitignored files on your machine. Testnet only.
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { buyUsdc, ensureTrustline, friendbot, loadOrCreate, usdcBalance } from "./lib.ts";

const root = path.join(import.meta.dirname, "..");
const envFile = path.join(root, "app", ".env.local");

async function main() {
  const t = loadOrCreate("treasury");
  console.log("treasury", t.publicKey());
  await friendbot(t.publicKey());
  await ensureTrustline(t);
  if ((await usdcBalance(t.publicKey())) < 200) {
    console.log("buying test USDC on the testnet exchange…");
    await buyUsdc(t, "5000");
  }
  const usdc = await usdcBalance(t.publicKey());
  console.log("treasury USDC", usdc);
  if (usdc < 25) console.warn("warning: low test USDC, so 'Add test USDC' may fail. Everything else works.");

  const env = fs.existsSync(envFile) ? fs.readFileSync(envFile, "utf8") : "";
  if (!/^TREASURY_SECRET=.+/m.test(env)) {
    fs.writeFileSync(envFile, env.replace(/^TREASURY_SECRET=.*\n?/m, "") + `TREASURY_SECRET=${t.secret()}\n`, { mode: 0o600 });
    console.log("wrote TREASURY_SECRET to app/.env.local (gitignored)");
  }

  execSync("npm run build -w app", { cwd: root, stdio: "inherit" });
  console.log("\nOrbit is running at http://localhost:3000\n");
  execSync("npm start -w app", { cwd: root, stdio: "inherit" });
}
main().catch((e) => { console.error(e); process.exit(1); });
