import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../games/cheat/engine.js';
import { botAction, fallbackAction, lieChance } from '../games/cheat/bot.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
const throws = (fn, key) => assert.throws(fn, (e) => e.userError && e.key === 'ch_' + key);

// A hand-built state: seat 0 to play, given hands.
function fixed(hands, opts = {}) {
  const s = C.setup(P(hands.length), { turnTimer: 0, ...opts });
  hands.forEach((h, i) => { s.hands['p' + i] = C.sortCards(h); });
  s.turn = 0;
  return s;
}

test('deal: every card dealt once, fair sizes, jokers optional', () => {
  for (const n of [3, 4, 5, 6, 7, 8]) {
    for (const jokers of [false, true]) {
      const s = C.setup(P(n), { jokers });
      const all = Object.values(s.hands).flat();
      assert.equal(all.length, jokers ? 54 : 52);
      assert.equal(new Set(all).size, all.length);
      const sizes = Object.values(s.hands).map((h) => h.length);
      assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
    }
  }
  throws(() => C.setup(P(2)), 'needPlayers');
});

test('up mode: rank goes A,2,3… and must be claimed', () => {
  const s = fixed([['AC', 'AD', '5C'], ['2C', '9H'], ['3C', 'KD']]);
  assert.deepEqual(C.allowedRanks(s), [0]);
  throws(() => C.act(s, 'p1', { type: 'play', cards: ['2C'], rank: 0 }), 'notYourTurn');
  throws(() => C.act(s, 'p0', { type: 'play', cards: ['AC'], rank: 3 }), 'badRank');
  throws(() => C.act(s, 'p0', { type: 'play', cards: ['2C'], rank: 0 }), 'dontHave');
  throws(() => C.act(s, 'p0', { type: 'pass' }), 'mustPlay');
  C.act(s, 'p0', { type: 'play', cards: ['AC', 'AD'] }); // rank filled in
  assert.equal(s.phase, 'challenge');
  assert.deepEqual(C.pendingPlayers(s).sort(), ['p1', 'p2']);
  throws(() => C.act(s, 'p0', { type: 'call' }), 'ownPlay');
  C.act(s, 'p1', { type: 'believe' });
  throws(() => C.act(s, 'p1', { type: 'call' }), 'already');
  C.act(s, 'p2', { type: 'believe' });
  assert.equal(s.phase, 'play');
  assert.equal(s.turn, 1);
  assert.deepEqual(C.allowedRanks(s), [1]);
  assert.equal(s.stats.p0.liesBelieved, 0);
});

test('a caught lie: the liar picks up the whole pile', () => {
  const s = fixed([['AC', '5C', '6C'], ['2C', '9H', '9D'], ['3C', 'KD', 'KS']]);
  C.act(s, 'p0', { type: 'play', cards: ['AC'] });
  C.act(s, 'p1', { type: 'believe' }); C.act(s, 'p2', { type: 'believe' });
  C.act(s, 'p1', { type: 'play', cards: ['9H'], rank: 1 }); // lie: claims a 2
  C.act(s, 'p2', { type: 'call' });
  assert.equal(s.phase, 'reveal');
  assert.equal(s.reveal.lie, true);
  assert.equal(s.reveal.loser, 'p1');
  assert.equal(s.reveal.pickup, 2);
  assert.deepEqual(s.hands.p1, C.sortCards(['2C', '9D', 'AC', '9H']));
  assert.equal(s.pile.length, 0);
  assert.equal(s.stats.p2.goodCalls, 1);
  assert.equal(s.stats.p1.caught, 1);
  throws(() => C.act(s, 'p2', { type: 'play', cards: ['3C'] }), 'waitReveal');
  C.act(s, 'p2', { type: 'next' });
  assert.equal(s.phase, 'play');
  assert.equal(s.turn, 2);
  assert.deepEqual(C.allowedRanks(s), [2]);
});

test('a wrong call: the caller picks up; jokers are wild', () => {
  const s = fixed([['2C', 'JK1', '7D'], ['9H', '9D'], ['3C', 'KD']], { jokers: true });
  s.need = 1;
  C.act(s, 'p0', { type: 'play', cards: ['2C', 'JK1'] });
  C.act(s, 'p2', { type: 'call' });
  assert.equal(s.reveal.lie, false);
  assert.equal(s.reveal.loser, 'p2');
  assert.equal(s.hands.p2.length, 4);
  assert.equal(s.stats.p2.badCalls, 1);
});

test('going out: you win only when your last play survives', () => {
  // believed last play wins
  let s = fixed([['AC'], ['2C', '9H'], ['3C', 'KD']]);
  C.act(s, 'p0', { type: 'play', cards: ['AC'] });
  C.act(s, 'p1', { type: 'believe' }); C.act(s, 'p2', { type: 'believe' });
  assert.equal(s.phase, 'ended');
  assert.equal(s.result.winner, 'p0');
  assert.equal(s.result.rows[0].id, 'p0');
  assert.equal(s.totals.p0, 4); // 2 for first + 2 win bonus
  // a lie on the last card gets caught: no win
  s = fixed([['5C'], ['2C', '9H'], ['3C', 'KD']]);
  C.act(s, 'p0', { type: 'play', cards: ['5C'] });
  C.act(s, 'p1', { type: 'call' });
  C.act(s, 'p1', { type: 'next' });
  assert.equal(s.phase, 'play');
  assert.deepEqual(s.hands.p0, ['5C']);
  // a truthful last card that gets called wins after the reveal
  s = fixed([['AC'], ['2C', '9H'], ['3C', 'KD']]);
  C.act(s, 'p0', { type: 'play', cards: ['AC'] });
  C.act(s, 'p2', { type: 'call' });
  assert.equal(s.reveal.winsAfter, true);
  C.act(s, 'p1', { type: 'next' });
  assert.equal(s.phase, 'ended');
  assert.equal(s.result.winner, 'p0');
});

test('updown mode: one up, same or one down', () => {
  const s = fixed([['AC', '5C'], ['2C', '9H'], ['3C', 'KD']], { mode: 'updown' });
  assert.deepEqual(C.allowedRanks(s), [0]);
  C.act(s, 'p0', { type: 'play', cards: ['AC'] });
  C.act(s, 'p1', { type: 'believe' }); C.act(s, 'p2', { type: 'believe' });
  assert.deepEqual(C.allowedRanks(s).sort((a, b) => a - b), [0, 1, 12]);
  throws(() => C.act(s, 'p1', { type: 'play', cards: ['9H'], rank: 8 }), 'badRank');
  C.act(s, 'p1', { type: 'play', cards: ['9H'], rank: 12 });
  assert.equal(s.claim.rank, 12);
});

test('same mode: leader picks, others follow or pass, all pass sets the pile aside', () => {
  const s = fixed([['AC', '5C', '6C'], ['2C', '9H', '9D'], ['3C', 'KD', 'KS']], { mode: 'same' });
  assert.equal(C.allowedRanks(s).length, 13);
  throws(() => C.act(s, 'p0', { type: 'pass' }), 'mustLead');
  C.act(s, 'p0', { type: 'play', cards: ['5C'], rank: 4 });
  C.act(s, 'p1', { type: 'believe' }); C.act(s, 'p2', { type: 'believe' });
  assert.deepEqual(C.allowedRanks(s), [4]);
  C.act(s, 'p1', { type: 'pass' });
  C.act(s, 'p2', { type: 'pass' });
  assert.equal(s.pile.length, 0);
  assert.equal(s.dead, 1);
  assert.equal(s.turn, 0, 'the last player to play leads');
  assert.equal(C.allowedRanks(s).length, 13);
});

test('fours are discarded when the option is on', () => {
  const t = fixed([['AC', '9C', '9S'], ['2C', '9H', '9D'], ['3C', 'KD']], { quads: true });
  t.need = 8; t.dead = 0; t.log = [];
  C.act(t, 'p0', { type: 'play', cards: ['9C', '9S'] });
  C.act(t, 'p1', { type: 'call' }); // truthful → p1 picks up 9C 9S and holds four 9s
  assert.deepEqual(t.hands.p1, ['2C']);
  assert.equal(t.dead, 4);
  assert.ok(t.log.some((e) => e.k === 'quad' && e.p === 'p1' && e.r === 8));
});

test('view hides the pile and other hands', () => {
  const s = fixed([['AC', '5C'], ['2C', '9H'], ['3C', 'KD']]);
  C.act(s, 'p0', { type: 'play', cards: ['5C'] });
  const v = C.view(s, 'p1');
  const txt = JSON.stringify(v);
  assert.ok(!txt.includes('5C'), 'played card must not leak');
  assert.ok(!txt.includes('3C') && !txt.includes('AC'), 'other hands must not leak');
  assert.equal(v.pileCount, 1);
  assert.deepEqual(v.claim, { p: 'p0', n: 1, rank: 0 });
  assert.equal(C.view(s, 'nobody').hand, null);
  C.act(s, 'p1', { type: 'call' });
  assert.deepEqual(C.view(s, 'p2').reveal.cards, ['5C'], 'the challenged play is public after a call');
});

test('bots see impossible claims', () => {
  const s = fixed([['AC', 'AD', 'AH', '5C'], ['2C', '9H', '9D', 'KH'], ['3C', 'KD', '4H']]);
  s.turn = 1; s.need = 0;
  C.act(s, 'p1', { type: 'play', cards: ['9H', '9D'], rank: 0 }); // claims two aces; p0 holds three
  assert.equal(lieChance(s, 'p0'), 1);
  assert.equal(botAction(s, 'p0', 'hard').type, 'call');
  assert.ok(lieChance(s, 'p2') < 1);
});

function playOut(n, opts, levels, rounds = 1) {
  let s = C.setup(P(n), { turnTimer: 0, rounds, ...opts });
  let steps = 0;
  let played = 0;
  while (true) {
    while (s.phase !== 'ended') {
      const pend = C.pendingPlayers(s);
      const pid = pend[Math.floor(Math.random() * pend.length)];
      const lvl = levels[+pid.slice(1) % levels.length];
      const copy = structuredClone(s);
      try { C.act(copy, pid, botAction(copy, pid, lvl)); s = copy; } catch (e) {
        if (!e.userError) throw e;
        s = structuredClone(s);
        C.act(s, pid, fallbackAction(s, pid));
      }
      assert.ok(++steps < 20000, 'game must finish');
      const total = Object.values(s.hands).flat().length + s.pile.reduce((t, x) => t + x.cards.length, 0) + s.dead;
      assert.equal(total, C.deckSize(s.opts), 'cards are never lost');
    }
    played++;
    if (s.sessionOver) break;
    s = C.nextRound(s);
  }
  return { s, played };
}

test('bot-vs-bot games finish for every mode and player count', () => {
  for (const mode of ['up', 'updown', 'same']) {
    for (const n of [3, 5, 8]) {
      const { s } = playOut(n, { mode, jokers: n === 5, quads: n === 3 }, ['easy', 'medium', 'hard']);
      assert.equal(s.phase, 'ended');
      assert.equal(s.hands[s.result.winner].length, 0);
    }
  }
});

test('a 3-round session ends with awards; rematch resets', () => {
  const { s, played } = playOut(4, {}, ['hard', 'medium'], 3);
  assert.equal(played, 3);
  assert.ok(s.sessionOver);
  assert.ok(Array.isArray(s.result.awards));
  const r = C.nextRound(s);
  assert.equal(r.round, 1);
  assert.ok(Object.values(r.totals).every((x) => x === 0));
});

test('hard bots beat easy bots more often than not', () => {
  let hardWins = 0;
  for (let i = 0; i < 60; i++) {
    const { s } = playOut(4, {}, ['hard', 'easy', 'hard', 'easy']);
    if (['p0', 'p2'].includes(s.result.winner)) hardWins++;
  }
  assert.ok(hardWins >= 33, 'hard won ' + hardWins + '/60'); // expected about 44
});

test('fallback actions are always legal', () => {
  for (let i = 0; i < 30; i++) {
    let s = C.setup(P(4), { turnTimer: 0, mode: ['up', 'updown', 'same'][i % 3] });
    for (let k = 0; k < 200 && s.phase !== 'ended'; k++) {
      const pid = C.pendingPlayers(s)[0];
      C.act(s, pid, fallbackAction(s, pid));
    }
  }
});
