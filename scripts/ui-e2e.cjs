// Browser end-to-end test: 3 passkey users (Chromium virtual authenticators),
// fee-sponsored smart wallets, join and leave, a missed payment repaid from the
// missing member's own payout, payouts, deposits returned.
// Usage: start the app (npm run build && npm start -w app), then
//   BASE=http://localhost:3000 SHOTS=/tmp node scripts/ui-e2e.cjs
// Needs `npm i -D playwright && npx playwright install chromium` if not already available.
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3000';
const SHOTS = process.env.SHOTS || require('os').tmpdir();
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function user(browser, name, cur) {
  const ctx = await browser.newContext({ viewport: { width: Number(process.env.WIDTH || 400), height: 860 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) log(name, 'console.error:', m.text().slice(0, 200)); });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await page.goto(BASE + '/onboard');
  await page.fill('#name', name);
  await page.click('button:has-text("Continue")');
  await page.click('button:has-text("Continue")');
  await page.click(`[role=radio]:has-text("${cur}")`);
  await page.click('button:has-text("Create passkey")');
  await page.waitForURL('**/home', { timeout: 120000 });
  await page.click('button:has-text("Add test USDC")');
  await page.waitForSelector('text=test USDC to your wallet', { timeout: 90000 });
  log(name, 'ready');
  PAGES.push(page);
  return page;
}

async function act(page, buttonText, okText) {
  await page.click(`button:has-text("${buttonText}")`);
  const el = await Promise.race([
    page.waitForSelector(`[role=status]:has-text("${okText}")`, { timeout: 150000 }),
    page.waitForSelector('[role=status][data-kind=err]', { timeout: 150000 }).then(async e => { throw new Error('error toast: ' + await e.innerText()); }),
  ]);
  const href = await el.$eval('a', a => a.href).catch(() => null);
  log('✔', buttonText, '→', href);
  await page.waitForTimeout(1500);
  return href;
}

let PAGES=[];
(async () => {
  const browser = await chromium.launch();
  const ada = await user(browser, 'Ada', 'NGN');
  const lupe = await user(browser, 'Lupe', 'MXN');
  const raj = await user(browser, 'Raj', 'INR');
  const kofi = await user(browser, 'Kofi', 'GBP');
  await ada.screenshot({ path: SHOTS + '/1-home.png', fullPage: true });

  await ada.goto(BASE + '/create');
  await ada.fill('#cname', 'Cousins across borders');
  await ada.click('button:has-text("Continue")');
  await ada.fill('#amt', '5');
  await ada.locator('input[type=range]').fill('4');
  await ada.click('[role=radio]:has-text("2 min (demo)")');
  await ada.click('button:has-text("Continue")');
  await ada.waitForSelector('text=Check the details');
  await ada.screenshot({ path: SHOTS + '/2-create.png', fullPage: true });
  await ada.click('button:has-text("Create and lock")');
  await ada.waitForURL('**/c/**', { timeout: 150000 });
  const url = ada.url().split('?')[0];
  log('circle', url);

  const inviteUrl = url + '#n=' + encodeURIComponent('Cousins across borders');
  // Kofi joins, then leaves before start: deposit returned, seat closed (4 -> 3).
  await kofi.goto(inviteUrl);
  await kofi.waitForSelector('text=Before you join', { timeout: 60000 });
  await kofi.check('input[type=checkbox]');
  await act(kofi, 'Join', "You're in");
  await kofi.waitForSelector('button:has-text("Leave and get my deposit back")', { timeout: 60000 });
  await act(kofi, 'Leave and get my deposit back', 'You left the orbit');
  for (const p of [lupe, raj]) {
    await p.goto(inviteUrl);
    await p.waitForSelector('text=Before you join', { timeout: 60000 });
    await p.waitForSelector('h1:has-text("Cousins across borders")', { timeout: 10000 });
    if (p === lupe) await p.screenshot({ path: SHOTS + '/3-join-rules.png' });
    await p.check('input[type=checkbox]');
    await act(p, 'Join', "You're in"); // raj is last in line: no deposit
  }
  await ada.goto(url);
  await ada.waitForSelector('button:has-text("Start orbit"):not([disabled])', { timeout: 60000 });
  await act(ada, 'Start orbit', 'Orbit started');
  // Round 1: ada and lupe pay, raj misses before his payout (becomes an IOU to ada)
  await act(ada, 'Pay ', 'Paid.');
  await lupe.goto(url); await lupe.waitForSelector('button:has-text("Pay ")', { timeout: 60000 });
  await act(lupe, 'Pay ', 'Paid.');
  await lupe.screenshot({ path: SHOTS + '/4-round.png', fullPage: true });
  log('waiting for deadline (raj misses)…');
  await lupe.waitForTimeout(130000);
  await lupe.reload();
  await lupe.waitForSelector('text=The deadline has passed.', { timeout: 60000 });
  await lupe.screenshot({ path: SHOTS + '/5-deadline.png', fullPage: true });
  await act(lupe, 'Send ', 'Payout sent');
  await lupe.screenshot({ path: SHOTS + '/6-covered.png', fullPage: true });
  // Rounds 2, 3: everyone pays
  for (let r = 2; r <= 3; r++) {
    for (const p of [ada, lupe, raj]) {
      await p.goto(url); await p.waitForSelector('button:has-text("Pay ")', { timeout: 60000 });
      await act(p, 'Pay ', 'Paid.');
    }
    await raj.goto(url); await raj.waitForSelector('button:has-text("Send ")', { timeout: 60000 });
    await act(raj, 'Send ', 'Payout sent');
  }
  await ada.goto(url); await ada.waitForSelector('button:has-text("Close and return deposits")', { timeout: 60000 });
  await act(ada, 'Close and return deposits', 'Orbit closed.');
  await ada.screenshot({ path: SHOTS + '/7-closed.png', fullPage: true });
  await raj.goto(BASE + '/profile');
  await raj.waitForTimeout(4000);
  await raj.screenshot({ path: SHOTS + '/8-profile-raj.png', fullPage: true });
  await ada.goto(BASE + '/activity');
  await ada.waitForTimeout(6000);
  await ada.screenshot({ path: SHOTS + '/9-activity.png', fullPage: true });
  await ada.goto(BASE + '/home'); await ada.waitForTimeout(5000);
  await ada.screenshot({ path: SHOTS + '/10-home-after.png', fullPage: true });
  log('FULL UI FLOW PASSED');
  await browser.close();
})().catch(async e => { console.error('FAIL', e.message); for (const [i,p] of PAGES.entries()) await p.screenshot({path: SHOTS+`/fail-${i}.png`, fullPage:true}).catch(()=>{}); process.exit(1); });
