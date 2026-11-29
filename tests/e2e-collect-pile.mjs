// Collecting a card and melding it with a card that was above it in the pile (UI).
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8080/';
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 420, height: 900 } });
const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto(BASE + '?local=1'); await p.fill('#name', 'Ann'); await p.click('[data-game=dummy]');
await p.waitForSelector('.code'); await p.click('[data-bot=easy]'); await p.click('#start', { force: true });
await p.waitForSelector('.d-hand .card');
// rig the saved host state, then reload so the host restores it
await p.evaluate(() => {
  const key = Object.keys(sessionStorage).find((k) => k.startsWith('pg-host-'));
  const saved = JSON.parse(sessionStorage.getItem(key));
  const s = saved.state; const me = s.players[0].id === saved.players.find((x) => !x.bot).pid ? 0 : 1;
  s.turn = me; s.phase = 'draw';
  const pid = s.players[me].id; const other = s.players[1 - me].id;
  s.hands[pid] = ['3S', '5S', '5H', '7C']; s.hands[other] = ['KD', 'KH', '9C'];
  s.discard = ['7S', '9H', '3H', '10D', '4D', 'QD', '3C']; s.discardBy = [null, other, other, other, other, other, other];
  s.head = '7S'; s.melds = []; s.stock = ['2D', '6C', '8H'];
  sessionStorage.setItem(key, JSON.stringify(saved));
});
await p.reload(); await p.waitForSelector('[data-act=draw]');
await p.click('[data-discard="2"]'); // 3H
await p.click('[data-discard="6"]'); // 3C, picked up with it
await p.click('[data-hand="3S"]');
const enabled = await p.isEnabled('[data-act=collect]');
console.log('collect enabled', enabled);
await p.click('[data-act=collect]');
await p.waitForSelector('.meld');
console.log('meld', await p.locator('.meld .card').allTextContents().then((a) => a.map((x) => x.replace(/\s+/g, '').slice(0, 3))));
console.log('hand', (await p.locator('.d-hand .card').count()));
console.log('errors', errs);
await b.close();
if (!enabled) process.exit(1);
