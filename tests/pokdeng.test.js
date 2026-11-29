import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../games/pokdeng/engine.js';
import { botAction, fallbackAction } from '../games/pokdeng/bot.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
const throws = (fn, key) => assert.throws(fn, (e) => e.userError && e.key === 'pd_' + key);
const ev = (cards, o) => E.evaluate(cards, { ...E.DEFAULT_OPTIONS, ...o });

// Build a state whose deck deals the given hands (seat order after the dealer) and then `extra` draws.
function rigged(n, hands, extra = [], opts = {}) {
  const s = E.setup(P(n), { pdTimer: 0, ...opts });
  const d = s.players.findIndex((p) => p.id === s.dealer);
  const order = Array.from({ length: n }, (_, i) => s.players[(d + 1 + i) % n].id);
  const deal = [];
  for (let k = 0; k < 2; k++) for (const id of order) deal.push(hands[id][k]);
  s.deck = [...extra.slice().reverse(), ...deal.reverse()];
  return s;
}

test('points: A=1, faces and 10 are 0, last digit', () => {
  assert.equal(ev(['AS', '7H']).points, 8);
  assert.equal(ev(['KS', '10H']).points, 0);
  assert.equal(ev(['9S', '9H', '5C']).points, 3);
  assert.equal(ev(['QS', '9D']).kind, 'pok9');
  assert.equal(ev(['4S', '4D']).kind, 'pok8');
  assert.equal(ev(['4S', '4D']).deng, 2, 'pok with a pair is pok deng');
  assert.equal(ev(['3S', '5S']).deng, 2, 'same suit two cards ×2');
  assert.equal(ev(['3S', '5H']).deng, 1);
  assert.equal(ev(['3S', '5S', '9S']).deng, 3, 'three same suit ×3');
  assert.equal(ev(['3S', '5S', 'AS']).kind, 'points', 'three cards are never pok');
});

test('special hands and ranking', () => {
  assert.deepEqual([ev(['7S', '7H', '7C']).kind, ev(['7S', '7H', '7C']).deng], ['tong', 5]);
  assert.deepEqual([ev(['4S', '5S', '6S']).kind, ev(['4S', '5S', '6S']).deng], ['straightFlush', 5]);
  assert.deepEqual([ev(['4S', '5H', '6S']).kind, ev(['4S', '5H', '6S']).deng], ['straight', 3]);
  assert.equal(ev(['AS', '2H', '3S']).kind, 'straight');
  assert.equal(ev(['QS', 'KH', 'AS']).kind, 'straight');
  assert.equal(ev(['KS', 'AH', '2S']).kind, 'points', 'K-A-2 is not a straight');
  assert.deepEqual([ev(['JS', 'QH', 'KD']).kind], ['straight']);
  assert.deepEqual([ev(['JS', 'JH', 'KD']).kind, ev(['JS', 'JH', 'KD']).deng], ['sam', 3]);
  assert.equal(ev(['7S', '7H', '7C'], { pdSpecials: false }).kind, 'points');
  const order = [['9S', 'KH'], ['8S', 'KH'], ['2S', '2H', '2C'], ['3S', '4S', '5S'], ['3S', '4H', '5S'], ['JS', 'JH', 'QS'], ['4S', '2H'], ['KS', 'QH']];
  for (let i = 0; i + 1 < order.length; i++) assert.equal(E.compare(ev(order[i]), ev(order[i + 1])), 1, order[i].join() + ' > ' + order[i + 1].join());
  assert.equal(E.compare(ev(['AS', 'AH', 'AD']), ev(['KS', 'KH', 'KD'])), 1, 'tong of aces is the top tong');
  assert.equal(E.compare(ev(['5S', '2H']), ev(['3S', '2H', '2C'])), 0, '7 vs 7 is a push');
});

test('bets, deal, pok shown at once and paid with deng', () => {
  const s = rigged(3, { p0: ['5S', '2H'], p1: ['4S', '5S'], p2: ['KS', '3H'] }, ['9C']);
  assert.equal(s.dealer, 'p0');
  assert.equal(s.phase, 'bet');
  throws(() => E.act(s, 'p0', { type: 'bet', amount: 10 }), 'dealerNoBet');
  throws(() => E.act(s, 'p1', { type: 'bet', amount: 7 }), 'badBet');
  throws(() => E.act(s, 'p1', { type: 'draw' }), 'waitBets');
  E.act(s, 'p1', { type: 'bet', amount: 50 });
  throws(() => E.act(s, 'p1', { type: 'bet', amount: 50 }), 'alreadyBet');
  E.act(s, 'p2', { type: 'bet', amount: 20 });
  assert.equal(s.phase, 'draw');
  // p1 has pok 9 same suit: paid 50 × 2 at once, cards public
  assert.equal(s.choice.p1, 'pok');
  assert.equal(s.settled.p1, 100);
  const v2 = E.view(s, 'p2');
  assert.deepEqual(v2.players[1].shown, ['4S', '5S']);
  assert.equal(v2.players[0].shown, null, "dealer's cards stay hidden");
  assert.deepEqual(E.pendingPlayers(s), ['p2']);
  throws(() => E.act(s, 'p0', { type: 'draw' }), 'dealerLast');
  E.act(s, 'p2', { type: 'draw' }); // KS 3H + 9C = 2
  assert.equal(s.phase, 'dealer');
  throws(() => E.act(s, 'p2', { type: 'stand' }), 'waitDealer');
  E.act(s, 'p0', { type: 'stand' }); // dealer 7 beats 2: p2 pays 20
  assert.equal(s.phase, 'ended');
  assert.equal(s.settled.p2, -20);
  assert.equal(s.chips.p0, 1000 - 100 + 20);
  assert.equal(s.result.rows.find((r) => r.id === 'p1').gain, 100);
});

test('dealer pok ends the round at once', () => {
  const f = E.setup(P(3), { pdTimer: 0, pdBet: 50 });
  assert.notEqual(f.phase, 'bet', 'fixed bets skip the betting step');
  assert.deepEqual(f.bets, { p1: 50, p2: 50 });
  assert.equal(f.hands.p1.length, 2);
  const t = rigged(3, { p0: ['9S', 'KS'], p1: ['8S', 'KH'], p2: ['9D', 'QH'] });
  E.act(t, 'p1', { type: 'bet', amount: 10 });
  E.act(t, 'p2', { type: 'bet', amount: 20 });
  assert.equal(t.phase, 'ended');
  assert.equal(t.settled.p1, -20, 'dealer pok 9 same suit beats pok 8: ×2');
  assert.equal(t.settled.p2, 0, 'pok 9 vs pok 9 pushes');
});

test('dealer rotation options', () => {
  const n = 4;
  const o = (d) => ({ ...E.DEFAULT_OPTIONS, pdDealer: d });
  assert.deepEqual([1, 2, 3, 4, 5].map((r) => E.dealerSeat(r, n, o('rotate'))), [0, 1, 2, 3, 0]);
  assert.deepEqual([1, 3, 4, 7].map((r) => E.dealerSeat(r, n, o('rotate3'))), [0, 0, 1, 2]);
  assert.deepEqual([1, 2, 9].map((r) => E.dealerSeat(r, n, o('host'))), [0, 0, 0]);
  let s = E.setup(P(3), { pdTimer: 0, pdRounds: 2 });
  for (const id of E.pendingPlayers(s)) E.act(s, id, { type: 'bet', amount: 10 });
  while (s.phase !== 'ended') E.act(s, E.pendingPlayers(s)[0], { type: 'stand' });
  const chips = { ...s.chips };
  s = E.nextRound(s);
  assert.equal(s.dealer, 'p1');
  assert.deepEqual(s.chips, chips, 'chips carry over');
});

test('view never leaks hidden cards or the deck', () => {
  const s = rigged(3, { p0: ['5S', '2H'], p1: ['3S', '2D'], p2: ['KS', '3H'] });
  E.act(s, 'p1', { type: 'bet', amount: 10 });
  E.act(s, 'p2', { type: 'bet', amount: 10 });
  const v = E.view(s, 'p1');
  const txt = JSON.stringify(v);
  assert.ok(!('deck' in v));
  for (const c of ['5S', '2H', 'KS', '3H']) assert.ok(!txt.includes('"' + c + '"'), 'leaked ' + c);
  assert.deepEqual(v.hand, ['3S', '2D']);
  const spect = E.view(s, 'watcher');
  assert.equal(spect.hand, null);
});

test('bots and fallback play full sessions without errors', () => {
  for (const levels of [['easy', 'medium', 'hard'], ['hard', 'hard', 'hard', 'hard', 'hard', 'hard', 'hard', 'hard', 'hard']]) {
    for (const pdBet of ['choose', 50]) {
      let s = E.setup(P(levels.length), { pdTimer: 0, pdRounds: 12, pdBet });
      let rounds = 0;
      for (let guard = 0; guard < 5000 && !s.sessionOver; guard++) {
        if (s.phase === 'ended') { s = E.nextRound(s); rounds++; continue; }
        const pid = E.pendingPlayers(s)[0];
        const i = +pid.slice(1);
        const a = guard % 7 === 0 ? fallbackAction(s, pid) : botAction(s, pid, levels[i]);
        E.act(s, pid, a);
      }
      assert.ok(s.sessionOver, 'session finished');
      assert.equal(s.round, 12);
      const total = Object.values(s.chips).reduce((a, b) => a + b, 0);
      assert.equal(total, levels.length * 1000, 'chips are conserved');
      assert.ok(Array.isArray(s.result.awards));
      JSON.parse(JSON.stringify(s)); // plain JSON
    }
  }
});
