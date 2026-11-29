// Slave in the browser: host + 1 friend (2 tabs over ?local=1) + 2 bots, 2 rounds incl. card exchange.
// Also checks the lobby options panel, a rejected move clearing the selection, and reactions.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8080/';
const OUT = process.env.OUT || '.';
const browser = await chromium.launch();
const errors = [];
const watch = (p, who) => {
  p.on('pageerror', (e) => errors.push(who + ': ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('fonts')) errors.push(who + ': ' + m.text()); });
};
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const A = await ctx.newPage(); watch(A, 'A');
await A.goto(BASE + '?local=1');
await A.evaluate(() => localStorage.setItem('pg-lang', 'en'));
await A.reload();
await A.fill('#name', 'Ann');
await A.click('[data-game=slave]');
await A.waitForSelector('.code');
const link = await A.textContent('.link');
// options panel: set 2 rounds? (choices 3/5/8/0) → 3 rounds; turn timer 60
await A.click('details.opts summary');
await A.selectOption('[data-opt=rounds]', '0'); // index 0 = 3 rounds
await A.waitForTimeout(200);
await A.selectOption('[data-opt=turnTimer]', '3'); // 60 s
await A.waitForTimeout(200);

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
const optText = await B.textContent('.opts');
if (!optText.includes('60 s') || !optText.includes('3')) errors.push('options not shown to guest: ' + optText);
await A.waitForTimeout(400);
await A.screenshot({ path: `${OUT}/slave-lobby.png` });
await A.click('#start', { force: true });
await A.waitForSelector('.sl-hand .card');
await B.waitForSelector('.sl-hand .card');
await A.waitForTimeout(900);
await A.screenshot({ path: `${OUT}/slave-game.png` });

const handOf = async (P) => P.$$eval('.sl-hand .card', (cs) => cs.map((c) => c.dataset.card));
const h1 = await handOf(A), h2 = await handOf(B);
if (h1.some((c) => h2.includes(c))) errors.push('hands overlap');

let rejectedChecked = false;
let emoted = false;
// one step for a human page: exchange → give lowest; my turn → maybe test a rejected move, else hint/play or pass
async function step(P, who) {
  if (await P.locator('.d-modal:not(.hidden) [data-x=close]').count()) { await P.click('.d-modal [data-x=close]', { timeout: 2000 }).catch(() => {}); return true; }
  const give = P.locator('[data-act=give]');
  if (await give.count()) {
    const need = +(await P.textContent('.sl-prompt')).match(/pick (\d+)/)[1];
    const cards = P.locator('.sl-hand .card');
    for (let i = 0; i < need; i++) await cards.nth(i).click();
    await P.click('[data-act=give]', { force: true });
    return true;
  }
  const play = P.locator('[data-act=play]');
  if (!(await play.count())) return false;
  const pass = P.locator('[data-act=pass]');
  if (!rejectedChecked && (await pass.count())) {
    // force a rejected move: select a dim (unplayable) card and send it via the button state
    const dim = P.locator('.sl-hand .card.dim').first();
    if (await dim.count()) {
      await dim.click();
      const disabled = await play.isDisabled();
      if (!disabled) errors.push(who + ': play enabled for an unplayable card');
      await dim.click();
      if (await P.locator('.sl-hand .card.sel').count()) errors.push(who + ': deselect failed');
      rejectedChecked = true;
    }
  }
  const hint = P.locator('[data-x=hint]');
  if (await hint.count()) {
    await hint.click();
    await P.click('[data-act=play]', { force: true });
    // selection must be cleared at once
    if (await P.locator('.sl-hand .card.sel').count()) errors.push(who + ': selection not cleared after play');
  } else if (await pass.count()) await pass.click({ force: true });
  if (!emoted) { await P.click('[data-emo="😂"]'); emoted = true; }
  return true;
}

let rounds = 0, shots = 0;
const t0 = Date.now();
while (Date.now() - t0 < 300000) {
  const final = await A.locator('.d-modal:not(.hidden) .podium').count();
  if (final) break;
  if (await A.locator('.d-modal:not(.hidden) .sl-ranks').count()) {
    rounds++;
    await A.waitForTimeout(1500);
    await A.screenshot({ path: `${OUT}/slave-result-${rounds}.png` });
    await A.click('[data-x=next]');
    await A.waitForTimeout(600);
    continue;
  }
  const a = await step(A, 'A');
  const b = await step(B, 'B');
  if (!a && !b) await A.waitForTimeout(150);
  if (shots === 0 && (await A.locator('.sl-play .card').count()) >= 2) { await A.waitForTimeout(500); await A.screenshot({ path: `${OUT}/slave-mid.png` });
    await A.setViewportSize({ width: 1024, height: 768 }); await A.waitForTimeout(300);
    await A.screenshot({ path: `${OUT}/slave-tablet.png` });
    await A.setViewportSize({ width: 390, height: 844 }); shots++; }
  if (shots === 1 && await A.locator('.d-modal:not(.hidden) .sl-exc').count()) { await A.screenshot({ path: `${OUT}/slave-exchange.png` }); shots++; }
}
await A.waitForTimeout(2500);
await A.screenshot({ path: `${OUT}/slave-final.png` });
console.log('rounds', rounds + 1, 'final shown', await A.locator('.podium').count() > 0);
// Thai screen
await B.evaluate(() => document.querySelector('.sound-ctl .lang').click());
await B.waitForTimeout(300);
await B.screenshot({ path: `${OUT}/slave-final-th.png` });
console.log('errors', errors);
await browser.close();
process.exit(errors.length ? 1 : 0);
