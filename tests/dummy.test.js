import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../games/dummy/engine.js';

const P = [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Bo' }];

// Build a state with a known layout instead of a shuffled deck.
function rig({ a, b, stock = [], discard = ['9D'], head = discard[0], born = {} }) {
  const s = D.setup(P, {}, () => 0.5);
  s.hands = { a: a.slice(), b: b.slice() };
  s.stock = stock.slice();
  s.discard = discard.slice();
  s.discardBy = discard.map((_, i) => (i === 0 ? null : 'b'));
  s.head = head;
  s.turn = 0;
  s.phase = 'draw';
  s.born = { ...born };
  return s;
}
const meld = (id, owner, cards) => ({ id, owner, type: 'run', cards: cards.map((c) => ({ c, by: owner })) });
const keys = (s, pid) => s.bonuses[pid].map((b) => `${b.k}:${b.points}`);

test('deal sizes', () => {
  for (const [n, size] of [[2, 11], [3, 9], [4, 7]]) {
    const players = Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
    const s = D.setup(players);
    players.forEach((p) => assert.equal(s.hands[p.id].length, size));
    assert.equal(s.discard.length, 1);
    assert.equal(s.stock.length, 52 - n * size - 1);
  }
});

test('melds: A is high only (Q-K-A ok, A-2-3 not)', () => {
  assert.equal(D.classifyMeld(['7C', '7D', '7H']).type, 'set');
  assert.equal(D.classifyMeld(['7C', '7D', '7H', '7S']).type, 'set');
  assert.deepEqual(D.classifyMeld(['5H', '3H', '4H']).cards, ['3H', '4H', '5H']);
  assert.deepEqual(D.classifyMeld(['AS', 'QS', 'KS']).cards, ['QS', 'KS', 'AS']);
  assert.equal(D.classifyMeld(['AS', '2S', '3S']), null);
  assert.equal(D.classifyMeld(['KS', 'AS', '2S']), null);
  assert.equal(D.classifyMeld(['5H', '6H']), null);
  assert.equal(D.classifyMeld(['5H', '6H', '8H']), null);
  assert.equal(D.classifyMeld(['5H', '6D', '7H']), null);
});

test('card values', () => {
  assert.deepEqual(['AH', '5H', '10H', 'KD', 'QS', '2C', 'QH', '2D'].map((c) => D.cardValue(c)), [15, 5, 10, 10, 50, 50, 10, 5]);
});

test('turn order and phases are enforced', () => {
  const s = rig({ a: ['3C', '4C'], b: ['5D', '6D'], stock: ['KH'] });
  assert.throws(() => D.act(s, 'b', { type: 'draw' }), { key: 'notYourTurn' });
  assert.throws(() => D.act(s, 'a', { type: 'discard', card: '3C' }), { key: 'drawFirst' });
  D.act(s, 'a', { type: 'draw' });
  assert.throws(() => D.act(s, 'a', { type: 'draw' }), { key: 'alreadyDrew' });
});

test('must be born (melded) before laying off', () => {
  const s = rig({ a: ['6H', 'KC', 'QD'], b: ['2S'], stock: ['8C'] });
  s.melds.push(meld(9, 'b', ['3H', '4H', '5H']));
  D.act(s, 'a', { type: 'draw' });
  assert.throws(() => D.act(s, 'a', { type: 'layoff', card: '6H', meldId: 9 }), { key: 'mustBeBorn' });
  s.born.a = true;
  D.act(s, 'a', { type: 'layoff', card: '6H', meldId: 9 });
  assert.equal(s.melds[0].cards.at(-1).by, 'a');
});

test('must keep a card to discard', () => {
  const s = rig({ a: ['7C', '7D'], b: ['KD'], stock: ['7H'] });
  D.act(s, 'a', { type: 'draw' });
  assert.throws(() => D.act(s, 'a', { type: 'meld', cards: ['7C', '7D', '7H'] }), { key: 'keepOne' });
});

test('collect takes the card and everything above it, and must meld it', () => {
  const s = rig({ a: ['8S', '8D', 'KC'], b: ['2H'], discard: ['9D', '8H', '4C', 'JC'] });
  assert.throws(() => D.act(s, 'a', { type: 'collect', index: 1, cards: ['KC', '8S'] }), { key: 'notAMeld' });
  D.act(s, 'a', { type: 'collect', index: 1, cards: ['8S', '8D'] });
  assert.deepEqual(s.discard, ['9D']);
  assert.deepEqual(s.hands.a.sort(), ['4C', 'JC', 'KC'].sort());
  assert.equal(s.born.a, true);
});

test('cards picked up above the target can be used in the meld', () => {
  const s = rig({ a: ['5S', 'KC'], b: ['2H'], discard: ['9D', '6S', '7S'] });
  D.act(s, 'a', { type: 'collect', index: 1, cards: ['5S', '7S'] });
  assert.deepEqual(s.melds[0].cards.map((x) => x.c), ['5S', '6S', '7S']);
});

test('invalid collect leaves state untouched', () => {
  const s = rig({ a: ['8S', 'KD', 'KC'], b: ['2H'], discard: ['9D', '8H'] });
  const before = JSON.stringify(s);
  assert.throws(() => D.act(s, 'a', { type: 'collect', index: 1, cards: ['KD', 'KC'] }));
  assert.equal(JSON.stringify(s), before);
});

test('เกิดหัว +50 and ทิ้งปี้หัว -50', () => {
  // head 3C, Bo discarded 4C on top; Ann melds 3C 4C 5C
  const s = rig({ a: ['5C', 'KH', 'QH'], b: ['2H'], discard: ['3C', '4C'] });
  D.act(s, 'a', { type: 'collect', index: 0, cards: ['4C', '5C'] });
  assert.deepEqual(keys(s, 'a'), ['head:50']);
  assert.deepEqual(keys(s, 'b'), ['feedHead:-50']);
});

test('ทิ้งมี่: discarding a card that fits a table meld, then someone collects it', () => {
  const s = rig({ a: ['6H', 'KC', 'QC'], b: ['2S', 'JD', '9S'], stock: ['8C', '8D'], born: { b: true } });
  s.melds.push(meld(5, 'b', ['3H', '4H', '5H']));
  D.act(s, 'a', { type: 'draw' });
  D.act(s, 'a', { type: 'discard', card: '6H' });
  D.act(s, 'b', { type: 'collect', index: s.discard.length - 1, meldId: 5 });
  assert.deepEqual(keys(s, 'a'), ['feedLayoff:-50']);
});

test('ทิ้งเต็ม: discard completes a meld with cards in the pile', () => {
  const s = rig({ a: ['7C', 'KH'], b: ['2S'], stock: ['9H'], discard: ['JD', '5C', '6C'] });
  D.act(s, 'a', { type: 'draw' });
  D.act(s, 'a', { type: 'discard', card: '7C' });
  assert.deepEqual(keys(s, 'a'), ['fullDiscard:-50']);
});

test('dark knock doubles the knocker score, unborn players lose double', () => {
  const s = rig({ a: ['3D', '4D', '5D', '9C'], b: ['QS', 'KD'], stock: ['2S', '6D'] });
  D.act(s, 'a', { type: 'draw' }); // 6D
  D.act(s, 'a', { type: 'meld', cards: ['3D', '4D', '5D', '6D'] });
  D.act(s, 'a', { type: 'discard', card: '9C' });
  assert.equal(s.phase, 'ended');
  const ra = s.result.rows.find((r) => r.id === 'a');
  const rb = s.result.rows.find((r) => r.id === 'b');
  // all diamonds too: dark x2, colour x2
  assert.deepEqual(s.result.kinds, ['dark', 'color']);
  assert.equal(ra.total, (20 + 50) * 4);
  assert.equal(rb.inHand, -120);
  assert.equal(rb.notBorn, true);
});

test('normal knock after melding earlier; speto knock bonus', () => {
  const s = rig({ a: ['3D', '4D', '5D', '9C', 'QS'], b: ['2H', '8S', '7S'], stock: ['4S', 'JC', '6C'] });
  D.act(s, 'a', { type: 'draw' }); // 6C
  D.act(s, 'a', { type: 'meld', cards: ['3D', '4D', '5D'] });
  D.act(s, 'a', { type: 'discard', card: '9C' });
  D.act(s, 'b', { type: 'draw' });
  D.act(s, 'b', { type: 'discard', card: 'JC' });
  D.act(s, 'a', { type: 'draw' }); // 4S
  D.act(s, 'a', { type: 'discard', card: '4S' });
  D.act(s, 'b', { type: 'draw' }); // stock is empty: the round ends
  assert.equal(s.phase, 'ended');
  assert.equal(s.result.knocker, null);

  const t = rig({ a: ['3D', '4D', '5D', 'QS'], b: ['2H'], stock: ['6D'], born: { a: true } });
  D.act(t, 'a', { type: 'draw' });
  D.act(t, 'a', { type: 'meld', cards: ['3D', '4D', '5D', '6D'] });
  D.act(t, 'a', { type: 'discard', card: 'QS' });
  assert.deepEqual(keys(t, 'a'), ['knock:50', 'spetoKnock:50']);
  assert.deepEqual(t.result.kinds, ['color']); // born before: not dark
});

test('views hide other hands', () => {
  const s = D.setup(P);
  const v = D.view(s, 'a');
  assert.equal(v.hand.length, 11);
  assert.equal(JSON.stringify(v).includes(JSON.stringify(s.hands.b)), false);
  assert.equal(D.view(s, 'zz').hand, null);
});

test('next round keeps totals and rotates starter', () => {
  const s = rig({ a: ['3C', '9D'], b: ['KH', 'QH'], stock: [] });
  D.act(s, 'a', { type: 'draw' });
  const n = D.nextRound(s);
  assert.equal(n.round, 2);
  assert.equal(n.turn, 1);
  assert.equal(n.totals.a, s.totals.a);
});

test('collect without a pile index is rejected with pickDiscard', () => {
  const s = D.setup(P, {}, () => 0.5);
  const pid = s.players[s.turn].id;
  for (const index of [null, undefined, 0.5, '0', -1, 99]) {
    assert.throws(() => D.act(s, pid, { type: 'collect', index, cards: [] }), { key: 'pickDiscard' });
  }
});
