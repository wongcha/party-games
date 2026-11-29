// Slave bots. The host calls botAction(state, pid, level) for each bot it is waiting on.
// Bots only use what a player could know: their own hand plus every card played so far.
import { legalPlays, classify, beats, rankOf, rankIdx, cardKey, sortCards, newDeck, allPlays } from './engine.js';

export const LEVELS = {
  easy: { label: 'Easy', emoji: '🐣' },
  medium: { label: 'Medium', emoji: '🦊' },
  hard: { label: 'Hard', emoji: '🐉' },
};

const TWO = 12;
const ACE = 11;

function groups(hand) {
  const g = {};
  for (const c of hand) (g[rankIdx(c)] ??= []).push(c);
  return g;
}

// Cards nobody has seen yet: not in my hand and not played this round.
function unseen(s, pid) {
  const seen = new Set([...s.hands[pid], ...playedThisRound(s)]);
  return newDeck().filter((c) => !seen.has(c));
}
const playedThisRound = (s) => s.allPlayed ?? [];

// Could any unseen cards beat this combo (assuming one opponent could hold them)?
function unbeatable(cards, s, pid) {
  const combo = classify(cards, s.opts);
  if (!combo) return false;
  const pool = unseen(s, pid);
  if (!pool.length) return true;
  const plays = allPlays(pool, s.opts).filter((p) => p.length >= cards.length);
  return !plays.some((p) => { const c = classify(p, s.opts); return c && beats(c, combo, s.opts, s.revolution); });
}

// How "expensive" a play is: breaking a group and spending power cards costs more.
function cost(cards, hand, s, level) {
  const g = groups(hand);
  const r = rankIdx(cards[0]);
  const isSet = cards.every((c) => rankIdx(c) === r);
  const rev = s.revolution;
  const strength = (rr) => (rev ? 12 - rr : rr);
  let v = 0;
  if (isSet) {
    v += strength(r) * 10;
    const left = g[r].length - cards.length;
    if (left > 0) v += level === 'easy' ? 5 : 40 + left * 10; // breaking a pair/triple
    if (!rev && r === TWO) v += 60;
    if (cards.length === 4) v += 50;
  } else {
    // straights shed many cards: cheaper per card; cost from their top card
    v += strength(Math.max(...cards.map(rankIdx))) * 6 - cards.length * 8;
    for (const c of cards) if (g[rankIdx(c)].length > 1) v += 25;
  }
  // within the same rank, keep the high suits
  v += cards.reduce((t, c) => t + (cardKey(c) % 4), 0) * 0.5;
  return v;
}

function leavesOnlyTwos(hand, cards) {
  const rest = hand.filter((c) => !cards.includes(c));
  return rest.length > 0 && rest.every((c) => rankOf(c) === '2');
}
const fouls = (s, hand, cards) => s.opts.noFinishOn2 && hand.length === cards.length && cards.some((c) => rankOf(c) === '2');

export function botAction(s, pid, level = 'medium') {
  if (s.phase === 'exchange') return giveBack(s, pid, level);
  const hand = s.hands[pid];
  const plays = legalPlays(s, pid).filter((p) => !fouls(s, hand, p) || legalPlays(s, pid).every((q) => fouls(s, hand, q)));
  const top = s.pile[s.pile.length - 1] ?? null;
  if (!plays.length) return top ? { type: 'pass' } : fallbackAction(s, pid);

  // going out with this play? always do it (unless it is a foul)
  const out = plays.find((p) => p.length === hand.length && !fouls(s, hand, p));
  if (out) return { type: 'play', cards: out };

  const scored = plays.map((p) => {
    let c = cost(p, hand, s, level);
    if (s.opts.noFinishOn2 && leavesOnlyTwos(hand, p)) c += 500;
    // a triple/four used to cut a smaller combo is a strong card: save it unless needed
    if (top && p.length !== top.cards.length) c += 45 + p.length * 10;
    // play 2s early when finishing on a 2 is banned
    if (s.opts.noFinishOn2 && p.every((x) => rankOf(x) === '2') && hand.length > p.length) c -= 50;
    return { p, c };
  }).sort((a, b) => a.c - b.c);

  const others = s.players.filter((x) => x.id !== pid && s.hands[x.id].length > 0 && !s.out.includes(x.id));
  const danger = others.some((x) => s.hands[x.id].length <= 2);

  if (level === 'easy') {
    if (top && Math.random() < 0.25) return { type: 'pass' };
    if (!top) {
      // lead the lowest card, as a whole group
      const g = groups(hand);
      const low = sortCards(hand).find((c) => !s.mustPlay3C || c === '3C');
      const set = g[rankIdx(low)];
      const pick = plays.find((p) => p.length === set.length && p.includes(low)) ?? plays.find((p) => p.includes(low)) ?? scored[0].p;
      return { type: 'play', cards: pick };
    }
    return { type: 'play', cards: scored[0].p };
  }

  // hard: if what is left after this play is a single unbeatable play, or this play is
  // unbeatable and the rest is one play, go for it
  if (level === 'hard') {
    for (const { p } of scored) {
      const rest = hand.filter((c) => !p.includes(c));
      if (classify(rest, s.opts) && !fouls(s, rest, rest) && unbeatable(p, s, pid)) return { type: 'play', cards: p };
    }
  }

  if (!top) {
    // lead: shed the cheapest group whole; prefer groups and runs that use up low cards
    const leads = scored.map(({ p, c }) => {
      const g = groups(hand);
      const whole = p.every((x) => rankIdx(x) === rankIdx(p[0])) ? g[rankIdx(p[0])].length === p.length : true;
      return { p, c: c - (whole ? 30 : 0) - p.length * 6 };
    }).sort((a, b) => a.c - b.c);
    return { type: 'play', cards: leads[0].p };
  }

  // follow: don't waste power cards early unless someone is about to go out
  const best = scored[0];
  const r = rankIdx(best.p[0]);
  const power = !s.revolution && r === TWO || best.p.length === 4;
  const g = groups(hand);
  const breaks = best.p.every((x) => rankIdx(x) === r) && g[r].length > best.p.length;
  const small = hand.length <= 4;
  if (power && !danger && !small && hand.length > 6) return { type: 'pass' };
  if (breaks && !danger && !small && best.c > 140) return { type: 'pass' };
  return { type: 'play', cards: best.p };
}

function giveBack(s, pid, level) {
  const need = s.exchange.pending[pid];
  if (!need) return { type: 'giveBack', cards: [] };
  const hand = sortCards(s.hands[pid]);
  if (level === 'easy') return { type: 'giveBack', cards: hand.slice(0, need.n) };
  // give away low singles first, keep pairs and power together
  const g = groups(hand);
  const singles = hand.filter((c) => g[rankIdx(c)].length === 1);
  const pick = [...singles, ...hand.filter((c) => !singles.includes(c))].slice(0, need.n);
  return { type: 'giveBack', cards: pick };
}

// Used when a bot's move is rejected and when a human's turn timer runs out.
export function fallbackAction(s, pid) {
  if (s.phase === 'exchange') {
    const need = s.exchange.pending[pid];
    return { type: 'giveBack', cards: sortCards(s.hands[pid]).slice(0, need?.n ?? 0) };
  }
  const top = s.pile[s.pile.length - 1] ?? null;
  if (top) return { type: 'pass' };
  const hand = sortCards(s.hands[pid]);
  return { type: 'play', cards: [s.mustPlay3C && hand.includes('3C') ? '3C' : hand[0]] };
}
