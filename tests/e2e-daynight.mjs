// Day & Night in the browser: host + 1 friend (2 tabs over ?local=1) + 2 bots, one full round and a rematch.
// Plays matching cards, picks colours for wilds, shouts or forgets "Last star!", catches, and checks the Eclipse.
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
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
const A = await ctx.newPage(); watch(A, 'A');
await A.goto(BASE + '?local=1');
await A.evaluate((l) => localStorage.setItem('pg-lang', l), LANG);
await A.reload();
await A.fill('#name', 'Ann');
await A.click('[data-game=daynight]');
await A.waitForSelector('.code');
const link = await A.textContent('.link');
await A.click('details.opts summary');
await A.selectOption('[data-opt=rounds]', '2'); // 1 round
await A.waitForTimeout(200);
if (process.env.HAND) { await A.selectOption('[data-opt=handSize]', '1'); await A.waitForTimeout(200); } // 5 cards: quicker

const B = await ctx.newPage(); watch(B, 'B');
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
await A.screenshot({ path: `${OUT}/daynight-lobby.png` });
await A.click('#start', { force: true });
await A.waitForSelector('.dn-hand .dn-card');
await B.waitForSelector('.dn-hand .dn-card');
await A.waitForTimeout(900);
await A.screenshot({ path: `${OUT}/daynight-game.png` });

const handOf = async (P) => P.$$eval('.dn-hand .dn-card', (cs) => cs.map((c) => c.dataset.card));
const h1 = await handOf(A), h2 = await handOf(B);
if (h1.some((c) => h2.includes(c))) errors.push('hands overlap');
// the seats show the other side of the other players' cards, never your own
const myBacks = await A.locator('.sl-seat.me .dn-backs').count();
if (myBacks) errors.push('own backs shown');
if ((await A.locator('.sl-seat:not(.me) .dn-backs .dn-chip').count()) < 3) errors.push('backs missing');

const shots = { color: false, eclipse: false, night: false, shout: false, catch: false, drawn: false };
const stats = { plays: 0, draws: 0, shouts: 0, forgot: 0, catches: 0, eclipses: 0 };
async function step(P, who) {
  const click = async (sel) => { await P.click(sel, { timeout: 1500 }).catch(() => {}); };
  if (await P.locator('[data-act=catch]').count()) {
    if (!shots.catch && who === 'A') { shots.catch = true; await P.screenshot({ path: `${OUT}/daynight-catch.png` }); }
    stats.catches++; await click('[data-act=catch]'); return true;
  }
  if (await P.locator('[data-act=shout]').count()) {
    if (!shots.shout && who === 'A') { shots.shout = true; await P.screenshot({ path: `${OUT}/daynight-shout.png` }); }
    stats.shouts++; await click('[data-act=shout]'); return true;
  }
  if (await P.locator('[data-color]').count()) {
    if (!shots.color && who === 'A') { shots.color = true; await P.screenshot({ path: `${OUT}/daynight-color.png` }); }
    await click('[data-color]'); return true;
  }
  if (await P.locator('[data-act=playDrawn]').count()) {
    if (!shots.drawn && who === 'A') { shots.drawn = true; await P.screenshot({ path: `${OUT}/daynight-drawn.png` }); }
    await click(Math.random() < 0.8 ? '[data-act=playDrawn]' : '[data-act=keep]'); return true;
  }
  if (!(await P.locator('[data-act=draw].big-play').count())) return false;
  const ok = P.locator('.dn-hand .dn-card.ok');
  if (await ok.count()) {
    // forget to shout sometimes (B), so the others can catch
    if (who === 'A' && await P.locator('[data-x=shoutNext]').count() && Math.random() < 0.5) await click('[data-x=shoutNext]');
    if ((await P.locator('.dn-hand .dn-card').count()) === 2 && who === 'B') stats.forgot++;
    await ok.nth(Math.floor(Math.random() * (await ok.count()))).click({ timeout: 1500 }).catch(() => {});
    stats.plays++;
  } else { stats.draws++; await click('[data-act=draw]'); }
  return true;
}

const t0 = Date.now();
while (Date.now() - t0 < 9 * 60 * 1000) {
  if (await A.locator('.d-modal:not(.hidden) .sl-ranks').count()) break;
  if (await A.locator('.dn-eclipse:not(.hidden)').count()) {
    stats.eclipses++;
    if (!shots.eclipse) { shots.eclipse = true; await A.waitForTimeout(700); await A.screenshot({ path: `${OUT}/daynight-eclipse.png` }); }
    await A.waitForTimeout(1500);
  }
  if (!shots.night && await A.locator('.dn.night').count() && !(await A.locator('.dn-eclipse:not(.hidden)').count())) {
    shots.night = true; await A.screenshot({ path: `${OUT}/daynight-night.png` });
  }
  const a = await step(A, 'A');
  const b = await step(B, 'B');
  if (!a && !b) await A.waitForTimeout(250);
}
await A.waitForSelector('.d-modal:not(.hidden) .sl-ranks', { timeout: 20000 });
await B.waitForSelector('.d-modal:not(.hidden) .sl-ranks', { timeout: 20000 });
await A.waitForTimeout(2500);
await A.screenshot({ path: `${OUT}/daynight-result.png` });
const rows = await A.$$eval('.sl-ranks li', (l) => l.length);
if (rows !== 4) errors.push('result rows ' + rows);
await A.click('[data-x=next]');
await A.waitForFunction(() => !document.querySelector('.d-modal:not(.hidden) .sl-ranks'));
await A.waitForSelector('.dn-hand .dn-card');
await A.waitForTimeout(600);
await A.screenshot({ path: `${OUT}/daynight-rematch.png` });

console.log(JSON.stringify({ seconds: Math.round((Date.now() - t0) / 1000), stats, shots, errors }, null, 1));
await browser.close();
process.exit(errors.length ? 1 : 0);
