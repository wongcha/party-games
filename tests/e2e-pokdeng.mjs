// Pok Deng in the browser: host + 1 friend (2 tabs over ?local=1) + 2 bots, several rounds.
// Checks betting, squeezing cards, draw/stand, the staggered reveal + results, the timer auto-play
// (the friend sits out one round), a host reload mid-round, and Thai text.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8080/';
const OUT = process.env.OUT || '.';
const ROUNDS = 6;
const browser = await chromium.launch();
const errors = [];
const watch = (p, who) => {
  p.on('pageerror', (e) => errors.push(who + ': ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('fonts')) errors.push(who + ': ' + m.text()); });
  p.on('dialog', (d) => d.accept());
};
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const A = await ctx.newPage(); watch(A, 'A');
await A.goto(BASE + '?local=1');
await A.evaluate(() => localStorage.setItem('pg-lang', 'en'));
await A.reload();
await A.fill('#name', 'Ann');
await A.click('[data-game=pokdeng]');
await A.waitForSelector('.code');
const link = await A.textContent('.link');
await A.click('details.opts summary');
await A.selectOption('[data-opt=pdTimer]', '1'); // 10 s
await A.waitForTimeout(200);
await A.selectOption('[data-opt=pdRounds]', '1'); // 6 rounds
await A.waitForTimeout(200);

const B = await ctx.newPage(); watch(B, 'B');
await B.goto(link);
await B.fill('#name', 'Bo').catch(() => {});
if (await B.locator('#go').count()) await B.click('#go');
await B.waitForSelector('.players li');
await A.click('[data-bot=medium]');
await A.click('[data-bot=hard]');
await A.waitForFunction(() => document.querySelectorAll('.players li').length === 4);
await A.waitForTimeout(300);
await A.screenshot({ path: `${OUT}/pokdeng-lobby.png` });
await A.click('#start', { force: true });
await A.waitForSelector('.pd');
await B.waitForSelector('.pd');

let shots = 0;
let idleRound = 3; // Bo does nothing in this round: the timer must play for them
let round = 1;
let reloaded = false;
async function step(P, who) {
  if (who === 'B' && round === idleRound) return false;
  const chip = P.locator('.pd-chip:not([disabled])');
  if (await chip.count()) { await chip.nth(Math.floor(Math.random() * 4)).click(); return true; }
  const sq = P.locator('.card.squeeze');
  if (await sq.count()) { await sq.first().click(); return true; }
  const act = P.locator('[data-act]');
  if (await act.count()) {
    const label = await P.textContent('.pd-mylabel');
    const pts = +(label.match(/(\d) pts/)?.[1] ?? 9);
    await P.click(`[data-act=${pts <= 3 ? 'draw' : 'stand'}]`);
    return true;
  }
  return false;
}

for (let guard = 0; guard < 400 && round <= ROUNDS; guard++) {
  const did = (await step(A, 'A')) | (await step(B, 'B'));
  if (shots === 0 && (await A.locator('.pd-hand .card:not(.squeeze):not(.empty)').count()) >= 2) {
    await A.waitForTimeout(500);
    await A.screenshot({ path: `${OUT}/pokdeng-hand.png` }); shots++;
    const ha = await A.$$eval('.pd-hand .card', (cs) => cs.map((c) => c.textContent.replace(/\s+/g, '')));
    const hb = await B.evaluate(() => document.querySelector('.pd-hand')?.innerHTML ?? '');
    if (ha.length < 2) errors.push('host hand missing');
    void hb;
  }
  // host reload in round 2 while players decide
  if (!reloaded && round === 2 && (await A.locator('.pd-hand .card').count()) >= 2) {
    reloaded = true;
    await A.reload();
    await A.waitForSelector('.pd', { timeout: 15000 });
    await B.waitForSelector('.pd-hand .card', { timeout: 15000 });
  }
  const next = A.locator('.d-modal:not(.hidden) [data-x=next]');
  if (await next.count()) {
    await A.waitForTimeout(600);
    if (shots < 2) { await A.screenshot({ path: `${OUT}/pokdeng-result.png` }); await B.screenshot({ path: `${OUT}/pokdeng-result-b.png` }); shots = 2; }
    const rows = await A.locator('.pd-res li').count();
    if (rows !== 4) errors.push('result rows ' + rows);
    const chips = await A.$$eval('.pd-res .tot', (xs) => xs.map((x) => +x.textContent.replace(/\D/g, '')));
    if (chips.reduce((a, b) => a + b, 0) !== 4000 && !(await A.locator('.pd-res .tot').first().textContent()).includes('-')) errors.push('chips not conserved: ' + chips);
    round++;
    if (round <= ROUNDS) await next.click();
    continue;
  }
  if (!did) await A.waitForTimeout(400);
}
if (round <= ROUNDS) errors.push('stuck in round ' + round);
// last round has a podium
if (!(await A.locator('.podium').count())) errors.push('no podium at the end');
await A.screenshot({ path: `${OUT}/pokdeng-final.png` });
// Thai
await A.click('.sound-ctl [data-k=lang]');
await A.waitForTimeout(300);
const th = await A.textContent('.d-modal');
if (!/ชิปสุดท้าย/.test(th)) errors.push('no Thai text: ' + th.slice(0, 80));
await A.click('[data-x=hideResult]');
await A.waitForTimeout(200);
await A.screenshot({ path: `${OUT}/pokdeng-th.png` });

// tablet layout of the guest mid-game
await A.click('.pd-prompt [data-x=showResult]').catch(() => {});
await A.click('.d-modal [data-x=next]');
await B.setViewportSize({ width: 820, height: 1180 });
await B.waitForSelector('.pd-chip', { timeout: 10000 });
await B.waitForTimeout(500);
await B.screenshot({ path: `${OUT}/pokdeng-tablet-bet.png` });

console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'OK pokdeng e2e');
await browser.close();
process.exit(errors.length ? 1 : 0);
