// Draw & Guess in the browser: host + 2 friends (3 tabs over ?local=1). The artist draws with the mouse,
// the others must see the strokes live, guess wrong, guess right; then a full game runs out on short timers.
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
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: false });
const A = await ctx.newPage(); watch(A, 'A');
await A.goto(BASE + '?local=1');
await A.evaluate(() => localStorage.setItem('pg-lang', 'th'));
await A.reload();
await A.fill('#name', 'Ann');
await A.click('[data-game=draw]');
await A.waitForSelector('.code');
const link = await A.textContent('.link');
await A.click('details.opts summary');
await A.selectOption('[data-opt=dgRounds]', '1'); // 1 turn each
await A.waitForTimeout(200);
const pages = { Ann: A };
for (const n of ['Bo', 'Cee']) {
  const P = await ctx.newPage(); watch(P, n);
  await P.addInitScript((nm) => { sessionStorage.setItem('pg-name', nm); }, n);
  await P.goto(link);
  await P.waitForSelector('.players li');
  pages[n] = P;
}
await A.waitForFunction(() => document.querySelectorAll('.players li').length === 3);
await A.screenshot({ path: `${OUT}/draw-lobby.png` });
await A.click('#start', { force: true });
const all = Object.values(pages);
for (const P of all) await P.waitForSelector('.dg-board canvas');
await A.waitForTimeout(500);
// who draws?
let artist = null;
for (const [n, P] of Object.entries(pages)) if (await P.locator('[data-choose]').count()) artist = n;
if (!artist) throw new Error('nobody got word choices');
const D = pages[artist];
const guessers = Object.entries(pages).filter(([n]) => n !== artist).map(([, P]) => P);
await guessers[0].screenshot({ path: `${OUT}/draw-choosing.png` });
await D.screenshot({ path: `${OUT}/draw-pick.png` });
await D.click('[data-choose="0"]');
await D.waitForSelector('.dg-tools .dg-sw');
const word = (await D.textContent('.dg-secret')).trim();
// draw a smiley-ish shape with the mouse
const box = await D.locator('.dg-board canvas').boundingBox();
const at = (fx, fy) => [box.x + box.width * fx, box.y + box.height * fy];
await D.click('[data-color="3"]');
await D.mouse.move(...at(0.3, 0.3)); await D.mouse.down();
for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2; await D.mouse.move(...at(0.5 + 0.25 * Math.cos(a), 0.5 + 0.3 * Math.sin(a))); }
await D.mouse.up();
await D.click('[data-color="7"]'); await D.click('[data-size="2"]');
await D.mouse.move(...at(0.4, 0.4)); await D.mouse.down(); await D.mouse.move(...at(0.42, 0.42)); await D.mouse.up();
await D.mouse.move(...at(0.6, 0.4)); await D.mouse.down(); await D.mouse.move(...at(0.62, 0.42)); await D.mouse.up();
await D.mouse.move(...at(0.4, 0.62)); await D.mouse.down(); await D.mouse.move(...at(0.5, 0.68), { steps: 6 }); await D.mouse.move(...at(0.6, 0.62), { steps: 6 }); await D.mouse.up();
await D.waitForTimeout(600);
// compare pixels: guesser's canvas must have red ink like the artist's
const inked = (P) => P.evaluate(() => {
  const c = document.querySelector('.dg-board canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 180 && d[i + 1] < 90) n++; return n;
});
const inkD = await inked(D), inkG = await inked(guessers[0]);
if (inkD < 500 || inkG < inkD * 0.8) errors.push(`strokes not relayed: artist ${inkD} guesser ${inkG}`);
// wrong guess, then undo on the artist, then right guess
await guessers[0].fill('.dg-input input', 'ไม่ใช่แน่ๆ');
await guessers[0].press('.dg-input input', 'Enter');
await D.waitForFunction(() => document.querySelector('.dg-chat').textContent.includes('ไม่ใช่แน่ๆ'));
await D.click('[data-x=undo]');
await D.waitForTimeout(300);
await guessers[0].screenshot({ path: `${OUT}/draw-guessing.png` });
await D.screenshot({ path: `${OUT}/draw-artist.png` });
await guessers[0].fill('.dg-input input', word);
await guessers[0].press('.dg-input input', 'Enter');
await guessers[0].waitForFunction(() => document.querySelector('.dg-secret.got'));
// the other guesser still must not see the word anywhere on the page
const leak = await guessers[1].evaluate((w) => document.body.innerText.includes(w), word);
if (leak) errors.push('word visible to a guesser who has not guessed');
await guessers[1].fill('.dg-input input', word);
await guessers[1].press('.dg-input input', 'Enter');
await D.waitForSelector('.dg-reveal');
await A.waitForTimeout(1200);
const rows = await guessers[1].locator('.dg-reveal li').count();
if (rows !== 3) errors.push('reveal rows ' + rows);
await guessers[1].screenshot({ path: `${OUT}/draw-reveal.png` });
// tablet layout
await guessers[1].setViewportSize({ width: 1024, height: 768 });
// host reload mid-game keeps the room
await A.reload();
await A.waitForSelector('.dg-board canvas', { timeout: 15000 });
// let the remaining turns time out (choose 15 s + draw 80 s is too long: skip each turn)
for (let k = 0; k < 40; k++) {
  if (await A.locator('.dg-ranks').count()) break;
  for (const P of all) {
    if (await P.locator('[data-choose]').count()) await P.click('[data-choose="1"]').catch(() => {});
    if (await P.locator('.dg-tools [data-x=giveUp]').count()) { P.once('dialog', (d) => d.accept()); await P.click('[data-x=giveUp]').catch(() => {}); }
  }
  await A.waitForTimeout(1000);
}
await A.waitForSelector('.dg-ranks', { timeout: 30000 });
await A.waitForTimeout(1500);
await A.screenshot({ path: `${OUT}/draw-final.png` });
await guessers[1].screenshot({ path: `${OUT}/draw-tablet-final.png` });
await A.click('[data-x=next]');
await A.waitForFunction(() => !document.querySelector('.d-modal:not(.hidden) .dg-ranks'));
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : `OK (artist ${artist}, word ${word}, ink ${inkD}/${inkG})`);
await browser.close();
process.exit(errors.length ? 1 : 0);
