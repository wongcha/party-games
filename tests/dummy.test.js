import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../games/dummy/engine.js';

const P = [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Bo' }];

// Build a state with a known layout instead of a shuffled deck.
function rig({ a, b, stock = [], discard = ['9D'], head = discard[0] }) {
  const s = D.setup(P, {}, () => 0.5);
  s.hands = { a: a.slice(), b: b.slice() };
  s.stock = stock.slice();
  s.discard = discard.slice();
  s.head = head;
  s.turn = 0;
  s.phase = 'draw';
  return s;
}

test('deal sizes', () => {
  for (const [n, size] of [[2, 11], [3, 9], [4, 7]]) {
    const players = Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
    const s = D.setup(players);
    players.forEach((p) => assert.equal(s.hands[p.id].length, size));
    assert.equal(s.discard.length, 1);
    assert.equal(s.stock.length, 52 - n * size - 1);
  }
});

test('meld classification', () => {
  assert.equal(D.classifyMeld(['7C', '7D', '7H']).type, 'set');
  assert.equal(D.classifyMeld(['7C', '7D', '7H', '7S']).type, 'set');
  assert.equal(D.classifyMeld(['5H', '3H', '4H']).type, 'run');
  assert.deepEqual(D.classifyMeld(['5H', '3H', '4H']).cards, ['3H', '4H', '5H']);
  assert.equal(D.classifyMeld(['AS', '2S', '3S']).type, 'run');
  assert.equal(D.classifyMeld(['QS', 'KS', 'AS']), null);
  assert.equal(D.classifyMeld(['QS', 'KS', 'AS'], { ...D.DEFAULT_OPTIONS, aceHigh: true }).type, 'run');
  assert.equal(D.classifyMeld(['5H', '6H']), null);
  assert.equal(D.classifyMeld(['5H', '6H', '8H']), null);
  assert.equal(D.classifyMeld(['5H', '6D', '7H']), null);
});

test('card values', () => {
  assert.equal(D.cardValue('AH'), 15);
  assert.equal(D.cardValue('5H'), 5);
  assert.equal(D.cardValue('10H'), 10);
  assert.equal(D.cardValue('KD'), 10);
  assert.equal(D.cardValue('QS'), 50);
  assert.equal(D.cardValue('2C'), 50);
});

test('cannot act out of turn or discard before drawing', () => {
  const s = rig({ a: ['3C', '4C'], b: ['5D', '6D'], stock: ['KH'] });
  assert.throws(() => D.act(s, 'b', { type: 'draw' }), /not your turn/);
  assert.throws(() => D.act(s, 'a', { type: 'discard', card: '3C' }), /Draw or collect/);
});

test('draw, meld, lay off, discard', () => {
  const s = rig({ a: ['3C', '4C', '9H', 'KD'], b: ['6C', 'JD', 'JS'], stock: ['JH', '5C', '2D'] });
  D.act(s, 'a', { type: 'draw' }); // 2D
  assert.throws(() => D.act(s, 'a', { type: 'draw' }));
  assert.throws(() => D.act(s, 'a', { type: 'meld', cards: ['3C', '4C', '9H'] }), /valid meld/);
  D.act(s, 'a', { type: 'discard', card: '2D' });
  assert.equal(s.turn, 1);
  D.act(s, 'b', { type: 'draw' }); // 5C
  D.act(s, 'b', { type: 'discard', card: '5C' });
  // Ann collects 5C with 3C 4C
  D.act(s, 'a', { type: 'collect', index: 2, cards: ['3C', '4C'] });
  assert.equal(s.melds.length, 1);
  assert.deepEqual(s.melds[0].cards.map((x) => x.c), ['3C', '4C', '5C']);
  D.act(s, 'a', { type: 'discard', card: '9H' });
  D.act(s, 'b', { type: 'draw' }); // JH
  D.act(s, 'b', { type: 'layoff', card: '6C', meldId: 1 });
  assert.deepEqual(s.melds[0].cards.map((x) => x.c), ['3C', '4C', '5C', '6C']);
  assert.equal(s.melds[0].cards[3].by, 'b');
  assert.throws(() => D.act(s, 'b', { type: 'meld', cards: ['JD', 'JS', 'JH'] }), /keep at least one/);
});

test('must keep a card to discard', () => {
  const s = rig({ a: ['7C', '7D'], b: ['KD'], stock: ['7H'] });
  D.act(s, 'a', { type: 'draw' });
  assert.throws(() => D.act(s, 'a', { type: 'meld', cards: ['7C', '7D', '7H'] }), /keep at least one/);
});

test('collect takes the card and everything above it', () => {
  const s = rig({ a: ['8S', '8D', 'KC'], b: ['2H'], discard: ['9D', '8H', '4C', 'JC'] });
  D.act(s, 'a', { type: 'collect', index: 1, cards: ['8S', '8D'] });
  assert.deepEqual(s.discard, ['9D']);
  assert.deepEqual(s.hands.a.sort(), ['4C', 'JC', 'KC'].sort());
  assert.equal(s.phase, 'play');
});

test('collected card can be laid off on an existing meld', () => {
  const s = rig({ a: ['KC', 'QD'], b: ['2H'], discard: ['9D', '6H'] });
  s.melds.push({ id: 9, owner: 'b', type: 'run', cards: ['3H', '4H', '5H'].map((c) => ({ c, by: 'b' })) });
  D.act(s, 'a', { type: 'collect', index: 1, meldId: 9 });
  assert.deepEqual(s.melds[0].cards.map((x) => x.c), ['3H', '4H', '5H', '6H']);
  assert.equal(s.melds[0].cards[3].by, 'a');
});

test('invalid collect leaves state untouched', () => {
  const s = rig({ a: ['8S', 'KD', 'KC'], b: ['2H'], discard: ['9D', '8H'] });
  const before = JSON.stringify(s);
  assert.throws(() => D.act(s, 'a', { type: 'collect', index: 1, cards: ['KD', 'KC'] }));
  assert.equal(JSON.stringify(s), before);
});

test('head card bonus', () => {
  const s = rig({ a: ['9S', '9H', 'KC'], b: ['2H'], discard: ['9D'] });
  D.act(s, 'a', { type: 'collect', index: 0, cards: ['9S', '9H'] });
  assert.equal(s.bonuses.a[0].points, 50);
});

test('dark knock scoring', () => {
  const s = rig({ a: ['3D', '4D', '5D', '9C'], b: ['QS', 'KD'], stock: ['2S', '6D'] });
  D.act(s, 'a', { type: 'draw' }); // 6D
  D.act(s, 'a', { type: 'meld', cards: ['3D', '4D', '5D', '6D'] });
  D.act(s, 'a', { type: 'discard', card: '9C' });
  assert.equal(s.phase, 'ended');
  const ra = s.result.rows.find((r) => r.id === 'a');
  const rb = s.result.rows.find((r) => r.id === 'b');
  assert.equal(ra.melded, 20);
  assert.equal(ra.bonus, 100); // dark knock = 50 x 2
  assert.equal(ra.total, 120);
  assert.equal(rb.inHand, -60);
  assert.equal(rb.total, -60);
  assert.equal(s.totals.a, 120);
});

test('normal knock after melding in an earlier turn', () => {
  const s = rig({ a: ['3D', '4D', '5D', '9C', 'KH'], b: ['2H', '8S', '7S'], stock: ['4S', 'JC', '6D'] });
  D.act(s, 'a', { type: 'draw' }); // 6D
  D.act(s, 'a', { type: 'meld', cards: ['3D', '4D', '5D'] });
  D.act(s, 'a', { type: 'discard', card: '9C' });
  D.act(s, 'b', { type: 'draw' }); // JC
  D.act(s, 'b', { type: 'discard', card: 'JC' });
  D.act(s, 'a', { type: 'draw' }); // 4S
  D.act(s, 'a', { type: 'layoff', card: '6D', meldId: 1 });
  assert.throws(() => D.act(s, 'a', { type: 'layoff', card: '4S', meldId: 1 }));
  D.act(s, 'a', { type: 'discard', card: '4S' });
  assert.equal(s.hands.a.length, 1); // KH still there
  D.act(s, 'b', { type: 'draw' });
});

test('fool discard penalty', () => {
  const s = rig({ a: ['6H', 'KC', 'QC'], b: ['2S', 'JD', '9S'], stock: ['8C', '8D'] });
  s.melds.push({ id: 5, owner: 'b', type: 'run', cards: ['3H', '4H', '5H'].map((c) => ({ c, by: 'b' })) });
  D.act(s, 'a', { type: 'draw' });
  D.act(s, 'a', { type: 'discard', card: '6H' }); // fits b's meld
  D.act(s, 'b', { type: 'collect', index: s.discard.length - 1, meldId: 5 });
  assert.equal(s.bonuses.a.at(-1).points, -50);
});

test('stock runs out ends the round on draw', () => {
  const s = rig({ a: ['3C', '9D'], b: ['KH', 'QH'], stock: [] });
  D.act(s, 'a', { type: 'draw' });
  assert.equal(s.phase, 'ended');
  assert.equal(s.result.knocker, null);
});

test('views hide other hands', () => {
  const s = D.setup(P);
  const v = D.view(s, 'a');
  assert.equal(v.hand.length, 11);
  assert.equal(JSON.stringify(v).includes(JSON.stringify(s.hands.b)), false);
  assert.equal(v.players.find((p) => p.id === 'b').cards, 11);
  const spect = D.view(s, 'zz');
  assert.equal(spect.hand, null);
});

test('next round keeps totals and rotates starter', () => {
  const s = rig({ a: ['3C', '9D'], b: ['KH', 'QH'], stock: [] });
  D.act(s, 'a', { type: 'draw' });
  const n = D.nextRound(s);
  assert.equal(n.round, 2);
  assert.equal(n.turn, 1);
  assert.equal(n.totals.a, s.totals.a);
});

test('random full games never crash and conserve cards', () => {
  for (let g = 0; g < 200; g++) {
    const players = Array.from({ length: 2 + (g % 3) }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
    let s = D.setup(players);
    let steps = 0;
    while (s.phase !== 'ended' && steps++ < 2000) {
      const pid = s.players[s.turn].id;
      if (s.phase === 'draw') {
        // try to collect the top card using any meld in hand
        let done = false;
        const top = s.discard.length - 1;
        if (top >= 0) {
          const hand = s.hands[pid];
          outer: for (let i = 0; i < hand.length; i++) for (let j = i + 1; j < hand.length; j++) {
            try { D.act(s, pid, { type: 'collect', index: top, cards: [hand[i], hand[j]] }); done = true; break outer; } catch (e) { if (!e.userError) throw e; }
          }
        }
        if (!done) D.act(s, pid, { type: 'draw' });
        continue;
      }
      const hand = s.hands[pid];
      for (const m of s.melds) for (const c of hand.slice()) {
        try { D.act(s, pid, { type: 'layoff', card: c, meldId: m.id }); } catch (e) { if (!e.userError) throw e; }
      }
      D.act(s, pid, { type: 'discard', card: s.hands[pid][0] });
    }
    assert.equal(s.phase, 'ended');
    const count = s.stock.length + s.discard.length + s.melds.reduce((t, m) => t + m.cards.length, 0) + Object.values(s.hands).reduce((t, h) => t + h.length, 0);
    assert.equal(count, 52);
    const all = [...s.stock, ...s.discard, ...s.melds.flatMap((m) => m.cards.map((x) => x.c)), ...Object.values(s.hands).flat()];
    assert.equal(new Set(all).size, 52);
  }
});
