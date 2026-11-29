// Host plays alone against bots (works fully offline with ?local=1).
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8080/';
const OUT = process.env.OUT || '.';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const errors = [];
const A = await ctx.newPage();
A.on('pageerror', (e) => errors.push(e.message));
A.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('fonts')) errors.push(m.text()); });
await A.goto(BASE + '?local=1');
await A.waitForTimeout(600);
await A.screenshot({ path: `${OUT}/home.png` });
await A.fill('#name', 'Ann');
await A.click('[data-game=dummy]');
await A.waitForSelector('.code');
await A.click('[data-bot=easy]');
await A.click('[data-bot=hard]');
await A.waitForFunction(() => document.querySelectorAll('.players li').length === 3);
await A.waitForTimeout(600);
await A.screenshot({ path: `${OUT}/lobby.png` });
await A.click('#start', { force: true });
await A.waitForSelector('.d-hand .card');
await A.waitForTimeout(800);
await A.screenshot({ path: `${OUT}/game.png` });
let turns = 0, shot = false;
const t0 = Date.now();
while (Date.now() - t0 < 240000) {
  if (await A.locator('.d-modal .score').count()) break;
  const draw = A.locator('[data-act=draw]');
  if (await draw.count()) {
    const ending = (await draw.textContent()).includes('End round');
    await draw.click();
    if (ending) continue;
    await A.waitForSelector('[data-act=discard]');
    await A.locator('.d-hand .card').first().click();
    await A.click('[data-act=discard]');
    turns++;
    if (turns === 5 && !shot) { await A.waitForTimeout(1500); await A.screenshot({ path: `${OUT}/game-mid.png` }); shot = true; }
  } else await A.waitForTimeout(200);
}
console.log('host turns', turns);
await A.waitForSelector('.d-modal .score', { timeout: 60000 });
await A.waitForTimeout(700);
await A.screenshot({ path: `${OUT}/result.png` });
console.log(await A.textContent('.d-modal h2'));
console.log('errors', errors);
await browser.close();
