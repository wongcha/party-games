// Dummy bots. The host calls botAction(state, pid, level) whenever it's a bot's
// turn and applies one action at a time, so players can watch each move.
import { classifyMeld, canLayOff, cardValue, rankNum, suitOf, rankOf, SPETO, completesMeld } from './engine.js';

export const LEVELS = {
  easy: { label: 'Easy', emoji: '🐣' },
  medium: { label: 'Medium', emoji: '🦊' },
  hard: { label: 'Hard', emoji: '🐉' },
};

const sum = (cards, opts) => cards.reduce((t, c) => t + cardValue(c, opts), 0);

// All melds that can be formed from `cards`.
export function candidateMelds(cards, opts) {
  const out = [];
  const byRank = {};
  for (const c of cards) (byRank[rankOf(c)] ??= []).push(c);
  for (const g of Object.values(byRank)) {
    if (g.length >= 3) {
      if (g.length === 4) out.push(g.slice());
      for (let i = 0; i < g.length; i++) {
        const three = g.filter((_, j) => j !== i);
        if (three.length === 3) out.push(three);
      }
      if (g.length === 3) out.push(g.slice());
    }
  }
  const bySuit = {};
  for (const c of cards) (bySuit[suitOf(c)] ??= []).push(c);
  for (const g of Object.values(bySuit)) {
    let vals = [...new Set(g.map(rankNum))];
    if (vals.includes(1)) {
      if (!opts.aceLow) vals = vals.filter((v) => v !== 1);
      if (opts.aceHigh) vals.push(14);
    }
    vals.sort((a, b) => a - b);
    const card = (v) => g.find((c) => rankNum(c) === (v === 14 ? 1 : v));
    // every contiguous window of length >= 3
    for (let i = 0; i < vals.length; i++) {
      let j = i;
      while (j + 1 < vals.length && vals[j + 1] === vals[j] + 1) j++;
      for (let a = i; a <= j; a++) for (let b = a + 2; b <= j; b++) {
        out.push(vals.slice(a, b + 1).map(card));
      }
      i = j;
    }
  }
  return out.filter((m) => classifyMeld(m, opts));
}

// Greedy set of disjoint melds with the most points, always leaving `keep` cards.
export function bestMelds(hand, opts, keep = 1) {
  const cands = candidateMelds(hand, opts)
    .map((m) => ({ m, v: sum(m, opts) + m.length }))
    .sort((a, b) => b.v - a.v);
  const used = new Set();
  const chosen = [];
  for (const { m } of cands) {
    if (m.some((c) => used.has(c))) continue;
    if (hand.length - used.size - m.length < keep) continue;
    m.forEach((c) => used.add(c));
    chosen.push(m);
  }
  return chosen;
}

// How useful a card is to keep: partners for future sets / runs.
function keepScore(card, hand) {
  let s = 0;
  for (const c of hand) {
    if (c === card) continue;
    if (rankOf(c) === rankOf(card)) s += 3;
    if (suitOf(c) === suitOf(card)) {
      const d = Math.abs(rankNum(c) - rankNum(card));
      if (d === 1) s += 3;
      else if (d === 2) s += 1.5;
    }
  }
  return s;
}

function chooseDiscard(s, pid, level) {
  const hand = s.hands[pid];
  const opts = s.opts;
  const risky = (c) => SPETO.includes(c) || s.melds.some((m) => canLayOff(m, c, opts)) || completesMeld(c, s.discard, opts);
  if (level === 'easy') {
    // a beginner: mostly random, but doesn't throw away obvious gifts most of the time
    const safe = hand.filter((c) => !risky(c));
    const from = safe.length && Math.random() < 0.75 ? safe : hand;
    return from[Math.floor(Math.random() * from.length)];
  }
  let best = null;
  let bestScore = -Infinity;
  for (const c of hand) {
    let score = cardValue(c, opts) - keepScore(c, hand) * (level === 'hard' ? 4 : 3);
    if (SPETO.includes(c)) score -= level === 'hard' ? 200 : 120; // never feed a speto
    if (s.melds.some((m) => canLayOff(m, c, opts))) score -= level === 'hard' ? 150 : 100; // ทิ้งมี่ risk
    if (completesMeld(c, s.discard, opts)) score -= level === 'hard' ? 150 : 100; // ทิ้งเต็ม: -50 straight away
    if (rankOf(c) === rankOf(s.head) || (suitOf(c) === suitOf(s.head) && Math.abs(rankNum(c) - rankNum(s.head)) <= 2)) {
      if (s.discard.includes(s.head)) score -= level === 'hard' ? 60 : 30; // ทิ้งปี้หัว risk
    }
    if (level === 'hard') {
      const top = s.discard[s.discard.length - 1];
      if (top && (rankOf(top) === rankOf(c) || (suitOf(top) === suitOf(c) && Math.abs(rankNum(top) - rankNum(c)) <= 2))) score -= 8;
    }
    if (score > bestScore) { bestScore = score; best = c; }
  }
  return best;
}

// Best way to collect the discard at `idx`, or null.
function collectPlan(s, pid, idx) {
  const opts = s.opts;
  const target = s.discard[idx];
  const others = s.discard.slice(idx + 1);
  const pool = [...s.hands[pid], ...others];
  let best = null;
  const mayLayOff = !opts.mustBeBornToLayOff || s.born[pid];
  for (const m of mayLayOff ? s.melds : []) {
    if (canLayOff(m, target, opts) && pool.length >= 1) {
      const v = cardValue(target, opts);
      if (!best || v > best.v) best = { action: { type: 'collect', index: idx, meldId: m.id }, v };
    }
  }
  for (const m of candidateMelds([target, ...pool], opts)) {
    if (!m.includes(target)) continue;
    if (pool.length - (m.length - 1) < 1) continue;
    const v = sum(m, opts);
    if (!best || v > best.v) best = { action: { type: 'collect', index: idx, cards: m.filter((c) => c !== target) }, v };
  }
  if (!best) return null;
  const takenRisk = others.reduce((t, c) => t + cardValue(c, opts), 0);
  best.score = best.v + (target === s.head ? opts.headBonus : 0) - takenRisk * (s.stock.length < 8 ? 0.8 : 0.25) + others.length * 2;
  return best;
}

function chooseDraw(s, pid, level) {
  const top = s.discard.length - 1;
  if (top < 0) return { type: 'draw' };
  if (level === 'easy') {
    const p = collectPlan(s, pid, top);
    if (p && Math.random() < 0.35) return p.action;
    return { type: 'draw' };
  }
  if (level === 'medium') {
    const p = collectPlan(s, pid, top);
    return p ? p.action : { type: 'draw' };
  }
  let best = null;
  for (let i = top; i >= 0; i--) {
    const p = collectPlan(s, pid, i);
    if (p && p.score > 0 && (!best || p.score > best.score)) best = p;
  }
  return best ? best.action : { type: 'draw' };
}

function choosePlay(s, pid, level) {
  const hand = s.hands[pid];
  const opts = s.opts;
  const meldChance = { easy: 0.6, medium: 1, hard: 1 }[level];
  if (hand.length > 1 && Math.random() < meldChance) {
    const melds = bestMelds(hand, opts);
    if (melds.length) return { type: 'meld', cards: melds[0] };
  }
  const mayLayOff = !opts.mustBeBornToLayOff || s.born[pid];
  if (mayLayOff && hand.length > 1 && (level !== 'easy' || Math.random() < 0.5)) {
    for (const c of hand) for (const m of s.melds) if (canLayOff(m, c, opts)) return { type: 'layoff', card: c, meldId: m.id };
  }
  return { type: 'discard', card: chooseDiscard(s, pid, level) };
}

export function botAction(s, pid, level = 'medium') {
  if (s.phase === 'draw') return chooseDraw(s, pid, level);
  return choosePlay(s, pid, level);
}

// Always-legal move if a chosen one is rejected.
export function fallbackAction(s, pid) {
  if (s.phase === 'draw') return { type: 'draw' };
  return { type: 'discard', card: s.hands[pid][0] };
}
