import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../games/dummy/engine.js';
import { botAction, fallbackAction, candidateMelds } from '../games/dummy/bot.js';

function play(levels) {
  const players = levels.map((l, i) => ({ id: 'p' + i, name: l }));
  const s = D.setup(players);
  let steps = 0, fallbacks = 0;
  while (s.phase !== 'ended') {
    if (++steps > 3000) throw new Error('game did not finish');
    const pid = s.players[s.turn].id;
    const lvl = levels[s.turn];
    try { D.act(s, pid, botAction(s, pid, lvl)); }
    catch (e) { if (!e.userError) throw e; fallbacks++; D.act(s, pid, fallbackAction(s, pid)); }
  }
  return { s, fallbacks };
}

test('candidate melds', () => {
  const m = candidateMelds(['3H', '4H', '5H', '6H', '9C', '9D', '9S'], D.DEFAULT_OPTIONS).map((x) => x.join(','));
  assert.ok(m.includes('3H,4H,5H'));
  assert.ok(m.includes('3H,4H,5H,6H'));
  assert.ok(m.includes('9C,9D,9S'));
});

test('bot games always finish with legal moves', () => {
  let fb = 0;
  for (let i = 0; i < 150; i++) {
    const lv = ['easy', 'medium', 'hard'];
    const n = 2 + (i % 3);
    const { fallbacks } = play(Array.from({ length: n }, (_, k) => lv[(i + k) % 3]));
    fb += fallbacks;
  }
  assert.ok(fb < 20, 'too many rejected bot moves: ' + fb);
});

test('hard beats easy on average', () => {
  let hard = 0, easy = 0;
  for (let i = 0; i < 300; i++) {
    const order = i % 2 ? ['hard', 'easy'] : ['easy', 'hard'];
    const { s } = play(order);
    order.forEach((l, k) => { if (l === 'hard') hard += s.totals['p' + k]; else easy += s.totals['p' + k]; });
  }
  console.log('avg hard', hard / 300, 'avg easy', easy / 300);
  assert.ok(hard > easy);
});

test('medium beats easy on average', () => {
  let med = 0, easy = 0;
  for (let i = 0; i < 300; i++) {
    const order = i % 2 ? ['medium', 'easy'] : ['easy', 'medium'];
    const { s } = play(order);
    order.forEach((l, k) => { if (l === 'medium') med += s.totals['p' + k]; else easy += s.totals['p' + k]; });
  }
  console.log('avg medium', med / 300, 'avg easy', easy / 300);
  assert.ok(med > easy);
});

test('hard vs medium', () => {
  let hard = 0, med = 0;
  for (let i = 0; i < 400; i++) {
    const order = i % 2 ? ['hard', 'medium'] : ['medium', 'hard'];
    const { s } = play(order);
    order.forEach((l, k) => { if (l === 'hard') hard += s.totals['p' + k]; else med += s.totals['p' + k]; });
  }
  console.log('avg hard', hard / 400, 'avg medium', med / 400);
});
