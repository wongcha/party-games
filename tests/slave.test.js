import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../games/slave/engine.js';
import { botAction, fallbackAction } from '../games/slave/bot.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
const throws = (fn, key) => assert.throws(fn, (e) => e.userError && e.key === 'sl_' + key);

// A hand-built state: seat 0 to play, given hands.
function fixed(hands, opts = {}) {
  const s = S.setup(P(hands.length), { turnTimer: 0, ...opts });
  hands.forEach((h, i) => { s.hands['p' + i] = S.sortCards(h); });
  s.turn = 0;
  s.mustPlay3C = false;
  return s;
}

test('ranking: 2 is highest, 3 lowest, suits ♣<♦<♥<♠', () => {
  const c = (x) => S.classify(x);
  assert.ok(S.beats(c(['2C']), c(['AS'])));
  assert.ok(!S.beats(c(['3S']), c(['4C'])));
  assert.ok(S.beats(c(['5S']), c(['5H'])));
  assert.ok(!S.beats(c(['5D']), c(['5H'])));
  assert.ok(!S.beats(c(['5S']), c(['5H']), { ...S.DEFAULT_OPTIONS, suitsMatter: false }));
  assert.ok(S.beats(c(['5C', '5S']), c(['5D', '5H'])));
  assert.ok(!S.beats(c(['6C', '6D']), c(['5H'])), 'pair cannot go on a single');
  assert.equal(S.classify(['4C', '5C', '6D']), null, 'no straights by default');
  assert.equal(S.classify(['4C', '5C', '6D'], { ...S.DEFAULT_OPTIONS, straights: true }).type, 'straight');
  assert.equal(S.classify(['KC', 'AC', '2D'], { ...S.DEFAULT_OPTIONS, straights: true }), null, 'no 2 in a run');
});

test('deal: everyone gets all 52 cards, 3♣ holder leads and must play it', () => {
  for (const n of [3, 4, 5, 6, 7, 8]) {
    const s = S.setup(P(n));
    const all = Object.values(s.hands).flat();
    assert.equal(all.length, 52);
    assert.equal(new Set(all).size, 52);
    const sizes = Object.values(s.hands).map((h) => h.length);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
    const leader = s.players[s.turn].id;
    assert.ok(s.hands[leader].includes('3C'));
    assert.ok(s.mustPlay3C);
    const other = s.hands[leader].find((c) => c !== '3C' && S.rankOf(c) !== '3');
    throws(() => S.act(s, leader, { type: 'play', cards: [other] }), 'must3C');
    throws(() => S.act(s, leader, { type: 'pass' }), 'mustLead');
    S.act(s, leader, { type: 'play', cards: ['3C'] });
    assert.equal(s.mustPlay3C, false);
  }
});

test('must follow with the same count and higher cards', () => {
  const s = fixed([['5C', '9H', '9S', 'KD'], ['6C', '6D', 'AH'], ['7S', 'QC', 'QD']]);
  S.act(s, 'p0', { type: 'play', cards: ['9H', '9S'] });
  throws(() => S.act(s, 'p1', { type: 'play', cards: ['AH'] }), 'sameCount');
  throws(() => S.act(s, 'p1', { type: 'play', cards: ['6C', '6D'] }), 'tooLow');
  throws(() => S.act(s, 'p0', { type: 'pass' }), 'notYourTurn');
  throws(() => S.act(s, 'p1', { type: 'play', cards: ['2S'] }), 'dontHave');
  S.act(s, 'p1', { type: 'pass' });
  S.act(s, 'p2', { type: 'play', cards: ['QC', 'QD'] });
  // p0 can't beat, passes; p1 already passed (sits out) so p2 wins the trick and leads
  S.act(s, 'p0', { type: 'pass' });
  assert.equal(s.pile.length, 0);
  assert.equal(s.players[s.turn].id, 'p2');
});

test('triple beats any single, four beats any pair (default), off when bombs is off', () => {
  let s = fixed([['2S', '9H'], ['5C', '5D', '5H', 'KD'], ['7S', '7C', '7D', 'QD']]);
  S.act(s, 'p0', { type: 'play', cards: ['2S'] });
  S.act(s, 'p1', { type: 'play', cards: ['5C', '5D', '5H'] }); // ตองตัดเดี่ยว, even over a 2
  throws(() => S.act(s, 'p2', { type: 'play', cards: ['QD'] }), 'sameCount');
  S.act(s, 'p2', { type: 'play', cards: ['7S', '7C', '7D'] }); // higher triple follows
  assert.ok(s.log.some((e) => e.k === 'cut'));
  s = fixed([['9H', '9S', '3C'], ['4C', '4D', '4H', '4S', 'KD'], ['7S', 'QD']]);
  S.act(s, 'p0', { type: 'play', cards: ['9H', '9S'] });
  S.act(s, 'p1', { type: 'play', cards: ['4C', '4D', '4H', '4S'] }); // โฟร์ตัดคู่
  s = fixed([['2S', '9H'], ['5C', '5D', '5H', 'KD'], ['7S', 'QD']], { bombs: false });
  S.act(s, 'p0', { type: 'play', cards: ['2S'] });
  throws(() => S.act(s, 'p1', { type: 'play', cards: ['5C', '5D', '5H'] }), 'sameCount');
  s = fixed([['9H', '9S', '3C'], ['5C', '5D', '5H', 'KD'], ['7S', 'QD']]);
  S.act(s, 'p0', { type: 'play', cards: ['9H', '9S'] });
  throws(() => S.act(s, 'p1', { type: 'play', cards: ['5C', '5D', '5H'] }), 'sameCount'); // a triple doesn't beat a pair
});

test('passOut off: a passer may play again in the same trick', () => {
  const s = fixed([['5C', '8D', 'KD'], ['6C', '9C', 'AH'], ['7S', 'QC', 'QD']], { passOut: false });
  S.act(s, 'p0', { type: 'play', cards: ['5C'] });
  S.act(s, 'p1', { type: 'pass' });
  S.act(s, 'p2', { type: 'play', cards: ['7S'] });
  S.act(s, 'p0', { type: 'play', cards: ['8D'] });
  assert.equal(s.players[s.turn].id, 'p1', 'p1 is back in after someone played');
  S.act(s, 'p1', { type: 'play', cards: ['9C'] });
});

test('going out, titles and exchange next round', () => {
  const s = fixed([['5C'], ['6C', '9D'], ['7S', 'QC'], ['8H', 'AS', '2S']]);
  S.act(s, 'p0', { type: 'play', cards: ['5C'] }); // p0 out first → King
  assert.deepEqual(s.finished, ['p0']);
  S.act(s, 'p1', { type: 'play', cards: ['6C'] });
  S.act(s, 'p2', { type: 'play', cards: ['7S'] });
  S.act(s, 'p3', { type: 'play', cards: ['2S'] });
  S.act(s, 'p1', { type: 'pass' });
  S.act(s, 'p2', { type: 'pass' });
  // p3 won the trick, leads
  assert.equal(s.players[s.turn].id, 'p3');
  S.act(s, 'p3', { type: 'play', cards: ['8H'] });
  S.act(s, 'p1', { type: 'play', cards: ['9D'] }); // p1 out → Queen
  S.act(s, 'p2', { type: 'play', cards: ['QC'] }); // p2 out → Vice-slave, p3 is Slave
  assert.equal(s.phase, 'ended');
  assert.deepEqual(s.result.rows.map((r) => r.title), ['king', 'queen', 'viceSlave', 'slave']);
  assert.deepEqual(s.result.rows.map((r) => r.points), [3, 2, 1, 0]);

  const n = S.nextRound(s);
  assert.equal(n.phase, 'exchange');
  assert.equal(n.round, 2);
  // the Slave's 2 best cards went to the King
  assert.equal(n.exchange.records.p3.gave.length, 2);
  assert.ok(n.exchange.records.p3.gave.every((c) => n.hands.p0.includes(c)));
  const slaveLeft = n.hands.p3;
  assert.ok(slaveLeft.every((c) => n.exchange.records.p3.gave.every((g) => S.cardKey(g) > S.cardKey(c))));
  assert.deepEqual(S.pendingPlayers(n).sort(), ['p0', 'p1']);
  throws(() => S.act(n, 'p0', { type: 'giveBack', cards: [n.hands.p0[0]] }), 'giveN');
  throws(() => S.act(n, 'p3', { type: 'giveBack', cards: [n.hands.p3[0]] }), 'notGiving');
  throws(() => S.act(n, 'p3', { type: 'play', cards: [n.hands.p3[0]] }), 'waitExchange');
  const back = n.hands.p0.slice(0, 2);
  S.act(n, 'p0', { type: 'giveBack', cards: back });
  assert.ok(back.every((c) => n.hands.p3.includes(c)));
  S.act(n, 'p1', { type: 'giveBack', cards: [n.hands.p1[0]] });
  assert.equal(n.phase, 'play');
  assert.equal(n.players[n.turn].id, 'p3', 'Slave leads');
  assert.equal(n.mustPlay3C, false);
  assert.equal(Object.values(n.hands).flat().length, 52);
  // view hides other hands and other people's exchange
  const v = S.view(n, 'p2');
  assert.equal(v.hand.length, n.hands.p2.length);
  assert.equal(v.exchange.mine.with, 'p1');
  assert.equal(S.view(n, 'p3').exchange.mine.got.length, 2);
  assert.ok(!JSON.stringify(v).includes(JSON.stringify(n.hands.p0)));
});

test('trick leader already out: next player with cards leads', () => {
  const s = fixed([['2S'], ['6C', '9D'], ['7S', 'QC'], ['8H', 'AS']]);
  S.act(s, 'p0', { type: 'play', cards: ['2S'] });
  S.act(s, 'p1', { type: 'pass' });
  S.act(s, 'p2', { type: 'pass' });
  S.act(s, 'p3', { type: 'pass' });
  assert.equal(s.pile.length, 0);
  assert.equal(s.players[s.turn].id, 'p1');
});

test('house rules: no finishing on a 2, four cuts 2, revolution, same-rank skip', () => {
  let s = fixed([['2S'], ['6C', '9D'], ['7S', 'QC']], { noFinishOn2: true });
  S.act(s, 'p0', { type: 'play', cards: ['2S'] });
  assert.deepEqual(s.out, ['p0']);
  S.act(s, 'p1', { type: 'pass' });
  S.act(s, 'p2', { type: 'pass' });
  S.act(s, 'p1', { type: 'play', cards: ['6C'] });
  S.act(s, 'p2', { type: 'play', cards: ['7S'] });
  S.act(s, 'p1', { type: 'play', cards: ['9D'] });
  assert.equal(s.phase, 'ended');
  assert.equal(s.result.rows[2].id, 'p0', 'went out on a 2: Slave');

  s = fixed([['2S', '3C'], ['6C', '6D', '6H', '6S', '4C'], ['7S', 'QC']], { fourCuts2: true });
  S.act(s, 'p0', { type: 'play', cards: ['2S'] });
  S.act(s, 'p1', { type: 'play', cards: ['6C', '6D', '6H', '6S'] });

  s = fixed([['5C', '5D', '5H', '5S', 'KC'], ['3D', 'AH', '4C'], ['7S', 'QC', '3S']], { revolution: true });
  S.act(s, 'p0', { type: 'play', cards: ['5C', '5D', '5H', '5S'] });
  assert.ok(s.revolution);
  S.act(s, 'p1', { type: 'pass' }); S.act(s, 'p2', { type: 'pass' });
  S.act(s, 'p0', { type: 'play', cards: ['KC'] });
  throws(() => S.act(s, 'p1', { type: 'play', cards: ['AH'] }), 'tooLow');
  S.act(s, 'p1', { type: 'play', cards: ['4C'] }); // low cards are strong now
  S.act(s, 'p2', { type: 'play', cards: ['3S'] });

  s = fixed([['5C', 'KC'], ['5D', '9C'], ['7S', 'QC'], ['8S', 'JD']], { sameRankSkip: true });
  S.act(s, 'p0', { type: 'play', cards: ['5C'] });
  S.act(s, 'p1', { type: 'play', cards: ['5D'] });
  assert.equal(s.players[s.turn].id, 'p3', 'p2 was skipped');
});

test('king falls when someone else goes out first', () => {
  const s = S.setup(P(3), { turnTimer: 0, kingFalls: true, exchange: 0 });
  s.prevOrder = ['p0', 'p1', 'p2'];
  s.hands = { p0: ['4C', '9D'], p1: ['5C'], p2: ['6C', '7D'] };
  s.turn = 1; s.mustPlay3C = false;
  S.act(s, 'p1', { type: 'play', cards: ['5C'] });
  assert.deepEqual(s.out, ['p0']);
  // p1 out, King fell: p2 is the only one left, so the round is over
  assert.equal(s.phase, 'ended');
  assert.deepEqual(s.result.rows.map((r) => r.id), ['p1', 'p2', 'p0']);
});

function playGame(levels, opts = {}) {
  let s = S.setup(levels.map((l, i) => ({ id: 'p' + i, name: l })), { turnTimer: 0, ...opts });
  const places = Object.fromEntries(levels.map((_, i) => ['p' + i, 0]));
  let fallbacks = 0;
  for (let round = 0; round < (opts.rounds ?? 5); round++) {
    let steps = 0;
    while (s.phase !== 'ended') {
      if (++steps > 2000) throw new Error('round did not finish');
      for (const pid of S.pendingPlayers(s)) {
        const lvl = levels[+pid.slice(1)];
        try { S.act(s, pid, botAction(s, pid, lvl)); } catch (e) {
          if (!e.userError) throw e;
          fallbacks++;
          S.act(s, pid, fallbackAction(s, pid));
        }
        break;
      }
    }
    assert.equal(s.result.rows.length, levels.length);
    s.result.rows.forEach((r) => { places[r.id] += r.place; });
    if (round < (opts.rounds ?? 5) - 1) s = S.nextRound(s);
  }
  return { s, places, fallbacks };
}

test('bot games finish with legal moves, every option combo', () => {
  const variants = [{}, { straights: true }, { passOut: false }, { suitsMatter: false }, { revolution: true, fourCuts2: true },
    { noFinishOn2: true, kingFalls: true, sameRankSkip: true }, { bombs: false }, { exchange: 3 }, { exchange: 0, threeClubs: false },
    { straights: true, revolution: true, noFinishOn2: true, passOut: false }];
  let fb = 0;
  for (let i = 0; i < 120; i++) {
    const n = 3 + (i % 6);
    const lv = ['easy', 'medium', 'hard'];
    const { fallbacks, s } = playGame(Array.from({ length: n }, (_, k) => lv[(i + k) % 3]), variants[i % variants.length]);
    assert.ok(s.sessionOver);
    assert.ok(Array.isArray(s.result.awards));
    fb += fallbacks;
  }
  assert.equal(fb, 0, 'bots made illegal moves');
});

function compare(a, b, games = 200) {
  let pa = 0, pb = 0;
  for (let i = 0; i < games; i++) {
    const lv = i % 2 ? [a, b, a, b] : [b, a, b, a];
    const { places } = playGame(lv);
    lv.forEach((l, k) => { if (l === a) pa += places['p' + k]; else pb += places['p' + k]; });
  }
  return { pa: pa / games, pb: pb / games };
}

test('medium beats easy, hard at least matches medium (lower place = better)', () => {
  const me = compare('medium', 'easy');
  console.log('avg place sum: medium', me.pa, 'easy', me.pb);
  assert.ok(me.pa < me.pb);
  const hm = compare('hard', 'medium');
  console.log('avg place sum: hard', hm.pa, 'medium', hm.pb);
  assert.ok(hm.pa <= hm.pb * 1.02);
  const he = compare('hard', 'easy');
  console.log('avg place sum: hard', he.pa, 'easy', he.pb);
  assert.ok(he.pa < he.pb);
});

test('timeout fallback: pass when following, lowest card when leading', () => {
  const s = fixed([['5C', '9H'], ['6C', 'AH'], ['7S', 'QC']]);
  assert.deepEqual(fallbackAction(s, 'p0'), { type: 'play', cards: ['5C'] });
  S.act(s, 'p0', { type: 'play', cards: ['9H'] });
  assert.deepEqual(fallbackAction(s, 'p1'), { type: 'pass' });
});
