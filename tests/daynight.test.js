import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../games/daynight/engine.js';
import { botAction, fallbackAction } from '../games/daynight/bot.js';

const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
const throws = (fn, key) => assert.throws(fn, (e) => e.userError && e.key === 'dn_' + key);
const F = (c, v) => ({ c, v });
const N = (c, v) => ({ c, v }); // night face helper (same shape)

// Add a made-up two-sided card to the state and return its id.
function card(s, day, night = F('moon', 1)) { s.cards.push({ day, night }); return s.cards.length - 1; }

// A hand-built state: seat 0 to play, top card, hands of [dayFace, nightFace?] pairs.
function fixed(hands, topDay = F('sun', 5), opts = {}) {
  const s = D.setup(P(hands.length), { turnTimer: 0, ...opts });
  s.side = 'day';
  hands.forEach((h, i) => { s.hands['p' + i] = h.map((x) => (Array.isArray(x) ? card(s, x[0], x[1]) : card(s, x))); });
  s.discard = [card(s, topDay, N('star', 3))];
  s.color = topDay.c;
  s.turn = 0;
  s.dir = 1;
  return s;
}
const ids = (s, pid) => s.hands[pid];

test('deck: 112 two-sided cards, both sides complete', () => {
  const deck = D.newDeck();
  assert.equal(deck.length, 112);
  for (const side of ['day', 'night']) {
    const fs = deck.map((c) => c[side]);
    assert.equal(fs.filter((f) => f.c == null).length, 8);
    for (const c of D.COLORS[side]) assert.equal(fs.filter((f) => f.c === c).length, 26);
  }
});

test('deal: hand size, a number to start, every card once', () => {
  for (const n of [2, 5, 10]) {
    const s = D.setup(P(n), { handSize: 7 });
    for (const p of s.players) assert.equal(s.hands[p.id].length, 7);
    assert.equal(typeof D.top(s).v, 'number');
    const all = [...Object.values(s.hands).flat(), ...s.draw, ...s.discard];
    assert.equal(all.length, 112);
    assert.equal(new Set(all).size, 112);
  }
  throws(() => D.setup(P(1)), 'needPlayers');
  throws(() => D.setup(P(11)), 'needPlayers');
  assert.equal(D.setup(P(3), { startSide: 'night' }).side, 'night');
});

test('matching by colour, number or symbol; wilds need a colour', () => {
  const s = fixed([[F('sun', 2), F('sky', 5), F('leaf', 7), F(null, 'rainbow'), F('leaf', 'nap')], [F('sky', 1), F('sky', 2)], [F('sun', 9)]]);
  const [sun2, sky5, leaf7, wild] = ids(s, 'p0');
  assert.ok(D.playable(s, sun2));
  assert.ok(D.playable(s, sky5));
  assert.ok(!D.playable(s, leaf7));
  throws(() => D.act(s, 'p0', { type: 'play', id: leaf7 }), 'noMatch');
  throws(() => D.act(s, 'p1', { type: 'play', id: ids(s, 'p1')[0] }), 'notYourTurn');
  throws(() => D.act(s, 'p0', { type: 'play', id: wild }), 'pickColor');
  throws(() => D.act(s, 'p0', { type: 'play', id: wild, color: 'moon' }), 'pickColor'); // a night colour on the day side
  D.act(s, 'p0', { type: 'play', id: wild, color: 'leaf' });
  assert.equal(s.color, 'leaf');
  assert.equal(s.turn, 1);
});

test('nap skips, boomerang reverses (and skips with two players)', () => {
  const s = fixed([[F('sun', 'nap'), F('sun', 1)], [F('sun', 2), F('sun', 3)], [F('sun', 'boom'), F('sun', 4)]]);
  D.act(s, 'p0', { type: 'play', id: ids(s, 'p0')[0] });
  assert.equal(s.turn, 2);
  D.act(s, 'p2', { type: 'play', id: ids(s, 'p2')[0] });
  assert.equal(s.dir, -1);
  assert.equal(s.turn, 1);
  const t = fixed([[F('sun', 'boom'), F('sun', 1)], [F('sun', 2)]]);
  D.act(t, 'p0', { type: 'play', id: ids(t, 'p0')[0] });
  assert.equal(t.turn, 0);
});

test('gift +1 and rainbow +2: next draws and misses the turn', () => {
  const s = fixed([[F('sun', 'gift'), F(null, 'rainbow2'), F('sun', 1)], [F('sky', 1)], [F('sky', 2)]]);
  const draw0 = s.draw.length;
  D.act(s, 'p0', { type: 'play', id: ids(s, 'p0')[0] });
  assert.equal(s.hands.p1.length, 2);
  assert.equal(s.turn, 2);
  assert.equal(s.draw.length, draw0 - 1);
  assert.equal(s.stats.p0.forced, 1);
});

test('stacking: draw cards pass the total on', () => {
  const s = fixed([[F('sun', 'gift'), F('sun', 1)], [F(null, 'rainbow2'), F('sky', 1)], [F('sky', 2), F('sky', 3)]], F('sun', 5), { stack: true });
  D.act(s, 'p0', { type: 'play', id: ids(s, 'p0')[0] });
  assert.deepEqual(s.pendingDraw, { n: 1, v: 1 });
  throws(() => D.act(s, 'p1', { type: 'play', id: ids(s, 'p1')[1] }), 'mustStack');
  D.act(s, 'p1', { type: 'play', id: ids(s, 'p1')[0], color: 'sky' });
  assert.deepEqual(s.pendingDraw, { n: 3, v: 2 });
  assert.ok(!D.playable(s, ids(s, 'p2')[0]));
  D.act(s, 'p2', { type: 'draw' });
  assert.equal(s.hands.p2.length, 5);
  assert.equal(s.pendingDraw, null);
  assert.equal(s.turn, 0);
});

test('Eclipse turns the whole table over to Night', () => {
  const s = fixed([
    [[F('sun', 'eclipse'), N(null, 'moonlight')], [F('sun', 1), N('moon', 'storm')], [F('sky', 3), N('star', 4)]],
    [[F('sky', 1), N('moon', 9)]],
    [[F('sky', 2), N('ember', 'howl')]],
  ]);
  const [ecl] = ids(s, 'p0');
  D.act(s, 'p0', { type: 'play', id: ecl });
  assert.equal(s.side, 'night');
  assert.equal(s.color, null); // the other face is a wild: anything goes
  assert.equal(D.top(s).v, 'moonlight');
  assert.equal(s.turn, 1);
  assert.ok(D.playable(s, ids(s, 'p1')[0]));
  // now p1 sees their night faces; others see their day faces as backs
  const v = D.view(s, 'p1');
  assert.equal(v.side, 'night');
  assert.deepEqual(v.hand.map((h) => h.v), [9]);
  assert.deepEqual(v.players[0].backs.map((b) => b.v).sort(), [1, 3]);
  assert.equal(v.players[1].backs, null);
  assert.equal(s.stats.p0.eclipses, 1);
});

test('night: howl means you go again, storm +5, supernova hits everyone else', () => {
  const s = fixed([[F('sun', 1), F('sun', 2), F('sun', 3), F('sun', 4)], [F('sky', 1)], [F('sky', 2)]]);
  s.side = 'night';
  const h = s.hands.p0;
  s.cards[h[0]].night = N('moon', 'howl');
  s.cards[h[1]].night = N('moon', 'storm');
  s.cards[h[2]].night = N(null, 'nova');
  s.cards[s.discard[0]].night = N('moon', 5);
  s.color = 'moon';
  D.act(s, 'p0', { type: 'play', id: h[0] });
  assert.equal(s.turn, 0);
  D.act(s, 'p0', { type: 'play', id: s.hands.p0[0] }); // storm
  assert.equal(s.hands.p1.length, 6);
  assert.equal(s.turn, 2);
  s.turn = 0;
  D.act(s, 'p0', { type: 'play', id: s.hands.p0[0], color: 'rose', shout: true }); // supernova
  assert.equal(s.hands.p1.length, 8);
  assert.equal(s.hands.p2.length, 3);
  assert.equal(s.turn, 1);
  assert.equal(s.color, 'rose');
});

test('draw: play the drawn card or keep it; draw-until mode', () => {
  const s = fixed([[F('leaf', 7)], [F('sky', 1)]]);
  s.draw.push(card(s, F('sun', 8)));
  D.act(s, 'p0', { type: 'draw' });
  assert.equal(s.phase, 'drawn');
  throws(() => D.act(s, 'p0', { type: 'play', id: ids(s, 'p0')[0] }), 'onlyDrawn');
  throws(() => D.act(s, 'p0', { type: 'draw' }), 'decideDrawn');
  D.act(s, 'p0', { type: 'keep' });
  assert.equal(s.turn, 1);
  assert.equal(s.hands.p0.length, 2);
  const u = fixed([[F('leaf', 7)], [F('sky', 1)]], F('sun', 5), { drawMode: 'until' });
  u.draw.push(card(u, F('sun', 2)), card(u, F('leaf', 1)), card(u, F('berry', 1)));
  D.act(u, 'p0', { type: 'draw' });
  assert.equal(u.hands.p0.length, 4);
  assert.equal(u.phase, 'drawn');
  D.act(u, 'p0', { type: 'play', id: u.drawn });
  assert.equal(D.top(u).v, 2);
});

test('Last star: shout, or get caught and draw 2', () => {
  const s = fixed([[F('sun', 1), F('sun', 2)], [F('sky', 1), F('sky', 2)], [F('sky', 3)]]);
  D.act(s, 'p0', { type: 'play', id: ids(s, 'p0')[0] });
  assert.equal(s.unsaid, 'p0');
  throws(() => D.act(s, 'p0', { type: 'catch' }), 'noCatch');
  D.act(s, 'p2', { type: 'catch' }); // anyone can catch, even out of turn
  assert.equal(s.hands.p0.length, 3);
  assert.equal(s.unsaid, null);
  assert.equal(s.stats.p2.catches, 1);
  // shouting in time saves you
  const t = fixed([[F('sun', 1), F('sun', 2)], [F('sky', 1), F('sky', 2)]]);
  D.act(t, 'p0', { type: 'play', id: ids(t, 'p0')[0] });
  D.act(t, 'p0', { type: 'shout' });
  throws(() => D.act(t, 'p1', { type: 'catch' }), 'noCatch');
  // shouting with the play
  const u = fixed([[F('sun', 1), F('sun', 2)], [F('sky', 1)]]);
  D.act(u, 'p0', { type: 'play', id: ids(u, 'p0')[0], shout: true });
  assert.equal(u.unsaid, null);
  // the window closes when the next player acts
  const w = fixed([[F('sun', 1), F('sun', 2)], [F('sun', 3), F('sky', 2), F('sky', 4)], [F('sky', 3)]]);
  D.act(w, 'p0', { type: 'play', id: ids(w, 'p0')[0] });
  D.act(w, 'p1', { type: 'play', id: ids(w, 'p1')[0] });
  throws(() => D.act(w, 'p2', { type: 'catch' }), 'noCatch');
});

test('round end: points left in hand, lowest total wins the session', () => {
  const s = fixed([[F('sun', 1)], [F('sky', 9), F(null, 'rainbow')], [F('sun', 'nap')]], F('sun', 5), { rounds: 1 });
  D.act(s, 'p0', { type: 'play', id: ids(s, 'p0')[0] });
  assert.equal(s.phase, 'ended');
  const pts = Object.fromEntries(s.result.rows.map((r) => [r.id, r.points]));
  assert.deepEqual(pts, { p0: 0, p1: 49, p2: 20 });
  assert.equal(s.result.rows[0].id, 'p0');
  assert.ok(s.result.sessionOver);
  throws(() => D.act(s, 'p1', { type: 'draw' }), 'roundOver');
  const r = D.nextRound(s);
  assert.equal(r.round, 1); // rematch
});

test('view never leaks: no other hands, no own back faces, no deck order', () => {
  const s = D.setup(P(4));
  const v = D.view(s, 'p1');
  const json = JSON.stringify(v);
  assert.ok(!('cards' in v) && !('draw' in v) && !('hands' in v));
  assert.equal(v.hand.length, 7);
  for (const h of v.hand) assert.deepEqual(Object.keys(h).sort(), ['c', 'id', 'ok', 'v']);
  assert.equal(v.players[1].backs, null);
  assert.equal(v.players[0].backs.length, 7);
  assert.ok(!json.includes('"night"') && !json.includes('"day":{'));
});

test('bots play full sessions at every level without errors', () => {
  for (const lv of ['easy', 'medium', 'hard']) {
    for (const opts of [{}, { stack: true, drawMode: 'until' }, { startSide: 'night', handSize: 10 }]) {
      for (const n of [2, 4, 7]) {
        let s = D.setup(P(n), { rounds: 2, turnTimer: 0, ...opts });
        for (let round = 0; round < 2; round++) {
          let moves = 0;
          while (s.phase !== 'ended') {
            const pid = D.currentPlayer(s);
            const a = botAction(s, pid, lv);
            try { D.act(s, pid, a); } catch (e) {
              if (!e.userError) throw e;
              D.act(s, pid, fallbackAction(s, pid));
            }
            assert.ok(++moves < 5000, 'game should finish');
          }
          if (!s.sessionOver) s = D.nextRound(s);
        }
        assert.ok(s.sessionOver);
        const all = [...Object.values(s.hands).flat(), ...s.draw, ...s.discard];
        assert.equal(new Set(all).size, all.length);
      }
    }
  }
});

test('fallback always gives a legal move', () => {
  for (let k = 0; k < 30; k++) {
    const s = D.setup(P(3), { stack: k % 2 === 0 });
    for (let m = 0; m < 200 && s.phase !== 'ended'; m++) {
      const pid = D.currentPlayer(s);
      D.act(s, pid, fallbackAction(s, pid));
    }
  }
});
