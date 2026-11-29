// Pok Deng (ป๊อกเด้ง) rules engine. Pure logic, no DOM: runs in the host's browser and in Node tests.
// Points and chips only: nothing here is real money.
//
// One-pager
// - Hook: two cards, one squeeze, everyone vs the dealer. Will you hit ป๊อก 9 and take the dealer's chips?
// - Core loop (5–15 s): bet chips → squeeze your two cards → draw a third card or stand.
// - Round loop (~1 min): bet → deal → pok reveals → players draw → dealer draws → staggered reveal, chips move.
// - Session loop: N rounds (default 10) with the dealer seat rotating, most chips wins, awards, rematch.
// - 2–9 players (dealer + up to 8). Bots fill seats.
// - Laughs and tension: squeezing a card open, ป๊อกเด้ง (pok with a pair or same suit, paid ×2),
//   a dealer pok that sweeps the table, a 3-card ตอง (×5).
//
// Standard Thai rules (common defaults, from Thai rule guides):
// - Card points: A = 1, 2–9 face value, 10 J Q K = 0. A hand is worth the last digit of its sum.
// - Everyone (dealer too) gets 2 cards. 8 or 9 with two cards is ป๊อก (pok): it is shown at once
//   and cannot draw. ป๊อก 9 beats ป๊อก 8, pok beats every other hand.
// - If the dealer has pok, every hand is shown at once and settled; nobody draws.
// - Otherwise each player may draw one third card or stand; the dealer decides last.
// - Hand order: ป๊อก 9 > ป๊อก 8 > ตอง (three of a kind) > สเตรทฟลัช (straight flush) > เรียง (straight)
//   > เซียน / สามเหลือง (three J/Q/K) > points 9…0. Equal = push (bet back).
// - เด้ง (deng) multiplies what the WINNER is paid:
//   two cards same suit or a pair ×2; three cards same suit ×3; ตอง ×5; สเตรทฟลัช ×5; เรียง ×3; สามเหลือง ×3.
// - Straights: A-2-3 up to Q-K-A (A is high or low, K-A-2 is not a straight).
// Options cover what groups commonly change (see OPTIONS).
//
// Log entries and errors are language-neutral keys; the UI translates them.

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const SUITS = ['C', 'D', 'H', 'S'];
export const BETS = [10, 20, 50, 100];

export const DEFAULT_OPTIONS = {
  pdRounds: 10,       // rounds per session (0 = no limit)
  pdDealer: 'rotate', // rotate: next player deals each round; rotate3: every 3 rounds; host: first seat always deals
  pdChips: 1000,      // starting chips
  pdBet: 'choose',    // 'choose' each round, or a fixed bet for everyone (skips the betting step)
  pdSpecials: true,   // ตอง / เรียง / สเตรทฟลัช / สามเหลือง count as special hands
  pdTimer: 20,        // seconds to bet / decide (0 = off); on timeout: last bet, draw on 0–3, stand on 4+
};

// Lobby options panel. Labels are i18n keys (games/pokdeng/text.js).
export const OPTIONS = [
  { key: 'pdRounds', label: 'o_pdRounds', choices: [10, 6, 15, 0] },
  { key: 'pdDealer', label: 'o_pdDealer', choices: ['rotate', 'rotate3', 'host'] },
  { key: 'pdChips', label: 'o_pdChips', choices: [1000, 500, 2000] },
  { key: 'pdBet', label: 'o_pdBet', choices: ['choose', 10, 50] },
  { key: 'pdSpecials', label: 'o_pdSpecials', choices: [true, false] },
  { key: 'pdTimer', label: 'o_pdTimer', choices: [20, 10, 30, 0] },
];

export const rankOf = (c) => c.slice(0, -1);
export const suitOf = (c) => c.slice(-1);
const lowIdx = (c) => RANKS.indexOf(rankOf(c)) + 1; // A=1 … K=13
const highIdx = (c) => (rankOf(c) === 'A' ? 14 : lowIdx(c)); // A high: 2 … K=13, A=14
export const cardPoints = (c) => Math.min(10, lowIdx(c)) % 10;

export function newDeck() {
  const d = [];
  for (const r of RANKS) for (const s of SUITS) d.push(r + s);
  return d;
}

export function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export class GameError extends Error {
  constructor(key, args = {}) { super(key); this.key = 'pd_' + key; this.args = args; this.userError = true; }
}
const err = (key, args) => { throw new GameError(key, args); };

// Strength tiers, high → low.
const TIER = { pok9: 7, pok8: 6, tong: 5, straightFlush: 4, straight: 3, sam: 2, points: 1 };

// Evaluate a 2- or 3-card hand: {kind, points, deng, tier, sub}
export function evaluate(cards, opts = DEFAULT_OPTIONS) {
  const points = cards.reduce((t, c) => t + cardPoints(c), 0) % 10;
  const sameSuit = cards.every((c) => suitOf(c) === suitOf(cards[0]));
  const sameRank = cards.every((c) => rankOf(c) === rankOf(cards[0]));
  const out = (kind, deng, sub) => ({ kind, points, deng, tier: TIER[kind], sub });
  if (cards.length === 2) {
    const deng = sameSuit || sameRank ? 2 : 1;
    if (points >= 8) return out(points === 9 ? 'pok9' : 'pok8', deng, 0);
    return out('points', deng, points);
  }
  if (opts.pdSpecials !== false) {
    if (sameRank) return out('tong', 5, highIdx(cards[0]));
    const straightTop = (vals) => {
      const v = vals.slice().sort((a, b) => a - b);
      return v[1] === v[0] + 1 && v[2] === v[1] + 1 ? v[2] : 0;
    };
    const top = straightTop(cards.map(lowIdx)) || straightTop(cards.map(highIdx));
    if (top) return sameSuit ? out('straightFlush', 5, top) : out('straight', 3, top);
    if (cards.every((c) => ['J', 'Q', 'K'].includes(rankOf(c)))) return out('sam', 3, 0);
  }
  return out('points', sameSuit ? 3 : 1, points);
}

// 1 if a beats b, -1 if b beats a, 0 for a push
export function compare(a, b) {
  if (a.tier !== b.tier) return a.tier > b.tier ? 1 : -1;
  if (a.sub !== b.sub) return a.sub > b.sub ? 1 : -1;
  return 0;
}

export const isPok = (e) => e.kind === 'pok8' || e.kind === 'pok9';

// Which seat deals this round.
export function dealerSeat(round, n, opts) {
  if (opts.pdDealer === 'host') return 0;
  const every = opts.pdDealer === 'rotate3' ? 3 : 1;
  return Math.floor((round - 1) / every) % n;
}

function emptyStats(players) {
  return Object.fromEntries(players.map((p) => [p.id, { poks: 0, pokDeng: 0, bigWin: 0, bigLoss: 0, dealerNet: 0, specials: 0, wins: 0 }]));
}

function setDeadline(s, secs) {
  s.deadline = secs > 0 ? Date.now() + secs * 1000 : null;
}

const seatOf = (s, pid) => s.players.findIndex((p) => p.id === pid);
const others = (s) => s.players.filter((p) => p.id !== s.dealer).map((p) => p.id);

// setup(players, options, rng, prev): prev = previous round's state for the next round of a session
export function setup(players, options = {}, rng = Math.random, prev = null) {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  if (players.length < 2 || players.length > 9) err('needPlayers');
  const n = players.length;
  const round = prev ? prev.round + 1 : 1;
  const dIdx = dealerSeat(round, n, opts);
  const s = {
    game: 'pokdeng',
    opts,
    round,
    players: players.map((p) => ({ id: p.id, name: p.name })),
    dealer: players[dIdx].id,
    deck: shuffle(newDeck(), rng),
    hands: Object.fromEntries(players.map((p) => [p.id, []])),
    bets: {},
    lastBets: prev?.lastBets ?? {},
    choice: {},        // pid -> 'draw' | 'stand' | 'pok' (non-dealers)
    shown: {},         // pid -> true: cards are public (pok, or the round is over)
    settled: {},       // pid -> chips won (+) or lost (-) against the dealer
    phase: 'bet',
    chips: Object.fromEntries(players.map((p) => [p.id, prev?.chips?.[p.id] ?? opts.pdChips])),
    startChips: null,
    stats: prev?.stats ?? emptyStats(players),
    deadline: null,
    log: [],
    result: null,
    sessionOver: false,
  };
  s.startChips = { ...s.chips };
  s.log.push({ k: 'roundStart', round, p: s.dealer });
  if (opts.pdBet !== 'choose') {
    for (const id of others(s)) s.bets[id] = opts.pdBet;
    deal(s);
  } else {
    setDeadline(s, opts.pdTimer ? Math.max(10, opts.pdTimer) : 0);
  }
  return s;
}

function deal(s) {
  const n = s.players.length;
  const d = seatOf(s, s.dealer);
  for (let k = 0; k < 2; k++) {
    for (let i = 1; i <= n; i++) s.hands[s.players[(d + i) % n].id].push(s.deck.pop());
  }
  s.log.push({ k: 'dealt' });
  const de = evaluate(s.hands[s.dealer], s.opts);
  if (isPok(de)) {
    s.stats[s.dealer].poks++;
    if (de.deng > 1) s.stats[s.dealer].pokDeng++;
    s.log.push({ k: 'dealerPok', p: s.dealer, pts: de.points, deng: de.deng });
    finish(s);
    return;
  }
  for (const id of others(s)) {
    const e = evaluate(s.hands[id], s.opts);
    if (isPok(e)) {
      s.choice[id] = 'pok';
      s.shown[id] = true;
      s.stats[id].poks++;
      if (e.deng > 1) s.stats[id].pokDeng++;
      settle(s, id);
      s.log.push({ k: 'pok', p: id, pts: e.points, deng: e.deng, won: s.settled[id] });
    }
  }
  s.phase = 'draw';
  setDeadline(s, s.opts.pdTimer);
  if (!pendingPlayers(s).length) toDealer(s);
}

function toDealer(s) {
  s.phase = 'dealer';
  setDeadline(s, s.opts.pdTimer);
}

// Settle one player against the dealer's current hand.
function settle(s, id) {
  const pe = evaluate(s.hands[id], s.opts);
  const de = evaluate(s.hands[s.dealer], s.opts);
  const bet = s.bets[id] ?? 0;
  const c = compare(pe, de);
  const amt = c > 0 ? bet * pe.deng : c < 0 ? -bet * de.deng : 0;
  s.settled[id] = amt;
  s.chips[id] += amt;
  s.chips[s.dealer] -= amt;
  const st = s.stats[id];
  st.bigWin = Math.max(st.bigWin, amt);
  st.bigLoss = Math.max(st.bigLoss, -amt);
  if (amt > 0) st.wins++;
  s.stats[s.dealer].dealerNet -= amt;
}

function finish(s) {
  for (const id of others(s)) if (s.settled[id] === undefined) settle(s, id);
  for (const p of s.players) {
    s.shown[p.id] = true;
    const e = evaluate(s.hands[p.id], s.opts);
    if (['tong', 'straightFlush', 'straight', 'sam'].includes(e.kind)) s.stats[p.id].specials++;
  }
  const dealerGain = s.chips[s.dealer] - s.startChips[s.dealer];
  s.stats[s.dealer].bigWin = Math.max(s.stats[s.dealer].bigWin, dealerGain);
  s.stats[s.dealer].bigLoss = Math.max(s.stats[s.dealer].bigLoss, -dealerGain);
  s.phase = 'ended';
  s.deadline = null;
  s.sessionOver = s.opts.pdRounds > 0 && s.round >= s.opts.pdRounds;
  const rows = s.players.map((p) => {
    const e = evaluate(s.hands[p.id], s.opts);
    return {
      id: p.id, name: p.name, dealer: p.id === s.dealer, cards: s.hands[p.id].slice(),
      kind: e.kind, points: e.points, deng: e.deng, bet: s.bets[p.id] ?? 0,
      gain: s.chips[p.id] - s.startChips[p.id], chips: s.chips[p.id],
    };
  });
  s.result = { rows, sessionOver: s.sessionOver, awards: s.sessionOver ? awards(s) : null };
  s.log.push({ k: 'roundOver', p: s.dealer, gain: s.chips[s.dealer] - s.startChips[s.dealer] });
}

// Fun end-of-session awards, from stats.
export function awards(s) {
  const ids = s.players.map((p) => p.id);
  const best = (f, min = 1) => {
    let top = null; let v = min - 1;
    for (const id of ids) { const x = f(s.stats[id]); if (x > v) { v = x; top = id; } }
    return top && v >= min ? { p: top, v } : null;
  };
  const out = [];
  const add = (k, r) => { if (r) out.push({ k, ...r }); };
  add('aw_pok', best((x) => x.poks));
  add('aw_pokDeng', best((x) => x.pokDeng));
  add('aw_bigWin', best((x) => x.bigWin, 50));
  add('aw_dealer', best((x) => x.dealerNet, 1));
  add('aw_special', best((x) => x.specials));
  add('aw_unlucky', best((x) => x.bigLoss, 50));
  return out;
}

// Actions: {type:'bet', amount} | {type:'draw'} | {type:'stand'}
export function act(s, pid, a) {
  if (!a || typeof a !== 'object') err('unknown');
  if (s.phase === 'ended') err('roundOver');
  if (seatOf(s, pid) < 0) err('notPlaying');
  if (a.type === 'bet') {
    if (s.phase !== 'bet') err('noBetNow');
    if (pid === s.dealer) err('dealerNoBet');
    if (s.bets[pid] !== undefined) err('alreadyBet');
    if (!BETS.includes(a.amount)) err('badBet');
    s.bets[pid] = a.amount;
    s.lastBets[pid] = a.amount;
    s.log.push({ k: 'bet', p: pid, n: a.amount });
    if (!pendingPlayers(s).length) deal(s);
    return s;
  }
  if (a.type !== 'draw' && a.type !== 'stand') err('unknown');
  if (s.phase === 'bet') err('waitBets');
  if (s.phase === 'draw') {
    if (pid === s.dealer) err('dealerLast');
    if (s.choice[pid]) err('alreadyDecided');
  } else if (s.phase === 'dealer') {
    if (pid !== s.dealer) err('waitDealer');
  }
  if (a.type === 'draw') s.hands[pid].push(s.deck.pop());
  s.log.push({ k: a.type === 'draw' ? 'drew' : 'stood', p: pid });
  if (s.phase === 'dealer') { finish(s); return s; }
  s.choice[pid] = a.type;
  if (!pendingPlayers(s).length) toDealer(s);
  return s;
}

export function nextRound(s, players, rng = Math.random) {
  if (s.sessionOver) return setup(players ?? s.players, s.opts, rng, null); // rematch
  return setup(players ?? s.players, s.opts, rng, s);
}

// Who the host is waiting on (bots and the timer use this).
export function pendingPlayers(s) {
  if (s.phase === 'bet') return others(s).filter((id) => s.bets[id] === undefined);
  if (s.phase === 'draw') return others(s).filter((id) => !s.choice[id]);
  if (s.phase === 'dealer') return [s.dealer];
  return [];
}

export const currentPlayer = (s) => pendingPlayers(s)[0] ?? null;

const pubEval = (s, id) => {
  const e = evaluate(s.hands[id], s.opts);
  return { kind: e.kind, points: e.points, deng: e.deng };
};

export function view(s, pid) {
  const pending = new Set(pendingPlayers(s));
  const seated = seatOf(s, pid) >= 0;
  return {
    game: 'pokdeng',
    round: s.round,
    you: pid,
    dealer: s.dealer,
    phase: s.phase,
    players: s.players.map((p) => ({
      id: p.id,
      name: p.name,
      chips: s.chips[p.id],
      bet: s.bets[p.id] ?? null,
      dealer: p.id === s.dealer,
      cards: s.hands[p.id].length,
      choice: s.choice[p.id] ?? null,
      waiting: pending.has(p.id),
      shown: s.shown[p.id] ? s.hands[p.id].slice() : null,
      eval: s.shown[p.id] ? pubEval(s, p.id) : null,
      settled: s.settled[p.id] ?? null,
    })),
    hand: seated ? s.hands[pid].slice() : null,
    handEval: seated && s.hands[pid].length ? pubEval(s, pid) : null,
    myBet: s.bets[pid] ?? null,
    lastBet: s.lastBets[pid] ?? null,
    deadline: s.deadline,
    log: s.log.slice(-20),
    result: s.phase === 'ended' ? s.result : null,
    opts: s.opts,
  };
}

export const meta = { id: 'pokdeng', name: 'Pok Deng (ป๊อกเด้ง)', minPlayers: 2, maxPlayers: 9, art: '🎴' };
