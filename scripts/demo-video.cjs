// Records a demo video of the real testnet flow. Nothing is mocked: every
// step is a confirmed testnet transaction. One "camera" browser (Ada) is
// recorded; Lupe and Raj act in unrecorded browsers. The 2-minute deadline
// wait is cut out with ffmpeg afterwards, and the rest is played at 1.6x
// so network waits don't drag (about 3 minutes in total).
// Usage: start the app, then
//   BASE=http://localhost:3000 OUT=/tmp/orbit-demo node scripts/demo-video.cjs
// Needs Playwright with Chromium, and ffmpeg on PATH.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE || 'http://localhost:3000';
const OUT = process.env.OUT || path.join(require('os').tmpdir(), 'orbit-demo');
const SIZE = { width: 1280, height: 800 };
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
fs.mkdirSync(OUT, { recursive: true });

let t0 = 0;
const marks = [];
const mark = (label) => { marks.push({ t: (Date.now() - t0) / 1000, label }); log('mark', label); };
const beat = (p, ms = 1800) => p.waitForTimeout(ms);

async function wallet(ctx, name, cur, slow) {
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  if (slow) { t0 = Date.now(); await page.goto(BASE); await beat(page, 4000); }
  await page.goto(BASE + '/onboard');
  if (slow) await beat(page);
  await page.fill('#name', name);
  if (slow) await beat(page, 800);
  await page.click('button:has-text("Continue")');
  if (slow) await beat(page);
  await page.click('button:has-text("Continue")');
  await page.click(`[role=radio]:has-text("${cur}")`);
  if (slow) await beat(page);
  await page.click('button:has-text("Create passkey")');
  await page.waitForURL('**/home', { timeout: 120000 });
  if (slow) await beat(page);
  await page.click('button:has-text("Add test USDC")');
  await page.waitForSelector('text=test USDC to your wallet', { timeout: 90000 });
  if (slow) await beat(page, 2500);
  log(name, 'ready');
  return page;
}

async function act(page, buttonText, okText, slow) {
  if (slow) await beat(page, 1200);
  await page.click(`button:has-text("${buttonText}")`);
  await Promise.race([
    page.waitForSelector(`[role=status]:has-text("${okText}")`, { timeout: 150000 }),
    page.waitForSelector('[role=status][data-kind=err]', { timeout: 150000 }).then(async (e) => { throw new Error('error toast: ' + await e.innerText()); }),
  ]);
  log('✔', buttonText);
  await beat(page, slow ? 2500 : 1500);
}

async function show(page, url, selector) {
  await page.goto(url);
  await page.waitForSelector(selector, { timeout: 90000 });
  await beat(page, 2500);
}

(async () => {
  const browser = await chromium.launch();
  const cam = await browser.newContext({ viewport: SIZE, recordVideo: { dir: OUT, size: SIZE } });
  const off = () => browser.newContext({ viewport: { width: 400, height: 860 } });
  const ada = await wallet(cam, 'Ada', 'NGN', true);
  mark('signed-up');
  const lupe = await wallet(await off(), 'Lupe', 'MXN');
  const raj = await wallet(await off(), 'Raj', 'INR');

  // Create
  await ada.goto(BASE + '/create'); await beat(ada);
  await ada.fill('#cname', 'Cousins across borders'); await beat(ada, 800);
  await ada.click('button:has-text("Continue")'); await beat(ada);
  await ada.fill('#amt', '5');
  await ada.locator('input[type=range]').fill('3');
  await ada.click('[role=radio]:has-text("2 min (demo)")'); await beat(ada);
  await ada.click('button:has-text("Continue")'); await beat(ada, 4000);
  await ada.click('button:has-text("Create and lock")');
  await ada.waitForURL('**/c/**', { timeout: 150000 });
  const url = ada.url().split('?')[0];
  await beat(ada, 3000);
  mark('created');

  // Others join off camera
  const invite = url + '#n=' + encodeURIComponent('Cousins across borders');
  for (const p of [lupe, raj]) {
    await p.goto(invite);
    await p.waitForSelector('text=Before you join', { timeout: 60000 });
    await p.check('input[type=checkbox]');
    await act(p, 'Join', "You're in");
  }
  await show(ada, url, 'button:has-text("Start orbit"):not([disabled])');
  await act(ada, 'Start orbit', 'Orbit started', true);
  await act(ada, 'Pay ', 'Paid.', true);
  await lupe.goto(url); await lupe.waitForSelector('button:has-text("Pay ")', { timeout: 60000 });
  await act(lupe, 'Pay ', 'Paid.');
  await show(ada, url, 'text=You\'ve paid');
  mark('cut-start');
  await ada.waitForTimeout(125000);
  await ada.reload();
  await ada.waitForSelector('text=The deadline has passed.', { timeout: 60000 });
  mark('cut-end');
  await beat(ada, 5000);
  await act(ada, 'Send ', 'Payout sent', true);
  await ada.mouse.wheel(0, 500); await beat(ada, 3000);
  await ada.mouse.wheel(0, -500);

  // Rounds 2 and 3: everyone pays; Raj's IOU is repaid from his payout
  for (let r = 2; r <= 3; r++) {
    for (const p of [lupe, raj]) {
      await p.goto(url); await p.waitForSelector('button:has-text("Pay ")', { timeout: 60000 });
      await act(p, 'Pay ', 'Paid.');
    }
    await show(ada, url, 'button:has-text("Pay ")');
    await act(ada, 'Pay ', 'Paid.', true);
    await ada.waitForSelector('button:has-text("Send ")', { timeout: 60000 });
    await act(ada, 'Send ', 'Payout sent', true);
  }
  await show(ada, url, 'button:has-text("Close and return deposits")');
  await act(ada, 'Close and return deposits', 'Orbit closed.', true);
  await ada.mouse.wheel(0, 900); await beat(ada, 5000);
  await ada.goto(BASE + '/activity'); await beat(ada, 7000);
  await ada.goto(BASE + '/proof'); await ada.waitForSelector('text=The books balance', { timeout: 60000 }); await beat(ada, 6000);
  mark('end');

  const video = await ada.video().path();
  await cam.close();
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'marks.json'), JSON.stringify(marks, null, 2));

  // Cut the deadline wait, keeping a short beat either side.
  const a = marks.find((m) => m.label === 'cut-start').t + 1.5;
  const b = marks.find((m) => m.label === 'cut-end').t - 0.5;
  const mp4 = path.join(OUT, 'orbit-demo.mp4');
  execFileSync('ffmpeg', ['-y', '-i', video, '-filter_complex',
    `[0:v]trim=0:${a},setpts=PTS-STARTPTS[v0];[0:v]trim=${b},setpts=PTS-STARTPTS[v1];[v0][v1]concat=n=2:v=1,setpts=PTS/1.6[v]`,
    '-map', '[v]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-r', '30', mp4], { stdio: 'inherit' });
  log('DEMO VIDEO WRITTEN', mp4, `(deadline wait cut: ${(b - a).toFixed(0)}s)`);
})().catch((e) => { console.error(e); process.exit(1); });
