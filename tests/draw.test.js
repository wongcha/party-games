import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../games/draw/engine.js';

let now = 1_000_000;
E.setClock(() => now);
const P = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }];
const drawer = (s) => s.order[s.turnNo % s.order.length];
const others = (s) => P.map((p) => p.id).filter((id) => id !== drawer(s));

test('normalize and distance', () => {
  assert.equal(E.normalize(' Ice-Cream! '), 'icecream');
  assert.equal(E.normalize('นํา'), 'นำ');
  assert.equal(E.distance('elephant', 'elefant'), 2);
  assert.equal(E.graphemes('ช้าง').length, 3);
});

test('choose, hide word, guess, score, end turn', () => {
  now = 1_000_000;
  const s = E.setup(P, { dgWords: 'en' });
  const d = drawer(s);
  assert.equal(s.phase, 'choose');
  assert.equal(E.view(s, d).choices.length, 3);
  assert.equal(E.view(s, others(s)[0]).choices, null);
  E.act(s, d, { type: 'choose', i: 1 });
  const word = s.word;
  const [g1, g2] = others(s);
  const v = E.view(s, g1);
  assert.equal(v.word, null);
  assert.ok(!JSON.stringify(v).includes('"' + word + '"'), 'view leaks word');
  assert.throws(() => E.act(s, d, { type: 'choose', i: 0 }), /notChoosing/);
  now += 10_000;
  E.act(s, g1, { type: 'guess', text: 'zzzz' });
  now += 1000;
  E.act(s, g1, { type: 'guess', text: word.toUpperCase() });
  assert.ok(s.guessed[g1].pts > 200);
  assert.equal(E.view(s, g1).word, word);
  // secret chat after guessing is hidden from g2
  now += 1000;
  E.act(s, g1, { type: 'guess', text: 'lol' });
  assert.ok(!E.view(s, g2).chat.some((m) => m.text === 'lol'));
  assert.ok(E.view(s, d).chat.some((m) => m.text === 'lol'));
  now += 1000;
  E.act(s, g2, { type: 'guess', text: word });
  assert.equal(s.phase, 'reveal');
  assert.equal(s.turnResult.gains[d], 150);
  now += E.REVEAL_MS + 1;
  E.act(s, d, E.fallbackAction(s, d));
  assert.equal(s.phase, 'choose');
  assert.equal(s.turnNo, 1);
});

test('close guesses only flagged to the guesser', () => {
  now = 1_000_000;
  const s = E.setup(P, { dgWords: 'en' });
  E.act(s, drawer(s), { type: 'choose', i: 0 });
  s.word = 'elephant';
  const [g1, g2] = others(s);
  E.act(s, g1, { type: 'guess', text: 'elefant' });
  assert.equal(E.view(s, g1).chat.at(-1).close, true);
  assert.equal(E.view(s, g2).chat.at(-1).close, false);
});

test('hints reveal letters over time, timeouts advance, game ends with awards', () => {
  now = 1_000_000;
  const s = E.setup(P, { dgWords: 'th', dgRounds: 1, dgTime: 60 });
  for (let turn = 0; turn < 3; turn++) {
    const d = drawer(s);
    now = s.deadline + 1;
    E.act(s, d, E.fallbackAction(s, d)); // choose times out
    assert.equal(s.phase, 'draw');
    const g = others(s)[0];
    if (s.hints.length) {
      now = s.hints[0].at + 1;
      E.act(s, d, { type: 'tick' });
      assert.equal(E.view(s, g).mask.filter((c) => c && c !== ' ').length, 1);
    }
    E.act(s, g, { type: 'guess', text: s.word });
    now = s.endsAt + 1;
    E.act(s, d, { type: 'tick' });
    assert.equal(s.phase, 'reveal');
    assert.equal(s.turnResult.why, 'time');
    now = s.deadline + 1;
    E.act(s, d, { type: 'tick' });
  }
  assert.equal(s.phase, 'ended');
  assert.equal(s.result.rows.length, 3);
  assert.ok(s.result.awards.some((a) => a.k === 'aw_fast'));
  const n = E.nextRound(s);
  assert.equal(n.phase, 'choose');
  assert.ok(n.players.every((p) => p.score === 0));
  JSON.parse(JSON.stringify(s));
});

test('live strokes: only the drawer, validated, appended', () => {
  now = 1_000_000;
  const s = E.setup(P, { dgWords: 'en' });
  const d = drawer(s);
  E.act(s, d, { type: 'choose', i: 0 });
  const g = others(s)[0];
  assert.equal(E.live(s, g, { turn: s.turnId, op: 'seg', i: 0, n: 0, c: 0, w: 1, p: [1, 2] }), null);
  assert.equal(E.live(s, d, { turn: s.turnId, op: 'seg', i: 0, n: 0, c: 0, w: 1, p: [1, 2000] }), null);
  assert.equal(E.live(s, d, { turn: 99, op: 'seg', i: 0, n: 0, c: 0, w: 1, p: [1, 2] }), null);
  assert.ok(E.live(s, d, { turn: s.turnId, op: 'seg', i: 0, n: 0, c: 0, w: 1, p: [1, 2] }));
  assert.ok(E.live(s, d, { turn: s.turnId, op: 'seg', i: 0, n: 2, c: 0, w: 1, p: [3, 4, 5, 6] }));
  assert.deepEqual(s.strokes[0].p, [1, 2, 3, 4, 5, 6]);
  assert.equal(E.live(s, d, { turn: s.turnId, op: 'seg', i: 1, n: 0, c: 3, w: 2, p: [9, 9] }).i, 1);
  assert.equal(E.live(s, d, { turn: s.turnId, op: 'undo' }).len, 1);
  E.live(s, d, { turn: s.turnId, op: 'clear' });
  assert.equal(s.strokes.length, 0);
});

test('word lists have no duplicates', async () => {
  const { WORDS } = await import('../games/draw/words.js');
  for (const l of ['en', 'th']) assert.equal(new Set(WORDS[l]).size, WORDS[l].length, l);
});
