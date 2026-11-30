import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../games/plot/engine.js';
import { botAction, fallbackAction, lieChance, LEVELS } from '../games/plot/bot.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
const throws = (fn, key) => assert.throws(fn, (e) => e.userError && e.key === 'pp_' + key);

// A hand-built state: seat 0 to act, given allies (role pairs) and shells.
function fixed(roles, shells = null, opts = {}) {
  const s = E.setup(P(roles.length), { turnTimer: 0, ...opts });
  roles.forEach((rs, i) => { s.allies['p' + i] = rs.map((r) => ({ role: r, up: false })); });
  if (shells) shells.forEach((n, i) => { s.shells['p' + i] = n; });
  s.deck = ['merchant', 'guard', 'bandit', 'shaman', 'monk'];
  s.turn = 0;
  return s;
}
const allow = (s, ids) => ids.forEach((id) => E.act(s, id, { type: 'allow' }));
const skipReveal = (s) => { s.deadline = 0; E.act(s, s.reveal.loser, { type: 'next' }); };

test('deal: two allies each, 2 shells, the rest in the deck', () => {
  for (const n of [3, 4, 5, 6, 7, 8]) {
    const s = E.setup(P(n));
    const all = [...Object.values(s.allies).flat().map((a) => a.role), ...s.deck];
    assert.equal(all.length, E.copiesFor(n) * 5);
    for (const r of E.ROLES) assert.equal(all.filter((x) => x === r).length, E.copiesFor(n));
    for (const p of s.players) { assert.equal(s.allies[p.id].length, 2); assert.equal(s.shells[p.id], 2); }
  }
  throws(() => E.setup(P(2)), 'needPlayers');
  throws(() => E.setup(P(9)), 'needPlayers');
});

test('farm, pray and revolt need no claim', () => {
  const s = fixed([['merchant', 'guard'], ['bandit', 'monk'], ['shaman', 'monk']], [1, 7, 2]);
  throws(() => E.act(s, 'p1', { type: 'farm' }), 'notYourTurn');
  E.act(s, 'p0', { type: 'farm' });
  assert.equal(s.shells.p0, 2);
  assert.equal(s.phase, 'action');
  assert.equal(s.turn, 1);
  throws(() => E.act(s, 'p1', { type: 'revolt', target: 'p1' }), 'badTarget');
  E.act(s, 'p1', { type: 'revolt', target: 'p2' });
  assert.equal(s.shells.p1, 0);
  assert.equal(s.phase, 'lose'); // p2 picks which ally to lose
  throws(() => E.act(s, 'p0', { type: 'lose', i: 0 }), 'notLosing');
  E.act(s, 'p2', { type: 'lose', i: 0 });
  assert.equal(s.allies.p2[0].up, true);
  assert.equal(s.turn, 2);
  throws(() => E.act(s, 'p2', { type: 'pray', i: 0 }), 'badCard'); // face up already
  E.act(s, 'p2', { type: 'pray', i: 1 });
  assert.equal(s.shells.p2, 1);
  assert.equal(s.allies.p2[1].up, false);
  assert.equal(Object.values(s.allies).flat().length + s.deck.length, 6 + 5);
});

test('costs and the 10-shell rule', () => {
  const s = fixed([['merchant', 'guard'], ['bandit', 'monk'], ['shaman', 'monk']], [2, 10, 2]);
  throws(() => E.act(s, 'p0', { type: 'curse', target: 'p1' }), 'noShells');
  throws(() => E.act(s, 'p0', { type: 'revolt', target: 'p1' }), 'noShells');
  E.act(s, 'p0', { type: 'farm' });
  throws(() => E.act(s, 'p1', { type: 'trade' }), 'mustRevolt');
});

test('an unchallenged claim works, bluff or not', () => {
  const s = fixed([['guard', 'guard'], ['bandit', 'monk'], ['shaman', 'monk']]);
  E.act(s, 'p0', { type: 'trade' }); // a bluff: p0 has no Merchant
  assert.equal(s.phase, 'respond');
  assert.deepEqual(E.pendingPlayers(s).sort(), ['p1', 'p2']);
  throws(() => E.act(s, 'p0', { type: 'challenge' }), 'notYours');
  throws(() => E.act(s, 'p1', { type: 'block' }), 'cantBlock');
  allow(s, ['p1', 'p2']);
  assert.equal(s.shells.p0, 5);
  assert.equal(s.stats.p0.bluffs, 1);
  assert.equal(s.turn, 1);
});

test('challenge a lie: the liar loses an ally and the cost comes back', () => {
  const s = fixed([['guard', 'merchant'], ['bandit', 'monk'], ['shaman', 'monk']], [3, 2, 2]);
  E.act(s, 'p0', { type: 'curse', target: 'p1' });
  assert.equal(s.shells.p0, 0);
  E.act(s, 'p2', { type: 'challenge' });
  assert.equal(s.phase, 'reveal');
  assert.equal(s.reveal.truth, false);
  assert.equal(s.reveal.loser, 'p0');
  throws(() => E.act(s, 'p0', { type: 'next' }), 'waitReveal');
  skipReveal(s);
  assert.equal(s.phase, 'lose');
  E.act(s, 'p0', { type: 'lose', i: 0 });
  assert.equal(s.shells.p0, 3); // refunded
  assert.equal(s.allies.p1.every((a) => !a.up), true); // the curse never happened
  assert.equal(s.turn, 1);
  assert.equal(s.stats.p2.goodCh, 1);
});

test('challenge the truth: the challenger loses, the card is replaced, the target may still block', () => {
  const s = fixed([['shaman', 'merchant'], ['bandit', 'monk'], ['guard', 'monk']], [3, 2, 2]);
  E.act(s, 'p0', { type: 'curse', target: 'p1' });
  E.act(s, 'p2', { type: 'challenge' });
  assert.equal(s.reveal.truth, true);
  assert.equal(s.reveal.loser, 'p2');
  assert.equal(s.deck.length, 5); // shaman back in, a new card out
  skipReveal(s);
  E.act(s, 'p2', { type: 'lose', i: 0 });
  // claim held: block-only phase for the target
  assert.equal(s.phase, 'respond');
  assert.equal(s.blockOnly, true);
  assert.deepEqual(E.pendingPlayers(s), ['p1']);
  E.act(s, 'p1', { type: 'block' }); // p1 really has the Monk
  assert.equal(s.phase, 'blockRespond');
  assert.deepEqual(E.pendingPlayers(s).sort(), ['p0', 'p2']);
  E.act(s, 'p0', { type: 'challenge' });
  assert.equal(s.reveal.truth, true);
  assert.equal(s.reveal.loser, 'p0');
  skipReveal(s);
  E.act(s, 'p0', { type: 'lose', i: 1 });
  assert.equal(s.allies.p1.every((a) => !a.up), true);
  assert.equal(s.shells.p0, 0); // a blocked curse is still paid for
  assert.equal(s.turn, 1);
});

test('a bluffed block that gets caught: blocker loses an ally, then the action hits', () => {
  const s = fixed([['bandit', 'merchant'], ['guard', 'monk'], ['shaman', 'shaman']], [2, 4, 2]);
  E.act(s, 'p0', { type: 'rob', target: 'p2' });
  E.act(s, 'p2', { type: 'block' }); // p2 has no Guard
  E.act(s, 'p0', { type: 'challenge' });
  assert.equal(s.reveal.truth, false);
  skipReveal(s);
  E.act(s, 'p2', { type: 'lose', i: 0 });
  assert.equal(s.shells.p2, 0);
  assert.equal(s.shells.p0, 4);
  assert.equal(s.turn, 1);
});

test('an unchallenged block stops the action', () => {
  const s = fixed([['bandit', 'merchant'], ['guard', 'monk'], ['shaman', 'shaman']], [2, 4, 2]);
  E.act(s, 'p0', { type: 'rob', target: 'p1' });
  E.act(s, 'p1', { type: 'block' });
  allow(s, ['p0', 'p2']);
  assert.equal(s.shells.p1, 4);
  assert.equal(s.turn, 1);
});

test('alms: +1, and 1 from each richer player, at most 3', () => {
  const s = fixed([['monk', 'merchant'], ['guard', 'monk'], ['shaman', 'shaman'], ['bandit', 'guard'], ['merchant', 'guard']], [1, 2, 0, 1, 5]);
  E.act(s, 'p0', { type: 'alms' });
  allow(s, ['p1', 'p2', 'p3', 'p4']);
  assert.deepEqual([s.shells.p0, s.shells.p1, s.shells.p2, s.shells.p3, s.shells.p4], [4, 1, 0, 1, 4]);
  // nobody richer: just the 1 from the bank
  const t = fixed([['monk', 'merchant'], ['guard', 'monk'], ['shaman', 'shaman']], [5, 2, 0]);
  E.act(t, 'p0', { type: 'alms' });
  allow(t, ['p1', 'p2']);
  assert.deepEqual([t.shells.p0, t.shells.p1, t.shells.p2], [6, 2, 0]);
});

test('patrol peeks privately at one ally', () => {
  const s = fixed([['guard', 'merchant'], ['bandit', 'monk'], ['shaman', 'shaman']]);
  E.act(s, 'p0', { type: 'patrol', target: 'p1' });
  allow(s, ['p1', 'p2']);
  assert.equal(s.shells.p0, 3);
  assert.equal(s.peeks.p0.length, 1);
  assert.ok(['bandit', 'monk'].includes(s.peeks.p0[0].role));
  assert.equal(E.view(s, 'p0').peeks.length, 1);
  assert.equal(E.view(s, 'p2').peeks.length, 0);
});

test('a failed challenge with your last ally exiles you; last one standing wins', () => {
  const s = fixed([['merchant', 'guard'], ['bandit', 'monk'], ['shaman', 'monk']], [7, 2, 2]);
  s.allies.p2[0].up = true;
  s.allies.p1[0].up = true;
  E.act(s, 'p0', { type: 'trade' });
  E.act(s, 'p2', { type: 'challenge' });
  skipReveal(s); // only one ally: lost without a choice
  assert.equal(E.alive(s, 'p2'), false);
  assert.deepEqual(s.out, ['p2']);
  assert.equal(s.shells.p0, 10);
  assert.equal(s.turn, 1);
  // a ghost bets
  throws(() => E.act(s, 'p1', { type: 'bet', on: 'p0' }), 'notGhost');
  throws(() => E.act(s, 'p2', { type: 'farm' }), 'exiledYou');
  E.act(s, 'p2', { type: 'bet', on: 'p0' });
  throws(() => E.act(s, 'p2', { type: 'bet', on: 'p1' }), 'already');
  E.act(s, 'p1', { type: 'farm' });
  E.act(s, 'p0', { type: 'revolt', target: 'p1' });
  assert.equal(s.phase, 'ended');
  assert.equal(s.result.winner, 'p0');
  const pts = Object.fromEntries(s.result.rows.map((r) => [r.id, r.points]));
  assert.deepEqual(pts, { p0: 4, p1: 1, p2: 1 }); // 2 + 2 bonus, 1, 0 + correct bet
});

test('views hide face-down allies of others', () => {
  const s = E.setup(P(5));
  for (const p of s.players) {
    const v = E.view(s, p.id);
    for (const q of v.players) {
      if (q.id === p.id) assert.ok(q.allies.every((a) => a.role));
      else assert.ok(q.allies.every((a) => a.role === null));
    }
    assert.equal(JSON.stringify(v).includes('"deck":['), false);
  }
});

test('timeouts: fallback farms, allows, loses the first ally', () => {
  const s = fixed([['merchant', 'guard'], ['bandit', 'monk'], ['shaman', 'monk']], [10, 2, 2]);
  assert.deepEqual(fallbackAction(s, 'p0').type, 'revolt');
  s.shells.p0 = 2;
  assert.deepEqual(fallbackAction(s, 'p0'), { type: 'farm' });
  E.act(s, 'p0', { type: 'trade' });
  assert.deepEqual(fallbackAction(s, 'p1'), { type: 'allow' });
});

test('bot reasoning: a claim of a role whose copies are all visible is a sure lie', () => {
  const s = fixed([['merchant', 'merchant'], ['bandit', 'monk'], ['shaman', 'monk']]);
  s.allies.p1[0] = { role: 'merchant', up: true };
  assert.equal(lieChance(s, 'p0', 'p2', 'merchant'), 1);
  E.act(s, 'p0', { type: 'farm' });
  E.act(s, 'p1', { type: 'farm' });
  E.act(s, 'p2', { type: 'trade' });
  assert.equal(botAction(s, 'p0', 'hard').type, 'challenge');
});

test('bot-vs-bot games finish, at every level and size', () => {
  for (let g = 0; g < 60; g++) {
    const n = 3 + (g % 6);
    let s = E.setup(P(n), { rounds: 2, turnTimer: 0 });
    const lv = Object.keys(LEVELS);
    for (let round = 0; round < 2; round++) {
      let steps = 0;
      while (s.phase !== 'ended') {
        assert.ok(++steps < 4000, 'game stuck in ' + s.phase);
        if (s.phase === 'reveal') s.deadline = 0;
        const pid = E.pendingPlayers(s)[0];
        const a = botAction(structuredClone(s), pid, lv[(+pid.slice(1) + g) % 3]);
        E.act(s, pid, a);
        const cards = Object.values(s.allies).flat().length + s.deck.length;
        assert.equal(cards, E.copiesFor(n) * 5);
        assert.ok(Object.values(s.shells).every((x) => x >= 0));
      }
      if (round === 0) { assert.equal(s.sessionOver, false); s = E.nextRound(s); }
    }
    assert.equal(s.sessionOver, true);
    assert.ok(Array.isArray(s.result.awards));
    assert.equal(s.result.rows.length, n);
  }
});
