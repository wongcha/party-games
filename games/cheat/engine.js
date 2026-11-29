// Cheat (ไพ่โกหก, also called Bluff / I Doubt It) rules engine. Pure logic, no DOM:
// runs in the host's browser and in Node tests.
//
// One-pager
// - Hook: get rid of your cards by playing them face down and saying what they are. Lie when you
//   must, and shout "Cheat!" when you think a friend is lying.
// - Core loop (5–15 s): play 1–4 cards face down and claim a rank → everyone else gets a few
//   seconds to call "Cheat!" or let it go.
// - The reveal is the show: drumroll, the cards flip one by one, LIAR or TRUTH stamp, and the loser
//   picks up the whole pile.
// - Round loop (3–6 min): first to empty their hand wins (the last play can still be called).
// - Session loop: N rounds (default 3), points by cards left, podium + awards, one-tap rematch.
// - 3–8 players (4–6 is best). Bots fill seats.
// - Laughs and tension: a straight-faced lie on the last card, calling a friend who told the truth,
//   picking up a pile of 20.
//
// Common rules (defaults), with the usual variants as lobby options (see OPTIONS):
// - All cards are dealt. The claimed rank goes up each turn: A, 2, 3 … K, then A again.
// - You must play (1–4 cards) even if you have none of the rank: that is when you lie.
// - After each play any other player may call "Cheat!" before the call timer runs out. The first
//   call counts. The cards are turned over: if any card is not the claimed rank (jokers are wild),
//   the player who played picks up the whole pile; otherwise the caller does.
// - Play goes on to the left of whoever played. The first player with no cards wins, but only once
//   their last play has survived the call.
// Variants: "up, same or down" ranks; "same rank" (leader picks the rank, others follow or pass;
// if everyone passes the pile is set aside), jokers as wild cards, four-of-a-kind discarded.
//
// Log entries and errors are language-neutral keys; the UI translates them.

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const SUITS = ['C', 'D', 'H', 'S'];
export const JOKERS = ['JK1', 'JK2'];

export const DEFAULT_OPTIONS = {
  rounds: 3,          // rounds per session (0 = no limit)
  mode: 'up',         // 'up': A,2,3…K in order · 'updown': one up, same or one down · 'same': leader picks, others follow or pass
  callWindow: 6,      // seconds to call "Cheat!" after each play
  turnTimer: 30,      // seconds per turn (0 = off); on timeout you play one card (or pass)
  jokers: false,      // add 2 jokers that count as any rank
  quads: false,       // a player holding all four of a rank discards them face up
};

// Lobby options panel. Labels are i18n keys (games/cheat/text.js).
export const OPTIONS = [
  { key: 'rounds', label: 'o_rounds', choices: [3, 5, 1, 0] },
  { key: 'mode', label: 'o_chMode', choices: ['up', 'updown', 'same'] },
  { key: 'callWindow', label: 'o_chCallWindow', choices: [6, 10, 4, 15] },
  { key: 'turnTimer', label: 'o_turnTimer', choices: [30, 20, 60, 0] },
  { key: 'jokers', label: 'o_chJokers', choices: [false, true] },
  { key: 'quads', label: 'o_chQuads', choices: [false, true] },
];

export const REVEAL_MS = 4200; // how long everyone watches the reveal before play goes on
export const MAX_PLAY = 4;

export const isJoker = (c) => c.startsWith('JK');
export const rankOf = (c) => (isJoker(c) ? 'JK' : c.slice(0, -1));
export const rankIdx = (c) => RANKS.indexOf(rankOf(c)); // -1 for jokers
export const cardKey = (c) => (isJoker(c) ? 100 + +c.slice(2) : rankIdx(c) * 4 + SUITS.indexOf(c.slice(-1)));
export const sortCards = (cards) => cards.slice().sort((a, b) => cardKey(a) - cardKey(b));
export const deckSize = (opts) => 52 + (opts.jokers ? 2 : 0);

export function newDeck(opts = DEFAULT_OPTIONS) {
  const d = [];
  for (const r of RANKS) for (const s of SUITS) d.push(r + s);
  if (opts.jokers) d.push(...JOKERS);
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
  constructor(key, args = {}) { super(key); this.key = 'ch_' + key; // i18n keys live in games/cheat/text.js
    this.args = args; this.userError = true; }
}
const err = (key, args) => { throw new GameError(key, args); };

// Is this card truthful for a claim of rank r (index)?
export const fits = (c, r) => isJoker(c) || rankIdx(c) === r;

// Ranks the current player may claim.
export function allowedRanks(s) {
  const m = s.opts.mode;
  if (m === 'same') return s.rank == null ? RANKS.map((_, i) => i) : [s.rank];
  if (m === 'updown') return s.last == null ? [0] : [...new Set([(s.last + 12) % 13, s.last, (s.last + 1) % 13])];
  return [s.need];
}
// In "same rank" mode a follower may pass instead of playing.
export const canPass = (s) => s.opts.mode === 'same' && s.rank != null;

const seatOf = (s, pid) => s.players.findIndex((p) => p.id === pid);
const pileCount = (s) => s.pile.reduce((t, x) => t + x.cards.length, 0);

function setDeadline(s, secs) {
  s.deadline = secs > 0 ? Date.now() + secs * 1000 : null;
  s.deadlineLen = secs > 0 ? secs * 1000 : null;
}

function emptyStats(players) {
  return Object.fromEntries(players.map((p) => [p.id, {
    plays: 0, lies: 0, liesBelieved: 0, caught: 0, calls: 0, goodCalls: 0, badCalls: 0, bigPickup: 0, wins: 0, lastCardLie: 0,
  }]));
}

// Discard any complete four of a kind (jokers never count) when the option is on.
function discardQuads(s, pid) {
  if (!s.opts.quads) return;
  const by = {};
  for (const c of s.hands[pid]) if (!isJoker(c)) (by[rankIdx(c)] ??= []).push(c);
  for (const [r, cs] of Object.entries(by)) {
    if (cs.length < 4) continue;
    s.hands[pid] = s.hands[pid].filter((c) => !cs.includes(c));
    s.dead += 4;
    s.log.push({ k: 'quad', p: pid, r: +r });
  }
}

// setup(players, options, rng, prev): prev = previous round's state for the next round of a session
export function setup(players, options = {}, rng = Math.random, prev = null) {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  if (players.length < 3 || players.length > 8) err('needPlayers');
  const n = players.length;
  const round = prev ? prev.round + 1 : 1;
  const deck = shuffle(newDeck(opts), rng);
  const hands = Object.fromEntries(players.map((p) => [p.id, []]));
  const first = (round - 1) % n; // the lead moves one seat each round
  let i = first;
  while (deck.length) { hands[players[i % n].id].push(deck.pop()); i++; }
  for (const id in hands) hands[id] = sortCards(hands[id]);
  const s = {
    game: 'cheat',
    opts,
    round,
    players: players.map((p) => ({ id: p.id, name: p.name })),
    hands,
    pile: [],          // plays in the pile, face down: {p, cards, rank}
    dead: 0,           // cards set aside (passed-out piles, discarded fours)
    turn: first,
    phase: 'play',     // play → challenge → (reveal) → play … → ended
    need: 0,           // 'up' mode: the rank that must be claimed next
    last: null,        // 'updown' mode: last claimed rank
    rank: null,        // 'same' mode: the rank of the current pile (null = lead anything)
    passes: 0,         // 'same' mode: passes in a row
    claim: null,       // the last play: {p, n, rank}
    responded: {},     // challenge phase: pid -> true when they let it go
    reveal: null,      // the last challenge, public: {by, caller, cards, rank, n, lie, loser, pickup, no}
    reveals: 0,
    deadline: null,
    deadlineLen: null,
    log: [],
    result: null,
    totals: Object.fromEntries(players.map((p) => [p.id, prev?.totals?.[p.id] ?? 0])),
    stats: prev?.stats ?? emptyStats(players),
    sessionOver: false,
  };
  s.log.push({ k: 'roundStart', round });
  for (const p of players) discardQuads(s, p.id);
  s.log.push({ k: 'leads', p: s.players[first].id });
  setDeadline(s, opts.turnTimer);
  return s;
}

function startTurn(s, seat) {
  s.turn = seat;
  s.phase = 'play';
  s.responded = {};
  setDeadline(s, s.opts.turnTimer);
}

function finishRound(s, winner) {
  const n = s.players.length;
  const left = (id) => s.hands[id].length;
  const ids = s.players.map((p) => p.id).sort((a, b) => left(a) - left(b));
  const rows = ids.map((id) => {
    const place = ids.filter((x) => left(x) < left(id)).length; // ties share a place
    const points = n - 1 - place + (id === winner ? 2 : 0);
    s.totals[id] = (s.totals[id] ?? 0) + points;
    return { id, name: s.players.find((p) => p.id === id).name, place, left: left(id), points, grandTotal: s.totals[id] };
  });
  s.stats[winner].wins++;
  s.phase = 'ended';
  s.deadline = null;
  s.deadlineLen = null;
  s.sessionOver = s.opts.rounds > 0 && s.round >= s.opts.rounds;
  s.result = { winner, rows, sessionOver: s.sessionOver, awards: s.sessionOver ? awards(s) : null };
  s.log.push({ k: 'roundOver', p: winner });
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
  add('aw_liar', best((x) => x.liesBelieved, 2));
  add('aw_detective', best((x) => x.goodCalls, 1));
  add('aw_caught', best((x) => x.caught, 2));
  add('aw_paranoid', best((x) => x.badCalls, 2));
  add('aw_pickup', best((x) => x.bigPickup, 6));
  add('aw_honest', best((x) => (x.plays >= 5 ? Math.round(100 * (1 - x.lies / x.plays)) : 0), 70));
  return out;
}

// Nobody called: the play stands.
function accept(s) {
  const c = s.claim;
  const top = s.pile[s.pile.length - 1];
  if (top.cards.some((x) => !fits(x, c.rank))) s.stats[c.p].liesBelieved++;
  s.log.push({ k: 'believed', p: c.p });
  if (s.hands[c.p].length === 0) { finishRound(s, c.p); return; }
  startTurn(s, (seatOf(s, c.p) + 1) % s.players.length);
}

// Someone called "Cheat!": turn the last play over.
function resolve(s, caller) {
  const c = s.claim;
  const top = s.pile[s.pile.length - 1];
  const lie = top.cards.some((x) => !fits(x, c.rank));
  const loser = lie ? c.p : caller;
  const pickup = s.pile.flatMap((x) => x.cards);
  s.hands[loser] = sortCards([...s.hands[loser], ...pickup]);
  s.pile = [];
  const st = s.stats;
  st[caller].calls++;
  if (lie) { st[caller].goodCalls++; st[c.p].caught++; } else st[caller].badCalls++;
  st[loser].bigPickup = Math.max(st[loser].bigPickup, pickup.length);
  const winsAfter = !lie && s.hands[c.p].length === 0;
  s.reveals++;
  s.reveal = { no: s.reveals, by: c.p, caller, cards: top.cards.slice(), rank: c.rank, n: c.n, lie, loser, pickup: pickup.length, winsAfter };
  s.log.push({ k: lie ? 'caughtLie' : 'wrongCall', p: caller, by: c.p, loser, n: pickup.length });
  discardQuads(s, loser);
  if (s.opts.mode === 'same') { s.rank = null; s.passes = 0; }
  s.phase = 'reveal';
  s.turn = (seatOf(s, c.p) + 1) % s.players.length; // who plays next once the reveal is over
  s.responded = {};
  s.deadline = Date.now() + REVEAL_MS;
  s.deadlineLen = REVEAL_MS;
}

// Actions: {type:'play', cards:[...], rank} | {type:'pass'} | {type:'call'} | {type:'believe'} | {type:'next'}
export function act(s, pid, a) {
  if (!a || typeof a !== 'object') err('unknown');
  if (s.phase === 'ended') err('roundOver');
  if (seatOf(s, pid) < 0) err('notPlaying');

  if (a.type === 'call' || a.type === 'believe') {
    if (s.phase !== 'challenge') err('noClaim');
    if (pid === s.claim.p) err('ownPlay');
    if (s.responded[pid]) err('already');
    if (a.type === 'call') { resolve(s, pid); return s; }
    s.responded[pid] = true;
    if (pendingPlayers(s).length === 0) accept(s);
    return s;
  }
  if (a.type === 'next') {
    if (s.phase !== 'reveal') err('noReveal');
    const r = s.reveal;
    s.reveal = { ...r, done: true };
    if (r.winsAfter) { finishRound(s, r.by); return s; }
    // with "discard fours" a pickup can empty a hand: that player is out of cards and wins
    const empty = s.players.find((p) => s.hands[p.id].length === 0);
    if (empty) { finishRound(s, empty.id); return s; }
    startTurn(s, s.turn);
    return s;
  }
  if (s.phase === 'challenge') err('waitCall');
  if (s.phase === 'reveal') err('waitReveal');
  if (s.players[s.turn].id !== pid) err('notYourTurn');

  if (a.type === 'pass') {
    if (!canPass(s)) err(s.opts.mode === 'same' ? 'mustLead' : 'mustPlay');
    s.passes++;
    s.log.push({ k: 'passed', p: pid });
    const next = (s.turn + 1) % s.players.length;
    if (s.passes >= s.players.length - 1) {
      // everyone passed: the pile is set aside face down, the last player to play leads anew
      const n = pileCount(s);
      s.dead += n;
      s.pile = [];
      s.rank = null;
      s.passes = 0;
      const lead = s.claim ? seatOf(s, s.claim.p) : next;
      s.log.push({ k: 'pileAside', n, p: s.players[lead].id });
      startTurn(s, lead);
    } else startTurn(s, next);
    return s;
  }
  if (a.type !== 'play') err('unknown');
  const cards = Array.isArray(a.cards) ? a.cards : [];
  if (!cards.length) err('pickCards');
  if (cards.length > MAX_PLAY) err('tooMany', { n: MAX_PLAY });
  if (new Set(cards).size !== cards.length) err('unknown');
  for (const c of cards) if (typeof c !== 'string' || !s.hands[pid].includes(c)) err('dontHave');
  const allowed = allowedRanks(s);
  const rank = a.rank == null && allowed.length === 1 ? allowed[0] : a.rank;
  if (!Number.isInteger(rank) || !allowed.includes(rank)) err('badRank');

  s.hands[pid] = s.hands[pid].filter((c) => !cards.includes(c));
  s.pile.push({ p: pid, cards: sortCards(cards), rank });
  s.claim = { p: pid, n: cards.length, rank };
  const st = s.stats[pid];
  st.plays++;
  const lie = cards.some((c) => !fits(c, rank));
  if (lie) { st.lies++; if (s.hands[pid].length === 0) st.lastCardLie++; }
  s.need = (rank + 1) % 13;
  s.last = rank;
  if (s.opts.mode === 'same') { s.rank = rank; s.passes = 0; }
  s.log.push({ k: 'played', p: pid, n: cards.length, r: rank, last: s.hands[pid].length === 0 });
  s.phase = 'challenge';
  s.responded = {};
  setDeadline(s, s.opts.callWindow);
  return s;
}

export function nextRound(s, players, rng = Math.random) {
  if (s.sessionOver) return setup(players ?? s.players, s.opts, rng, null); // rematch
  return setup(players ?? s.players, s.opts, rng, s);
}

// Who the host is waiting on (bots and timers use this).
export function pendingPlayers(s) {
  if (s.phase === 'ended') return [];
  if (s.phase === 'challenge') return s.players.map((p) => p.id).filter((id) => id !== s.claim.p && !s.responded[id]);
  return [s.players[s.turn].id];
}

export const currentPlayer = (s) => (s.phase === 'play' ? s.players[s.turn].id : null);

export function view(s, pid) {
  const playing = !!s.hands[pid];
  return {
    game: 'cheat',
    round: s.round,
    you: pid,
    players: s.players.map((p, i) => ({
      id: p.id,
      name: p.name,
      cards: s.hands[p.id].length,
      total: s.totals[p.id] ?? 0,
      turn: s.phase === 'play' && i === s.turn,
      responded: !!s.responded[p.id],
    })),
    hand: playing ? s.hands[pid].slice() : null,
    // the pile is face down: only how many cards and the claims are public
    pile: s.pile.map((x) => ({ p: x.p, n: x.cards.length, rank: x.rank })),
    pileCount: pileCount(s),
    dead: s.dead,
    turn: s.players[s.turn].id,
    phase: s.phase,
    allowed: s.phase === 'play' ? allowedRanks(s) : [],
    canPass: s.phase === 'play' && canPass(s),
    need: s.need,
    sameRank: s.rank,
    claim: s.claim ? { ...s.claim } : null,
    waitingOn: s.phase === 'challenge' ? pendingPlayers(s) : [],
    reveal: s.reveal ? { ...s.reveal, cards: s.reveal.cards.slice() } : null,
    deadline: s.deadline,
    deadlineLen: s.deadlineLen,
    log: s.log.slice(-20),
    result: s.phase === 'ended' ? s.result : null,
    opts: s.opts,
  };
}

export const meta = { id: 'cheat', name: 'Cheat (ไพ่โกหก)', minPlayers: 3, maxPlayers: 8, art: '🤥' };
