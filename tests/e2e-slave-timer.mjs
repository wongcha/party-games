// Slave: an idle player is auto-played when the 20 s turn timer runs out, and the host can reload mid-game.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8080/';
const browser = await chromium.launch();
const errors = [];
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const A = await ctx.newPage();
A.on('pageerror', (e) => errors.push(e.message));
await A.goto(BASE + '?local=1');
await A.evaluate(() => localStorage.setItem('pg-lang', 'en'));
await A.reload();
await A.fill('#name', 'Ann');
await A.click('[data-game=slave]');
await A.waitForSelector('.code');
await A.click('details.opts summary');
await A.selectOption('[data-opt=turnTimer]', '1'); // 20 s
await A.click('[data-bot=easy]');
await A.click('[data-bot=easy]');
await A.waitForFunction(() => document.querySelectorAll('.players li').length === 3);
await A.click('#start', { force: true });
await A.waitForSelector('.sl-hand .card');
// wait for our turn, then do nothing
await A.waitForSelector('[data-act=play]', { timeout: 30000 });
const before = await A.$$eval('.sl-hand .card', (c) => c.length);
const log0 = await A.textContent('.sl-ticker');
// reload the host tab while it is our turn: the room and the deadline must survive
await A.reload();
await A.waitForSelector('.sl-hand .card', { timeout: 20000 });
const afterReload = await A.$$eval('.sl-hand .card', (c) => c.length);
if (afterReload !== before) errors.push(`hand changed on reload ${before} -> ${afterReload}`);
const t0 = Date.now();
await A.waitForFunction((l) => {
  const tk = document.querySelector('.sl-ticker')?.textContent ?? '';
  return tk !== l && /Ann (passed|played)/.test(tk);
}, log0, { timeout: 30000 });
console.log('auto-played after', Math.round((Date.now() - t0) / 1000), 's:', (await A.textContent('.sl-ticker .latest')).trim());
console.log('errors', errors);
await browser.close();
process.exit(errors.length ? 1 : 0);
