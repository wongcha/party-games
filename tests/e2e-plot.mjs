// Palace Plot in the browser: host + 1 friend (2 tabs over ?local=1) + 2 bots, one full round and a rematch.
// Picks actions (honest or bluff), challenges and blocks now and then, checks reveals, exile and the result screen.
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
const [W, H] = (process.env.VIEW || '390x844').split('x').map(Number);
const LANG = process.env.LANG_UI || 'en';
const BOTS = +(process.env.BOTS || 2);
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
const A = await ctx.newPage(); watch(A, 'A');
await A.goto(BASE + '?local=1');
await A.evaluate((l) => localStorage.setItem('pg-lang', l), LANG);
await A.reload();
await A.fill('#name', 'Ann');
await A.click('[data-game=plot]');
await A.waitForSelector('.code');
const link = await A.textContent('.link');
await A.click('details.opts summary');
await A.selectOption('[data-opt=rounds]', '2'); // 1 round
await A.waitForTimeout(200);
await A.selectOption('[data-opt=ppRespond]', '1'); // 5 s
await A.waitForTimeout(200);

const B = await ctx.newPage(); watch(B, 'B');
await B.addInitScript(() => { if (!sessionStorage.getItem('fresh')) { localStorage.removeItem('pg-name'); sessionStorage.setItem('fresh', '1'); } });
await B.goto(link);
await B.waitForSelector('#name');
await B.fill('#name', 'Bo');
await B.click('#go');
await B.waitForSelector('.players li');
const levels = ['medium', 'hard', 'easy', 'medium', 'hard', 'easy'];
for (let i = 0; i < BOTS; i++) await A.click(`[data-bot=${levels[i]}]`);
await A.waitForFunction((n) => document.querySelectorAll('.players li').length === n, 2 + BOTS);
await A.waitForTimeout(300);
await A.screenshot({ path: `${OUT}/plot-lobby.png` });
await A.click('#start', { force: true });
await A.waitForSelector('.pp-mine .pp-card');
await B.waitForSelector('.pp-mine .pp-card');
await A.waitForTimeout(800);
await A.screenshot({ path: `${OUT}/plot-game.png` });

const shots = { myturn: false, target: false, respond: false, block: false, reveal: false, lose: false, ghost: false };
const stats = { actions: 0, challenges: 0, blocks: 0 };
const toasts = [];
async function step(P, who) {
  // ghost: bet
  const bet = P.locator('[data-bet]');
  if (await bet.count()) {
    if (!shots.ghost) { shots.ghost = true; await P.screenshot({ path: `${OUT}/plot-ghost.png` }); }
    await bet.first().click({ timeout: 1500 }).catch(() => {});
    return true;
  }
  // lose an ally
  const lose = P.locator('.pp-card.losing');
  if (await lose.count()) {
    if (!shots.lose) { shots.lose = true; await P.screenshot({ path: `${OUT}/plot-lose.png` }); }
    await lose.first().click({ timeout: 1500 }).catch(() => {});
    return true;
  }
  // answer a claim / block
  if (await P.locator('[data-r=allow]').count()) {
    const canBlock = await P.locator('[data-r=block]').count();
    const canCh = await P.locator('[data-r=challenge]').count();
    if (canBlock && !shots.block) { shots.block = true; await P.screenshot({ path: `${OUT}/plot-block.png` }); }
    else if (!shots.respond && who === 'A') { shots.respond = true; await P.screenshot({ path: `${OUT}/plot-respond.png` }); }
    const r = Math.random();
    let pick = 'allow';
    if (canBlock && r < 0.5) pick = 'block'; else if (canCh && r < 0.7) pick = 'challenge';
    const ok = await P.click(`[data-r=${pick}]`, { timeout: 1500, force: true }).then(() => true, () => false);
    if (ok && pick === 'challenge') stats.challenges++;
    if (ok && pick === 'block') stats.blocks++;
    return true;
  }
  // pick a target / a card to pray with
  if (await P.locator('.pp-tbtn').count()) {
    if (!shots.target && who === 'A') { shots.target = true; await P.screenshot({ path: `${OUT}/plot-target.png` }); }
    await P.locator('.pp-tbtn').first().click({ timeout: 1500 }).catch(() => {});
    return true;
  }
  if (await P.locator('.pp-card.pickable').count()) { await P.locator('.pp-card.pickable').first().click({ timeout: 1500 }).catch(() => {}); return true; }
  // my turn: an action
  const acts = P.locator('.pp-act:not([disabled])');
  const n = await acts.count();
  if (!n) return false;
  if (!shots.myturn && who === 'A') { shots.myturn = true; await P.screenshot({ path: `${OUT}/plot-myturn.png` }); }
  const names = await acts.evaluateAll((bs) => bs.map((b) => b.dataset.a));
  const pref = ['curse', 'rob', 'trade', 'patrol', 'alms', 'revolt', 'farm', 'pray'].filter((a) => names.includes(a));
  const choice = Math.random() < 0.6 ? pref[0] : names[Math.floor(Math.random() * names.length)];
  await P.click(`.pp-act[data-a=${choice}]`, { timeout: 1500 }).catch(() => {});
  stats.actions++;
  return true;
}

for (const [P, who] of [[A, 'A'], [B, 'B']]) {
  await P.exposeFunction('reportToast', (x) => toasts.push(who + ': ' + x));
  await P.evaluate(() => new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => n.classList?.contains('toast') && window.reportToast(n.className + ' ' + n.textContent))))
    .observe(document.getElementById('toasts'), { childList: true }));
}
const t0 = Date.now();
let reveals = 0;
let lastRv = '';
while (Date.now() - t0 < 8 * 60 * 1000) {
  if (await A.locator('.d-modal:not(.hidden) .sl-ranks').count()) break;
  const rv = A.locator('.pp-reveal:not(.hidden)');
  if (await rv.count()) {
    const html = await rv.innerHTML();
    if (html !== lastRv) {
      lastRv = html; reveals++;
      if (!shots.reveal) { shots.reveal = true; await A.waitForTimeout(2200); await A.screenshot({ path: `${OUT}/plot-reveal.png` }); }
    }
  }
  // never see someone else's face-down roles
  for (const [P, who] of [[A, 'A'], [B, 'B']]) {
    if (await P.locator('.pp-seat:not(.me) .pp-mini.own').count()) errors.push(who + ': sees a rival face-down ally');
  }
  const a = await step(A, 'A');
  const b = await step(B, 'B');
  if (!a && !b) await A.waitForTimeout(250);
}
await A.waitForSelector('.d-modal:not(.hidden) .sl-ranks', { timeout: 30000 });
await B.waitForSelector('.d-modal:not(.hidden) .sl-ranks', { timeout: 30000 });
await A.waitForTimeout(2500);
await A.screenshot({ path: `${OUT}/plot-result.png` });
const rows = await A.$$eval('.sl-ranks li', (l) => l.length);
if (rows !== 2 + BOTS) errors.push('result rows ' + rows);
// rematch
await A.click('[data-x=next]');
await A.waitForFunction(() => !document.querySelector('.d-modal:not(.hidden) .sl-ranks'));
await A.waitForSelector('.pp-mine .pp-card');
await A.waitForTimeout(500);
await A.screenshot({ path: `${OUT}/plot-rematch.png` });

const bad = toasts.filter((x) => x.includes('error'));
console.log(JSON.stringify({ seconds: Math.round((Date.now() - t0) / 1000), reveals, stats, shots, toasts, errors }, null, 1));
if (bad.length > 3) errors.push('rejected moves: ' + bad.length);
await browser.close();
process.exit(errors.length ? 1 : 0);
