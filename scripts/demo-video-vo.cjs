// Records the narrated demo: a real testnet orbit, phone-sized, at normal speed.
// Each scene stays on screen at least as long as its voice-over line, and only
// the time between scenes (off-camera actions, the 2-minute deadline wait) is
// cut. Then each line is placed at the start of its scene.
// Usage: start the app, then
//   BASE=http://localhost:3000 VO=<dir with <scene>.wav + durations.json> OUT=<dir> node scripts/demo-video-vo.cjs
// Needs Playwright with Chromium, and ffmpeg on PATH.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE || 'http://localhost:3000';
const VO = process.env.VO;
const OUT = process.env.OUT || path.join(require('os').tmpdir(), 'orbit-demo-vo');
const D = JSON.parse(fs.readFileSync(path.join(VO, 'durations.json'), 'utf8'));
const VIEW = { width: 390, height: 844 };
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
fs.mkdirSync(OUT, { recursive: true });

let t0 = 0;
const now = () => (Date.now() - t0) / 1000;
const segs = [];
const pause = (p, ms) => p.waitForTimeout(ms);
async function scene(page, key, fn) {
  const s = { key, start: now() };
  log('scene', key);
  await fn();
  const need = (D[key] || 0) + 0.7;
  const el = now() - s.start;
  if (el < need) await pause(page, (need - el) * 1000);
  s.end = now();
  segs.push(s);
}

async function newWallet(ctx) {
  const page = await ctx.newPage();
  await page.addInitScript(() => localStorage.setItem('orbit.install.dismissed', '1'));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  return page;
}
async function signup(page, name, cur) {
  await page.goto(BASE + '/onboard');
  await page.fill('#name', name);
  await page.click('button:has-text("Continue")');
  await page.click('button:has-text("Continue")');
  await page.click(`[role=radio]:has-text("${cur}")`);
  await page.click('button:has-text("Create passkey")');
  await page.waitForURL('**/home', { timeout: 120000 });
  await page.click('button:has-text("Add test USDC")');
  await page.waitForSelector('text=test USDC to your wallet', { timeout: 90000 });
}
async function act(page, buttonText, okText) {
  await page.click(`button:has-text("${buttonText}")`);
  await Promise.race([
    page.waitForSelector(`[role=status]:has-text("${okText}")`, { timeout: 150000 }),
    page.waitForSelector('[role=status][data-kind=err]', { timeout: 150000 }).then(async (e) => { throw new Error('error toast: ' + await e.innerText()); }),
  ]);
  log('✔', buttonText);
}
async function swipe(page) {
  const deck = page.locator('[aria-roledescription=cards]');
  const b = await deck.boundingBox();
  const y = b.y + b.height / 2;
  await page.mouse.move(b.x + b.width * 0.75, y);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) { await page.mouse.move(b.x + b.width * 0.75 - i * 18, y + i); await pause(page, 16); }
  await page.mouse.up();
}

(async () => {
  const browser = await chromium.launch();
  const off = () => browser.newContext({ viewport: VIEW });
  // Others sign up first, off camera.
  const lupe = await newWallet(await off()); await signup(lupe, 'Lupe', 'MXN');
  const raj = await newWallet(await off()); await signup(raj, 'Raj', 'INR');
  log('Lupe and Raj ready');

  const cam = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 2, isMobile: true, hasTouch: true, recordVideo: { dir: OUT, size: { width: VIEW.width * 2, height: VIEW.height * 2 } } });
  const ada = await newWallet(cam);
  t0 = Date.now();
  await ada.goto(BASE); await ada.waitForSelector('[aria-roledescription=cards]');

  await scene(ada, 'hook', async () => {
    await pause(ada, 3500);
    await ada.locator('[aria-roledescription=cards]').scrollIntoViewIfNeeded();
    await ada.evaluate(() => window.scrollBy({ top: -60 }));
    await pause(ada, 2500); await swipe(ada); await pause(ada, 2500); await swipe(ada); await pause(ada, 1500);
  });

  await ada.goto(BASE + '/onboard');
  await scene(ada, 'signup', async () => {
    await pause(ada, 600); await ada.fill('#name', 'Ada'); await pause(ada, 500);
    await ada.click('button:has-text("Continue")'); await pause(ada, 900);
    await ada.click('button:has-text("Continue")'); await pause(ada, 500);
    await ada.click('[role=radio]:has-text("NGN")'); await pause(ada, 700);
    await ada.click('button:has-text("Create passkey")');
    await ada.waitForURL('**/home', { timeout: 120000 });
  });
  await scene(ada, 'faucet', async () => {
    await pause(ada, 500);
    await ada.click('button:has-text("Add test USDC")');
    await ada.waitForSelector('text=test USDC to your wallet', { timeout: 90000 });
    await pause(ada, 1500);
  });

  await ada.goto(BASE + '/create');
  await scene(ada, 'create', async () => {
    await pause(ada, 500); await ada.fill('#cname', 'Cousins across borders'); await pause(ada, 600);
    await ada.click('button:has-text("Continue")'); await pause(ada, 800);
    await ada.fill('#amt', '5'); await pause(ada, 400);
    await ada.locator('input[type=range]').fill('3'); await pause(ada, 400);
    await ada.click('[role=radio]:has-text("2 min (demo)")'); await pause(ada, 600);
    await ada.click('button:has-text("Continue")');
  });
  await scene(ada, 'review', async () => {
    await pause(ada, 4500);
    await ada.click('button:has-text("Create and lock")');
    await ada.waitForURL('**/c/**', { timeout: 150000 });
    await pause(ada, 1000);
  });
  const url = ada.url().split('?')[0];
  const invite = url + '#n=' + encodeURIComponent('Cousins across borders');
  for (const p of [lupe, raj]) {
    await p.goto(invite);
    await p.waitForSelector('text=Before you join', { timeout: 60000 });
    await p.check('input[type=checkbox]');
    await act(p, 'Join', "You're in");
  }
  await ada.goto(url); await ada.waitForSelector('button:has-text("Start orbit"):not([disabled])', { timeout: 90000 });
  await scene(ada, 'start', async () => { await pause(ada, 1800); await act(ada, 'Start orbit', 'Orbit started'); });
  await scene(ada, 'pay', async () => { await pause(ada, 600); await act(ada, 'Pay ', 'Paid.'); });
  await lupe.goto(url); await lupe.waitForSelector('button:has-text("Pay ")', { timeout: 60000 });
  await act(lupe, 'Pay ', 'Paid.');
  await ada.reload(); await ada.waitForSelector("text=You've paid", { timeout: 60000 });
  await scene(ada, 'paid2', async () => { await pause(ada, 2500); });

  await ada.waitForTimeout(125000);
  await ada.reload(); await ada.waitForSelector('text=The deadline has passed.', { timeout: 60000 });
  await scene(ada, 'deadline', async () => {
    await pause(ada, 1500);
    await act(ada, 'Send ', 'Payout sent');
    await pause(ada, 1200);
    await ada.getByText('owes', { exact: false }).first().scrollIntoViewIfNeeded().catch(() => {});
    await pause(ada, 2500);
  });

  for (const r of [2, 3]) {
    for (const p of [lupe, raj]) {
      await p.goto(url); await p.waitForSelector('button:has-text("Pay ")', { timeout: 60000 });
      await act(p, 'Pay ', 'Paid.');
    }
    await ada.goto(url); await ada.waitForSelector('button:has-text("Pay ")', { timeout: 60000 });
    await scene(ada, 'round' + r, async () => {
      await pause(ada, 600);
      await act(ada, 'Pay ', 'Paid.');
      await ada.waitForSelector('button:has-text("Send ")', { timeout: 60000 });
      await act(ada, 'Send ', 'Payout sent');
      await pause(ada, 1500);
    });
  }
  await ada.goto(url); await ada.waitForSelector('button:has-text("Close and return deposits")', { timeout: 60000 });
  await scene(ada, 'close', async () => {
    await pause(ada, 800);
    await act(ada, 'Close and return deposits', 'Orbit closed.');
    await pause(ada, 1000); await ada.mouse.wheel(0, 700); await pause(ada, 1500);
  });
  await ada.goto(BASE + '/activity'); await ada.waitForSelector('h1', { timeout: 60000 }); await ada.waitForLoadState('networkidle').catch(() => {}); await pause(ada, 1500);
  await scene(ada, 'receipts', async () => { await pause(ada, 1000); await ada.mouse.wheel(0, 400); });
  await ada.goto(BASE + '/proof'); await ada.waitForSelector('text=The books balance', { timeout: 60000 });
  await scene(ada, 'proof', async () => { await pause(ada, 2500); await ada.mouse.wheel(0, 500); await pause(ada, 1500); });

  const video = await ada.video().path();
  await cam.close(); await browser.close();
  fs.writeFileSync(path.join(OUT, 'segments.json'), JSON.stringify(segs, null, 2));

  // Keep only the scenes, in order, and place each voice line at its scene's start.
  let vf = '', cat = '', af = '', mix = '', at = 0, n = 0;
  const inputs = ['-i', video];
  segs.forEach((s, i) => {
    vf += `[0:v]trim=${s.start.toFixed(3)}:${s.end.toFixed(3)},setpts=PTS-STARTPTS[v${i}];`;
    cat += `[v${i}]`;
    if (fs.existsSync(path.join(VO, s.key + '.wav'))) {
      inputs.push('-i', path.join(VO, s.key + '.wav')); n++;
      const ms = Math.round((at + 0.3) * 1000);
      af += `[${n}:a]adelay=${ms}|${ms}[a${n}];`; mix += `[a${n}]`;
    }
    s.at = at; at += s.end - s.start;
  });
  const dl = segs.find((s) => s.key === 'deadline').at;
  const font = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
  const fc = `${vf}${cat}concat=n=${segs.length}:v=1:a=0,drawtext=fontfile=${font}:text='2-minute wait cut':x=(w-tw)/2:y=h*0.06:fontsize=34:fontcolor=0x183d32:box=1:boxcolor=0xf6f3ea@0.92:boxborderw=14:enable='between(t,${dl.toFixed(2)},${(dl + 2.5).toFixed(2)})'[v];` +
    `${af}${mix}amix=inputs=${n}:normalize=0:duration=longest,apad,loudnorm=I=-16:TP=-1.5[a]`;
  const mp4 = path.join(OUT, 'orbit-demo-narrated.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', fc, '-map', '[v]', '-map', '[a]', '-t', at.toFixed(2),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-r', '30', '-crf', '20', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', mp4], { stdio: 'inherit' });
  log('NARRATED DEMO WRITTEN', mp4, `${at.toFixed(1)}s`);
})().catch((e) => { console.error(e); process.exit(1); });
