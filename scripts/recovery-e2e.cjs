// Passkey recovery end-to-end test on testnet (Chromium virtual authenticators).
// 1. Device A makes a passkey wallet and adds a backup passkey.
// 2. Device B holds ONLY the backup passkey. It recovers with the recovery code
//    and signs a real Orbit transaction (create an orbit, locking a deposit).
// 3. Device A's main passkey still signs alone (cancels that orbit).
// 4. Device A removes the backup; recovering with it then fails.
// Usage: BASE=http://localhost:3000 node scripts/recovery-e2e.cjs
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3000';
const SHOTS = process.env.SHOTS || require('os').tmpdir();
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const AUTH = { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true };

async function device(browser, name) {
  const ctx = await browser.newContext({ viewport: { width: 400, height: 860 } });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) log(name, 'console.error:', m.text().slice(0, 300)); });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: AUTH });
  return { page, cdp, auth: authenticatorId, name };
}

async function toast(page, okText, what) {
  const el = await Promise.race([
    page.waitForSelector(`[role=status]:has-text("${okText}")`, { timeout: 180000 }),
    page.waitForSelector('[role=status][data-kind=err]', { timeout: 180000 }).then(async (e) => { throw new Error(`${what}: error toast: ${await e.innerText()}`); }),
  ]);
  const href = await el.$eval('a', (a) => a.href).catch(() => null);
  log('✔', what, href ? '→ ' + href : '');
  await page.waitForTimeout(1500);
  return href;
}

const session = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('orbit.session.v1') || 'null'));

(async () => {
  const browser = await chromium.launch();
  try {
    // --- Device A: sign up
    const A = await device(browser, 'A');
    await A.page.goto(BASE + '/onboard');
    await A.page.fill('#name', 'Recovery test');
    await A.page.click('button:has-text("Continue")');
    await A.page.click('button:has-text("Continue")');
    await A.page.click('[role=radio]:has-text("USD")');
    await A.page.click('button:has-text("Create passkey")');
    await A.page.waitForURL('**/home', { timeout: 120000 });
    const wallet = (await session(A.page)).address;
    log('wallet', wallet);
    await A.page.click('button:has-text("Add test USDC")');
    await A.page.waitForSelector('text=test USDC to your wallet', { timeout: 90000 });

    // One virtual authenticator holds both passkeys on device A, so the new
    // backup is created there while the main passkey can still approve.
    const { credentials: mainCreds } = await A.cdp.send('WebAuthn.getCredentials', { authenticatorId: A.auth });
    if (mainCreds.length !== 1) throw new Error('expected one main passkey');
    const mainId = mainCreds[0].credentialId;

    // --- Device A: add backup
    await A.page.goto(BASE + '/profile');
    await A.page.click('button:has-text("Add a backup passkey")');
    await toast(A.page, 'Backup passkey added', 'add backup passkey (add_context_rule)');
    const code = (await A.page.locator('[data-testid=recovery-code]').innerText()).trim();
    log('recovery code', code.slice(0, 24) + '…', code.length, 'chars');
    await A.page.screenshot({ path: SHOTS + '/r1-backup-added.png', fullPage: true });
    const { credentials: all } = await A.cdp.send('WebAuthn.getCredentials', { authenticatorId: A.auth });
    const backup = all.find((c) => c.credentialId !== mainId);
    if (!backup) throw new Error('backup passkey not found on the authenticator');

    // --- Device B: only the backup passkey, empty browser storage
    const B = await device(browser, 'B');
    await B.cdp.send('WebAuthn.addCredential', { authenticatorId: B.auth, credential: backup });
    await B.page.goto(BASE + '/onboard?mode=signin');
    await B.page.click('text=Use your backup passkey');
    await B.page.fill('#code', code);
    await B.page.screenshot({ path: SHOTS + '/r2-recover.png', fullPage: true });
    await B.page.click('button:has-text("Continue with backup passkey")');
    await B.page.waitForURL('**/home', { timeout: 120000 });
    const bWallet = (await session(B.page)).address;
    if (bWallet !== wallet) throw new Error(`recovered ${bWallet}, expected ${wallet}`);
    log('✔ device B recovered the same wallet');

    // Backup alone signs a real Orbit transaction (locks a 2 USDC deposit).
    await B.page.goto(BASE + '/create');
    await B.page.fill('#cname', 'Recovered');
    await B.page.click('button:has-text("Continue")');
    await B.page.fill('#amt', '1');
    await B.page.locator('input[type=range]').fill('3');
    await B.page.click('button:has-text("Continue")');
    await B.page.click('button:has-text("Review")');
    await B.page.click('button:has-text("Create and lock")');
    await toast(B.page, 'Your orbit is ready', 'backup passkey signs create_circle');
    await B.page.waitForURL('**/c/**', { timeout: 60000 });
    const orbitUrl = B.page.url().split('?')[0];

    // --- Device A: main passkey still signs alone
    await A.page.goto(orbitUrl);
    await A.page.waitForSelector('button:has-text("Cancel orbit")', { timeout: 60000 });
    await A.page.click('button:has-text("Cancel orbit")');
    await toast(A.page, 'Orbit cancelled', 'main passkey signs close_circle');

    // --- Device A: remove backup, then recovery must fail
    await A.page.goto(BASE + '/profile');
    await A.page.click('button:has-text("Remove backup passkey")');
    await toast(A.page, 'Backup passkey removed', 'remove backup (remove_context_rule)');
    await A.page.waitForSelector('button:has-text("Add a backup passkey")', { timeout: 30000 });

    const C = await device(browser, 'C');
    await C.cdp.send('WebAuthn.addCredential', { authenticatorId: C.auth, credential: backup });
    await C.page.goto(BASE + '/recover');
    await C.page.fill('#code', code);
    await C.page.click('button:has-text("Continue with backup passkey")');
    await C.page.waitForSelector('[role=status][data-kind=err]', { timeout: 120000 });
    if (await session(C.page)) throw new Error('removed backup still signed in');
    log('✔ removed backup can no longer recover:', (await C.page.locator('[role=status][data-kind=err]').innerText()).slice(0, 120));

    log('RECOVERY FLOW PASSED');
  } catch (e) {
    console.error('FAIL', e.message);
    for (const [i, p] of browser.contexts().flatMap((c) => c.pages()).entries()) await p.screenshot({ path: `${SHOTS}/rfail-${i}.png`, fullPage: true }).catch(() => {});
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
