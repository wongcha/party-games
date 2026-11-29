// Cheat in the browser: host + 1 friend (2 tabs over ?local=1) + 2 bots, one full round.
// Plays honest-or-bluff moves, calls "Cheat!" now and then, checks the reveal and the result screen.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8080/';
const OUT = process.env.OUT || '.';
const MODE = process.env.MODE || 'up';
const browser = await chromium.launch();
const errors = [];
const watch = (p, who) => {
  p.on('pageerror', (e) => errors.push(who + ': ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('fonts')) errors.push(who + ': ' + m.text()); });
};
const [W, H] = (process.env.VIEW || '390x844').split('x').map(Number);
const LANG = process.env.LANG_UI || 'en';
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
const A = await ctx.newPage(); watch(A, 'A');
await A.goto(BASE + '?local=1');
await A.evaluate((l) => localStorage.setItem('pg-lang', l), LANG);
await A.reload();
await A.fill('#name', 'Ann');
await A.click('[data-game=cheat]');
await A.waitForSelector('.code');
const link = await A.textContent('.link');
await A.click('details.opts summary');
await A.selectOption('[data-opt=rounds]', '2'); // 1 round
await A.waitForTimeout(200);
await A.selectOption('[data-opt=callWindow]', '2'); // 4 s
await A.waitForTimeout(200);
if (MODE !== 'up') { await A.selectOption('[data-opt=mode]', MODE === 'updown' ? '1' : '2'); await A.waitForTimeout(200); }

const B = await ctx.newPage(); watch(B, 'B');
// a fresh device: no remembered name
await B.addInitScript(() => { if (!sessionStorage.getItem('fresh')) { localStorage.removeItem('pg-name'); sessionStorage.setItem('fresh', '1'); } });
await B.goto(link);
await B.waitForSelector('#name');
await B.fill('#name', 'Bo');
await B.click('#go');
await B.waitForSelector('.players li');
await A.click('[data-bot=medium]');
await A.click('[data-bot=hard]');
await A.waitForFunction(() => document.querySelectorAll('.players li').length === 4);
await A.waitForTimeout(300);
await A.screenshot({ path: `${OUT}/cheat-lobby.png` });
await A.click('#start', { force: true });
await A.waitForSelector('.sl-hand .card');
await B.waitForSelector('.sl-hand .card');
await A.waitForTimeout(800);
await A.screenshot({ path: `${OUT}/cheat-game.png` });

const handOf = async (P) => P.$$eval('.sl-hand .card', (cs) => cs.map((c) => c.dataset.card));
const h1 = await handOf(A), h2 = await handOf(B);
if (h1.some((c) => h2.includes(c))) errors.push('hands overlap');

const shots = { challenge: false, reveal: false, myturn: false, lie: false };
let calls = 0;
async function step(P, who) {
  if (await P.locator('[data-act=call]').count()) {
    if (!shots.challenge && who === 'A') { shots.challenge = true; await P.screenshot({ path: `${OUT}/cheat-challenge.png` }); }
    const call = Math.random() < 0.35;
    if (call) calls++;
    await P.click(call ? '[data-act=call]' : '[data-act=believe]', { timeout: 1500 }).catch(() => {});
    return true;
  }
  const play = P.locator('[data-act=play]');
  if (!(await play.count())) return false;
  if (await P.locator('[data-act=pass]').count() && Math.random() < 0.3) { await P.click('[data-act=pass]', { timeout: 1500 }).catch(() => {}); return true; }
  const chip = P.locator('.ch-rank.have').first();
  if (await P.locator('.ch-rank').count()) {
    if (await chip.count()) await chip.click(); else await P.locator('.ch-rank').first().click();
  }
  const truth = P.locator('.sl-hand .card.ch-true');
  const n = await truth.count();
  if (n) { for (let i = 0; i < Math.min(n, 4); i++) await truth.nth(i).click(); }
  else {
    await P.locator('.sl-hand .card').first().click();
    if (!shots.lie && who === 'A') {
      shots.lie = true;
      const txt = await play.textContent();
      if (LANG === 'en' && !txt.includes('bluff')) errors.push('bluff label missing: ' + txt);
      await P.screenshot({ path: `${OUT}/cheat-bluff.png` });
    }
  }
  if (!shots.myturn && who === 'A') { shots.myturn = true; await P.screenshot({ path: `${OUT}/cheat-myturn.png` }); }
  if (await play.isDisabled()) { errors.push(who + ': play disabled with cards selected'); return false; }
  await play.click({ timeout: 1500 }).catch(() => {});
  return true;
}

const t0 = Date.now();
let reveals = 0;
let lastRv = '';
while (Date.now() - t0 < 9 * 60 * 1000) {
  if (await A.locator('.d-modal:not(.hidden) .sl-ranks').count()) break;
  const rv = A.locator('.ch-reveal:not(.hidden)');
  if (await rv.count()) {
    const html = await rv.innerHTML();
    if (html !== lastRv) {
      lastRv = html; reveals++;
      if (!shots.reveal) { shots.reveal = true; await A.waitForTimeout(2900); await A.screenshot({ path: `${OUT}/cheat-reveal.png` }); }
    }
  }
  const a = await step(A, 'A');
  const b = await step(B, 'B');
  if (!a && !b) await A.waitForTimeout(250);
}
await A.waitForSelector('.d-modal:not(.hidden) .sl-ranks', { timeout: 20000 });
await B.waitForSelector('.d-modal:not(.hidden) .sl-ranks', { timeout: 20000 });
await A.waitForTimeout(2500);
await A.screenshot({ path: `${OUT}/cheat-result.png` });
const rows = await A.$$eval('.sl-ranks li', (l) => l.length);
if (rows !== 4) errors.push('result rows ' + rows);
// a view must never carry pile cards: check the guest's last network-free view via the DOM (no face-up pile cards)
if (await B.locator('.ch-stack .card:not(.back)').count()) errors.push('pile shows face-up cards');
// rematch
await A.click('[data-x=next]');
await A.waitForFunction(() => !document.querySelector('.d-modal:not(.hidden) .sl-ranks'));
await A.waitForSelector('.sl-hand .card');
await A.waitForTimeout(500);
await A.screenshot({ path: `${OUT}/cheat-rematch.png` });

console.log(JSON.stringify({ mode: MODE, seconds: Math.round((Date.now() - t0) / 1000), reveals, calls, shots, errors }, null, 1));
await browser.close();
process.exit(errors.length ? 1 : 0);
