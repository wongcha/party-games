// Browser test using ?local=1 (BroadcastChannel between tabs). Serve the repo root
// on :8080 first:  python3 -m http.server 8080
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8080/';
const OUT = process.env.OUT || '.';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const errors = [];
const page = async (label) => {
  const p = await ctx.newPage();
  await p.addInitScript(() => localStorage.removeItem('pg-name')); // tabs share localStorage here
  p.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(`${label} console: ${m.text()}`); });
  return p;
};
const A = await page('host');
await A.goto(BASE + '?local=1');
await A.fill('#name', 'Ann');
await A.click('[data-game=dummy]');
await A.waitForSelector('.code');
const code = (await A.textContent('.code')).trim();
console.log('room', code);
const B = await page('bo');
await B.goto(`${BASE}?room=${code}&local=1`);
await B.fill('#name', 'Bo');
await B.click('#go');
try { await B.waitForSelector('.players li:nth-child(2)', { timeout: 8000 }); } catch (e) { console.log('B:', await B.textContent('body')); console.log('A:', await A.textContent('.players')); console.log(errors); throw e; }
const C = await page('cee');
await C.goto(`${BASE}?room=${code}&local=1`);
await C.fill('#name', 'Cee');
await C.click('#go');
await A.waitForFunction(() => document.querySelectorAll('.players li').length === 3);
await A.screenshot({ path: `${OUT}/lobby.png` });
await A.click('#start', { force: true });
await Promise.all([A, B, C].map((p) => p.waitForSelector('.d-hand .card')));
for (const p of [A, B, C]) console.log('hand size', await p.locator('.d-hand .card').count());
await B.screenshot({ path: `${OUT}/game-start.png` });

// out-of-turn guard: whoever is not on turn has no action buttons
let turns = 0;
const pages = [A, B, C];
while (turns < 200) {
  let acted = false;
  for (const p of pages) {
    if (await p.locator('.d-modal .score').count()) { acted = 'ended'; break; }
    const draw = p.locator('[data-act=draw]');
    if (await draw.count()) {
      const ending = (await draw.textContent()).includes('End round');
      await draw.click();
      if (ending) { acted = 'ended'; break; }
      try { await p.waitForSelector('[data-act=discard]', { timeout: 5000 }); } catch (e) { for (const q of pages) console.log('PROMPT', await q.textContent('.d-prompt'), await q.textContent('.d-round')); console.log(errors); throw e; }
      await p.locator('.d-hand .card').first().click();
      await p.click('[data-act=discard]');
      turns++; acted = true;
      await p.waitForTimeout(30);
      if (turns === 4) await p.screenshot({ path: `${OUT}/mid-game.png` });
    }
  }
  if (acted === 'ended') break;
  if (!acted) await A.waitForTimeout(100);
}
console.log('turns played', turns);
await A.waitForSelector('.d-modal .score');
await A.screenshot({ path: `${OUT}/round-end.png` });
await A.click('[data-x=next]');
await B.waitForFunction(() => document.querySelector('.d-round')?.textContent.includes('Round 2'));
console.log('round 2 started on client');
// host reload keeps the game
await A.reload();
await A.waitForSelector('.d-hand .card');
await B.waitForFunction(() => !document.querySelector('.status-bar'));
console.log('host reload ok, round:', await A.textContent('.d-round'));
console.log('errors', errors);
await browser.close();
