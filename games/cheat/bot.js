// Cheat bots. The host calls botAction(state, pid, level) for each bot it is waiting on.
// Bots only use what a player could know: their own hand, the cards they themselves put in the
// pile, the public claims and the cards turned over in challenges.
import { allowedRanks, canPass, fits, isJoker, rankIdx, deckSize, MAX_PLAY, REVEAL_MS } from './engine.js';

export const LEVELS = {
  easy: { label: 'Easy', emoji: '🐣' },
  medium: { label: 'Medium', emoji: '🦊' },
  hard: { label: 'Hard', emoji: '🐉' },
};

const count = (cards, r) => cards.filter((c) => !isJoker(c) && rankIdx(c) === r).length;
const jokersIn = (cards) => cards.filter(isJoker).length;
const myPileCards = (s, pid) => s.pile.filter((x) => x.p === pid).flatMap((x) => x.cards);

// log-space binomial helpers for the hypergeometric
const lc = (n, k) => { if (k < 0 || k > n) return -Infinity; let v = 0; for (let i = 1; i <= k; i++) v += Math.log((n - k + i) / i); return v; };
// P(exactly k successes when drawing h cards from a pool of U holding K successes)
function exactly(k, h, U, K) {
  if (k < 0 || k > K || k > h || h - k > U - K) return 0;
  return Math.exp(lc(K, k) + lc(U - K, h - k) - lc(U, h));
}

// How players tend to lie: mostly one card, sometimes two.
const LIE_SIZE = [0, 0.8, 0.17, 0.03, 0.01];

// How likely is it that the claim on the table is a lie, from this bot's point of view?
// Bayes: honest players play all the cards of the rank they hold; liars usually play 1–2 cards.
export function lieChance(s, pid) {
  const c = s.claim;
  const hand = s.hands[pid];
  const mine = myPileCards(s, pid);
  const jokersLeft = s.opts.jokers ? 2 - jokersIn(hand) - jokersIn(mine) : 0;
  const K0 = 4 - count(hand, c.rank) - count(mine, c.rank) + jokersLeft;
  if (c.n > K0) return 1; // impossible: I can see too many of them
  // earlier claims of this rank by others (in this pile) probably took some of them out of hands
  const others = s.pile.slice(0, -1).filter((x) => x.p !== pid);
  const claimed = others.filter((x) => x.rank === c.rank).reduce((t, x) => t + x.cards.length, 0);
  const K = Math.max(c.n, Math.round(K0 - claimed * 0.7));
  const h = s.hands[c.p].length + c.n; // their hand before the play
  // cards that could be in their hand: not mine, not in the pile, not set aside
  const hidden = others.reduce((t, x) => t + x.cards.length, 0) + s.dead;
  const U = Math.max(h, deckSize(s.opts) - hand.length - mine.length - hidden);
  let truth = exactly(c.n, h, U, K);
  if (c.n === 4) for (let k = 5; k <= K; k++) truth += exactly(k, h, U, K);
  const PAD = [0, 0, 0.15, 0.1, 0]; // an honest play with one extra bluff card slipped in
  let lie = exactly(0, h, U, K) * LIE_SIZE[c.n] + exactly(c.n - 1, h, U, K) * PAD[c.n];
  // with a choice of rank people pick one they hold, and in "same rank" mode a liar can also pass
  if (s.opts.mode !== 'up') lie *= 0.5;
  if (truth + lie <= 0) return 0.5;
  return Math.max(0, Math.min(1, lie / (truth + lie)));
}

// Picking up the pile hurts me more than it helps me to make a rival pick it up, so bots only call
// when they are fairly sure, when the pile is cheap, or when the claim would win the round.
function decideCall(s, pid, level) {
  const p = lieChance(s, pid);
  const c = s.claim;
  const pile = s.pile.reduce((t, x) => t + x.cards.length, 0);
  const left = s.hands[c.p].length;
  const r = Math.random();
  if (level === 'easy') {
    if (p >= 1) return r < 0.55;
    if (left === 0) return r < 0.5;
    return r < 0.06 + (pile <= 3 ? 0.06 : 0);
  }
  if (level === 'medium') {
    if (p >= 1) return r < 0.9;
    if (left === 0) return r < 0.8;
    return p > 0.6 || r < 0.04;
  }
  if (p >= 1 || left === 0) return true;
  if (pile <= 2 && p > 0.5) return true;
  return r < 0.02;
}

// Which cards are cheapest to lie with: ranks I hold few of and need least soon.
function lieCards(s, pid, rank, level) {
  const hand = s.hands[pid].filter((c) => !isJoker(c));
  const pool = hand.length ? hand : s.hands[pid];
  const n = s.players.length;
  const seat = s.players.findIndex((p) => p.id === pid);
  const soon = (r) => {
    if (s.opts.mode !== 'up') return 0;
    // how many of my own turns until rank r is asked of me again
    for (let k = 1; k <= 13; k++) if ((rank + k * n) % 13 === r) return k;
    return 13;
  };
  const score = (c) => {
    const r = rankIdx(c);
    if (r < 0) return -100; // jokers are worth keeping
    return (level === 'easy' ? Math.random() * 10 : soon(r) * 3 - count(hand, r) * 2 + Math.random());
  };
  return pool.slice().sort((a, b) => score(b) - score(a));
}

function choosePlay(s, pid, level) {
  const hand = s.hands[pid];
  const allowed = allowedRanks(s);
  const J = hand.filter(isJoker);
  // best truthful option: the allowed rank I hold the most of
  let best = allowed[0]; let bestN = -1;
  for (const r of allowed) {
    const k = count(hand, r) + (s.opts.mode === 'same' && s.rank == null ? Math.random() * 0.5 : 0);
    if (k > bestN) { bestN = k; best = r; }
  }
  const truth = hand.filter((c) => !isJoker(c) && rankIdx(c) === best).slice(0, MAX_PLAY);
  const pile = s.pile.reduce((t, x) => t + x.cards.length, 0);
  // going out: everything left fits the claim
  if (hand.length <= MAX_PLAY && hand.every((c) => fits(c, best))) return { type: 'play', cards: hand.slice(), rank: best };
  if (truth.length) {
    const cards = truth.slice();
    // jokers ride along when I am close to the end
    if (level !== 'easy') for (const j of J) if (cards.length < MAX_PLAY && hand.length - cards.length <= 3) cards.push(j);
    // hard bots slip one extra card under an honest play now and then
    const bluffRate = level === 'hard' ? 0.3 : level === 'medium' ? 0.15 : 0.05;
    if (cards.length < MAX_PLAY && cards.length <= 2 && pile < 10 && Math.random() < bluffRate) {
      const extra = lieCards(s, pid, best, level).find((c) => !cards.includes(c) && !isJoker(c));
      if (extra) cards.push(extra);
    }
    return { type: 'play', cards, rank: best };
  }
  // nothing fits
  if (canPass(s)) {
    const bluff = level === 'hard' ? 0.35 : level === 'medium' ? 0.25 : 0.1;
    if (pile > 8 || Math.random() > bluff) return { type: 'pass' };
  }
  if (J.length && level !== 'easy') return { type: 'play', cards: [J[0]], rank: best };
  const order = lieCards(s, pid, best, level);
  const two = level !== 'easy' && pile < 6 && hand.length > 6 && Math.random() < (level === 'hard' ? 0.3 : 0.15);
  return { type: 'play', cards: order.slice(0, two ? 2 : 1), rank: best };
}

export function botAction(s, pid, level = 'medium') {
  if (s.phase === 'challenge') return { type: decideCall(s, pid, level) ? 'call' : 'believe' };
  if (s.phase === 'reveal') return { type: 'next' };
  return choosePlay(s, pid, level);
}

// Safe move for timeouts and rejected moves: let it go / play one card / pass.
export function fallbackAction(s, pid) {
  if (s.phase === 'challenge') return { type: 'believe' };
  if (s.phase === 'reveal') return { type: 'next' };
  const allowed = allowedRanks(s);
  const hand = s.hands[pid];
  for (const r of allowed) {
    const fit = hand.filter((c) => !isJoker(c) && rankIdx(c) === r).slice(0, MAX_PLAY);
    if (fit.length) return { type: 'play', cards: fit, rank: r };
  }
  if (canPass(s)) return { type: 'pass' };
  const nonJ = hand.filter((c) => !isJoker(c));
  return { type: 'play', cards: [(nonJ[0] ?? hand[0])], rank: allowed[0] };
}

// Watchable pacing: think for a moment when playing, react fast-ish to a claim,
// and never cut the reveal short.
export function delay(s, pid) {
  if (s.phase === 'reveal') return (Math.max(0, s.deadline - Date.now()) + 150) / 0.8;
  // the first bot thinks for a moment, the rest follow quickly so the call window never drags
  if (s.phase === 'challenge') return Object.keys(s.responded).length ? 300 + Math.random() * 400 : 900 + Math.random() * 1100;
  return 1300;
}
