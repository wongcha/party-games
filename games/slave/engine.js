// Slave (ไพ่สลาฟ) rules engine. Pure logic, no DOM: runs in the host's browser and in Node tests.
//
// One-pager
// - Hook: race to empty your hand. Finish first and you are King (คิง) next round; finish last
//   and you are the Slave (สลาฟ) who must hand the King your two best cards.
// - Core loop (5–15 s): beat the cards on the table with the same number of higher cards, or pass.
// - Round loop (2–5 min): exchange cards → play tricks until one player still holds cards →
//   reveal the new King, Queen … Slave.
// - Session loop: N rounds (default 5), points per place, podium + awards, one-tap rematch.
// - 3–8 players (4–6 is best). Bots fill seats.
// - Laughs and tension: slamming a 2, a four-of-a-kind revolution, the King falling, the Slave
//   handing over their only 2.
//
// Thai house rules (common defaults, from Thai rule guides):
// - 3 is lowest, 2 is highest: 3 4 5 6 7 8 9 10 J Q K A 2.
// - Suit breaks ties on the same rank: ♣ < ♦ < ♥ < ♠ (ดอกจิก < ข้าวหลามตัด < โพแดง < โพดำ).
// - Play singles, pairs, triples (ตอง) or fours (โฟร์) on the same number of cards.
// - First round: whoever holds 3♣ leads, and the lead must include it.
// - Later rounds: the Slave leads after the exchange.
// - Once you pass you are out of that trick until it is won (ผ่านแล้วผ่านเลย).
// - Exchange: Slave gives the 2 best cards to the King, the King gives back any 2.
//   Vice-slave (รองสลาฟ) gives the best card to the Queen, who gives back any 1.
//   With 3 players there is no Queen, and King and Slave swap 1 card.
// Options cover the variants groups commonly differ on (see OPTIONS).
//
// Log entries and errors are language-neutral keys; the UI translates them.

export const RANKS = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'];
export const SUITS = ['C', 'D', 'H', 'S']; // low → high

export const DEFAULT_OPTIONS = {
  rounds: 5,              // rounds per session (0 = no limit)
  suitsMatter: true,      // same rank, higher suit beats (5♠ beats 5♥)
  passOut: true,          // ผ่านแล้วผ่านเลย: a player who passed sits out the rest of the trick
  threeClubs: true,       // first round: 3♣ holder leads and must play it
  exchange: 2,            // cards the Slave gives the King (0 = no exchange)
  straights: false,       // ลงเรียง: 3+ cards in a row (no 2s) beat a lower run of the same length
  bombs: true,            // ตองตัดเดี่ยว / โฟร์ตัดคู่: a triple beats any single, a four beats any pair
  fourCuts2: false,       // โฟร์ตัด 2: a four of a kind can beat a single 2
  revolution: false,      // สลับขั้ว: a four of a kind turns the ranking upside down
  noFinishOn2: false,     // ห้ามจบด้วย 2: going out with a 2 makes you the Slave
  sameRankSkip: false,    // เลขซ้ำข้ามคน: matching the rank on the table skips the next player
  kingFalls: false,       // คิงตกชั้น: if someone goes out before the King, the King becomes Slave
  turnTimer: 30,          // seconds per turn (0 = off); on timeout you pass, or lead your lowest card
};

// Lobby options panel. Labels are i18n keys (games/slave/text.js).
export const OPTIONS = [
  { key: 'rounds', label: 'o_rounds', choices: [3, 5, 8, 0] },
  { key: 'turnTimer', label: 'o_turnTimer', choices: [0, 20, 30, 60] },
  { key: 'exchange', label: 'o_exchange', choices: [2, 3, 1, 0] },
  { key: 'suitsMatter', label: 'o_suitsMatter', choices: [true, false] },
  { key: 'passOut', label: 'o_passOut', choices: [true, false] },
  { key: 'threeClubs', label: 'o_threeClubs', choices: [true, false] },
  { key: 'straights', label: 'o_straights', choices: [false, true] },
  { key: 'bombs', label: 'o_bombs', choices: [true, false] },
  { key: 'fourCuts2', label: 'o_fourCuts2', choices: [false, true] },
  { key: 'revolution', label: 'o_revolution', choices: [false, true] },
  { key: 'noFinishOn2', label: 'o_noFinishOn2', choices: [false, true] },
  { key: 'sameRankSkip', label: 'o_sameRankSkip', choices: [false, true] },
  { key: 'kingFalls', label: 'o_kingFalls', choices: [false, true] },
];

export const EXCHANGE_SECONDS = 40;

export const rankOf = (c) => c.slice(0, -1);
export const suitOf = (c) => c.slice(-1);
export const rankIdx = (c) => RANKS.indexOf(rankOf(c));
export const suitIdx = (c) => SUITS.indexOf(suitOf(c));
export const cardKey = (c) => rankIdx(c) * 4 + suitIdx(c); // normal strength, 0..51
export const sortCards = (cards) => cards.slice().sort((a, b) => cardKey(a) - cardKey(b));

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
  constructor(key, args = {}) { super(key); this.key = 'sl_' + key; // i18n keys live in games/slave/text.js
    this.args = args; this.userError = true; }
}
const err = (key, args) => { throw new GameError(key, args); };

const SET_TYPES = ['single', 'pair', 'triple', 'quad'];

// {type, size, rank (index), top (card)} or null
export function classify(cards, opts = DEFAULT_OPTIONS) {
  if (!Array.isArray(cards) || cards.length < 1 || new Set(cards).size !== cards.length) return null;
  if (!cards.every((c) => typeof c === 'string' && RANKS.includes(rankOf(c)) && SUITS.includes(suitOf(c)))) return null;
  const sorted = sortCards(cards);
  const r0 = rankIdx(sorted[0]);
  if (sorted.every((c) => rankIdx(c) === r0)) {
    return { type: SET_TYPES[cards.length - 1], size: cards.length, rank: r0, top: sorted[sorted.length - 1], low: sorted[0] };
  }
  if (opts.straights && cards.length >= 3) {
    const ranks = sorted.map(rankIdx);
    const two = RANKS.indexOf('2');
    if (ranks.includes(two)) return null;
    for (let i = 1; i < ranks.length; i++) if (ranks[i] !== ranks[i - 1] + 1) return null;
    return { type: 'straight', size: cards.length, rank: ranks[ranks.length - 1], top: sorted[sorted.length - 1], low: sorted[0] };
  }
  return null;
}

// Strength of a combo for comparison under the current direction.
function strength(combo, opts, rev) {
  if (!rev) {
    const c = combo.top;
    return opts.suitsMatter ? cardKey(c) : rankIdx(c) * 4;
  }
  // upside down: low ranks are strong. Compare the lowest card, suit still breaks ties.
  const base = (12 - rankIdx(combo.low)) * 4;
  return opts.suitsMatter ? base + suitIdx(combo.top) : base;
}

// Special plays that beat a different kind of combo (house rules).
export function cuts(combo, top, opts = DEFAULT_OPTIONS) {
  if (opts.bombs && combo.type === 'triple' && top.type === 'single') return true;
  if (opts.bombs && combo.type === 'quad' && top.type === 'pair') return true;
  if (opts.fourCuts2 && combo.type === 'quad' && top.type === 'single' && rankOf(top.top) === '2') return true;
  return false;
}

export function beats(combo, top, opts = DEFAULT_OPTIONS, rev = false) {
  if (!combo) return false;
  if (!top) return true;
  if (cuts(combo, top, opts)) return true;
  if (combo.type !== top.type || combo.size !== top.size) return false;
  // without suits a strictly higher rank is needed (equal strength never beats)
  return strength(combo, opts, rev) > strength(top, opts, rev);
}

// Titles for finishing places, by player count.
export function titlesFor(n) {
  if (n === 3) return ['king', 'commoner', 'slave'];
  if (n === 4) return ['king', 'queen', 'viceSlave', 'slave'];
  return ['king', 'queen', ...Array(n - 4).fill('commoner'), 'viceSlave', 'slave'];
}

const seatOf = (s, pid) => s.players.findIndex((p) => p.id === pid);
const active = (s, pid) => s.hands[pid].length > 0 && !s.out.includes(pid);
const topPlay = (s) => s.pile[s.pile.length - 1] ?? null;

function setDeadline(s, secs) {
  s.deadline = secs > 0 ? Date.now() + secs * 1000 : null;
}

function emptyStats(players) {
  return Object.fromEntries(players.map((p) => [p.id, { king: 0, slave: 0, passes: 0, twos: 0, quads: 0, climb: 0, cardsPlayed: 0 }]));
}

// setup(players, options, rng, prev): prev = previous round's state for the next round of a session
export function setup(players, options = {}, rng = Math.random, prev = null) {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  if (players.length < 3 || players.length > 8) err('needPlayers');
  const n = players.length;
  const round = prev ? prev.round + 1 : 1;
  const ranks = prev?.ranks ?? null; // pid -> title from the last round
  const order = prev?.finishOrder ?? null;
  const deck = shuffle(newDeck(), rng);
  const hands = Object.fromEntries(players.map((p) => [p.id, []]));
  // deal everything; with uneven counts the first seats dealt get one extra card.
  // Later rounds start dealing at the King, so the extra card is the King's handicap.
  const startDeal = order ? Math.max(0, players.findIndex((p) => p.id === order[0])) : 0;
  let i = startDeal;
  while (deck.length) { hands[players[i % n].id].push(deck.pop()); i++; }
  for (const id in hands) hands[id] = sortCards(hands[id]);
  const s = {
    game: 'slave',
    opts,
    round,
    players: players.map((p) => ({ id: p.id, name: p.name })),
    hands,
    allPlayed: [],     // every card played this round (public)
    pile: [],          // plays in the current trick: {p, cards, combo}
    trickNo: 1,
    lastBy: null,      // pid who made the current top play
    passed: {},        // pid -> true for this trick
    skipNext: false,
    out: [],           // pids removed this round (fouled / king fell): placed from the bottom
    finished: [],      // pids in the order they went out
    turn: 0,
    phase: 'play',
    mustPlay3C: false,
    revolution: false,
    ranks,             // titles from last round (pid -> title), null in round 1
    exchange: null,
    deadline: null,
    log: [],
    result: null,
    finishOrder: null,
    prevOrder: order,  // last round's finishing order (King first)
    totals: Object.fromEntries(players.map((p) => [p.id, prev?.totals?.[p.id] ?? 0])),
    stats: prev?.stats ?? emptyStats(players),
    history: prev?.history ?? [], // per round: finish order
    sessionOver: false,
  };
  s.log.push({ k: 'roundStart', round });

  // card exchange from round 2
  const slaveId = order ? order[n - 1] : null;
  if (order && opts.exchange > 0) {
    const pairs = [];
    const big = n === 3 ? 1 : opts.exchange;
    pairs.push({ from: order[n - 1], to: order[0], n: big });
    if (n >= 4) pairs.push({ from: order[n - 2], to: order[1], n: 1 });
    s.exchange = { pending: {}, records: {} };
    for (const pr of pairs) {
      const best = sortCards(s.hands[pr.from]).slice(-pr.n);
      s.hands[pr.from] = s.hands[pr.from].filter((c) => !best.includes(c));
      s.hands[pr.to] = sortCards([...s.hands[pr.to], ...best]);
      s.exchange.records[pr.from] = { gave: best, got: [], with: pr.to, side: 'tribute' };
      s.exchange.records[pr.to] = { got: best, gave: [], with: pr.from, side: 'receive' };
      s.exchange.pending[pr.to] = { to: pr.from, n: pr.n };
      s.log.push({ k: 'tribute', p: pr.from, to: pr.to, n: pr.n });
    }
    s.phase = 'exchange';
    s.turn = seatOf(s, slaveId);
    setDeadline(s, opts.turnTimer ? EXCHANGE_SECONDS : 0);
    return s;
  }
  startPlay(s, slaveId);
  return s;
}

function startPlay(s, slaveId) {
  s.phase = 'play';
  if (s.exchange) s.exchange.pending = {};
  if (slaveId) {
    s.turn = seatOf(s, slaveId); // later rounds: the Slave leads
  } else if (s.opts.threeClubs) {
    s.turn = Math.max(0, s.players.findIndex((p) => s.hands[p.id].includes('3C')));
    s.mustPlay3C = true;
  } else {
    s.turn = 0;
  }
  s.log.push({ k: 'leads', p: s.players[s.turn].id, c3: s.mustPlay3C });
  setDeadline(s, s.opts.turnTimer);
}

function finishRound(s) {
  const n = s.players.length;
  const remaining = s.players.map((p) => p.id).filter((id) => active(s, id));
  const order = [...s.finished, ...remaining, ...s.out.slice().reverse()];
  const titles = titlesFor(n);
  const prevOrder = s.history[s.history.length - 1] ?? null;
  const rows = order.map((id, place) => {
    const points = n - 1 - place;
    s.totals[id] = (s.totals[id] ?? 0) + points;
    const st = s.stats[id];
    if (titles[place] === 'king') st.king++;
    if (titles[place] === 'slave') st.slave++;
    let climb = 0;
    if (prevOrder) { climb = prevOrder.indexOf(id) - place; st.climb = Math.max(st.climb, climb); }
    return { id, name: s.players.find((p) => p.id === id).name, place, title: titles[place], points, grandTotal: s.totals[id], prevTitle: s.ranks?.[id] ?? null, climb, hand: s.hands[id].slice() };
  });
  s.finishOrder = order;
  s.ranks = Object.fromEntries(order.map((id, i) => [id, titles[i]]));
  s.history.push(order);
  s.phase = 'ended';
  s.deadline = null;
  s.sessionOver = s.opts.rounds > 0 && s.round >= s.opts.rounds;
  s.result = { rows, sessionOver: s.sessionOver, awards: s.sessionOver ? awards(s) : null };
  s.log.push({ k: 'roundOver', p: order[0], slave: order[n - 1] });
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
  add('aw_king', best((x) => x.king));
  add('aw_slave', best((x) => x.slave));
  add('aw_climb', best((x) => x.climb, 2));
  add('aw_twos', best((x) => x.twos, 2));
  add('aw_passes', best((x) => x.passes, 3));
  add('aw_quads', best((x) => x.quads));
  return out;
}

// Next player whose turn it is, or close the trick.
function advance(s) {
  const n = s.players.length;
  let skip = s.skipNext;
  s.skipNext = false;
  let i = s.turn;
  for (let step = 0; step < n; step++) {
    i = (i + 1) % n;
    const pid = s.players[i].id;
    if (pid === s.lastBy && active(s, pid)) { clearTrick(s, i); return; }
    if (!active(s, pid) || s.passed[pid]) continue;
    if (skip) { skip = false; s.log.push({ k: 'skipped', p: pid }); continue; }
    s.turn = i;
    setDeadline(s, s.opts.turnTimer);
    return;
  }
  // everyone passed and the player who won the trick has already gone out:
  // the next player still holding cards after them leads
  const from = seatOf(s, s.lastBy);
  for (let step = 1; step <= n; step++) {
    const j = (from + step) % n;
    if (active(s, s.players[j].id)) { clearTrick(s, j); return; }
  }
}

function clearTrick(s, leadSeat) {
  s.log.push({ k: 'trickWon', p: s.lastBy, lead: s.players[leadSeat].id });
  s.pile = [];
  s.passed = {};
  s.lastBy = null;
  s.skipNext = false;
  s.trickNo++;
  s.turn = leadSeat;
  setDeadline(s, s.opts.turnTimer);
}

function activeCount(s) {
  return s.players.filter((p) => active(s, p.id)).length;
}

// Actions: {type:'play', cards:[...]} | {type:'pass'} | {type:'giveBack', cards:[...]}
export function act(s, pid, a) {
  if (!a || typeof a !== 'object') err('unknown');
  if (s.phase === 'ended') err('roundOver');
  const o = s.opts;
  if (a.type === 'giveBack') {
    if (s.phase !== 'exchange') err('noExchange');
    const need = s.exchange.pending[pid];
    if (!need) err('notGiving');
    const cards = Array.isArray(a.cards) ? a.cards : [];
    if (cards.length !== need.n || new Set(cards).size !== cards.length) err('giveN', { n: need.n });
    for (const c of cards) if (!s.hands[pid].includes(c)) err('dontHave', { c });
    s.hands[pid] = s.hands[pid].filter((c) => !cards.includes(c));
    s.hands[need.to] = sortCards([...s.hands[need.to], ...cards]);
    s.exchange.records[pid].gave = sortCards(cards);
    s.exchange.records[need.to].got = sortCards(cards);
    delete s.exchange.pending[pid];
    s.log.push({ k: 'gaveBack', p: pid, to: need.to, n: need.n });
    if (Object.keys(s.exchange.pending).length === 0) startPlay(s, s.prevOrder ? s.prevOrder[s.prevOrder.length - 1] : null);
    return s;
  }
  if (s.phase !== 'play') err('waitExchange');
  if (s.players[s.turn].id !== pid) err('notYourTurn');
  const top = topPlay(s);
  if (a.type === 'pass') {
    if (!top) err('mustLead');
    s.passed[pid] = true;
    s.stats[pid].passes++;
    s.log.push({ k: 'passed', p: pid });
    advance(s);
    return s;
  }
  if (a.type !== 'play') err('unknown');
  const cards = Array.isArray(a.cards) ? a.cards : [];
  if (!cards.length) err('pickCards');
  for (const c of cards) if (!s.hands[pid].includes(c)) err('dontHave', { c });
  const combo = classify(cards, o);
  if (!combo) err(o.straights ? 'notComboRuns' : 'notCombo');
  if (s.mustPlay3C && !cards.includes('3C')) err('must3C');
  if (top) {
    if (cuts(combo, top.combo, o)) {
      // a cut (triple on a single, four on a pair, four on a 2): allowed
    } else if (combo.type !== top.combo.type || combo.size !== top.combo.size) {
      err('sameCount', { n: top.combo.size, t: '@sl_c_' + top.combo.type }); // '@key' args are translated by the UI
    } else if (!beats(combo, top.combo, o, s.revolution)) {
      err(o.suitsMatter ? 'tooLow' : 'tooLowRank');
    }
  }
  s.mustPlay3C = false;
  s.hands[pid] = s.hands[pid].filter((c) => !cards.includes(c));
  const sameRank = top && combo.type !== 'straight' && top.combo.type === combo.type && top.combo.rank === combo.rank;
  s.pile.push({ p: pid, cards: sortCards(cards), combo });
  s.allPlayed.push(...cards);
  s.lastBy = pid;
  const st = s.stats[pid];
  st.cardsPlayed += cards.length;
  st.twos += cards.filter((c) => rankOf(c) === '2').length;
  s.log.push({ k: 'played', p: pid, cards: sortCards(cards), t: combo.type });
  if (top && cuts(combo, top.combo, o) && combo.type !== top.combo.type) s.log.push({ k: 'cut', p: pid, t: combo.type, over: top.combo.type });
  if (combo.type === 'quad') {
    st.quads++;
    if (o.revolution) { s.revolution = !s.revolution; s.log.push({ k: s.revolution ? 'revolution' : 'revolutionBack', p: pid }); }
  }
  if (!o.passOut) s.passed = {};
  if (o.sameRankSkip && sameRank) s.skipNext = true;

  if (s.hands[pid].length === 0) {
    if (o.noFinishOn2 && cards.some((c) => rankOf(c) === '2')) {
      s.out.push(pid);
      s.log.push({ k: 'foul2', p: pid });
    } else {
      s.finished.push(pid);
      s.log.push({ k: 'out', p: pid, place: s.finished.length });
      // คิงตกชั้น: someone else went out first, so last round's King falls to Slave
      if (o.kingFalls && s.finished.length === 1 && s.prevOrder) {
        const king = s.prevOrder[0];
        if (king !== pid && active(s, king)) {
          s.out.push(king);
          s.log.push({ k: 'kingFell', p: king });
        }
      }
    }
  }
  if (activeCount(s) <= 1) { finishRound(s); return s; }
  advance(s);
  return s;
}

export function nextRound(s, players, rng = Math.random) {
  if (s.sessionOver) return setup(players ?? s.players, s.opts, rng, null); // rematch
  return setup(players ?? s.players, s.opts, rng, s);
}

// Who the host is waiting on (bots and turn timer use this).
export function pendingPlayers(s) {
  if (s.phase === 'ended') return [];
  if (s.phase === 'exchange') return Object.keys(s.exchange.pending);
  return [s.players[s.turn].id];
}

export const currentPlayer = (s) => (s.phase === 'play' ? s.players[s.turn].id : null);

export function view(s, pid) {
  const top = topPlay(s);
  const rec = s.exchange?.records?.[pid];
  return {
    game: 'slave',
    round: s.round,
    you: pid,
    players: s.players.map((p, i) => ({
      id: p.id,
      name: p.name,
      cards: s.hands[p.id].length,
      total: s.totals[p.id] ?? 0,
      title: s.ranks?.[p.id] ?? null,
      turn: s.phase === 'play' && i === s.turn,
      passed: !!s.passed[p.id],
      place: s.finished.includes(p.id) ? s.finished.indexOf(p.id) + 1 : null,
      out: s.out.includes(p.id),
      giving: !!s.exchange?.pending?.[p.id],
    })),
    hand: s.hands[pid] ? s.hands[pid].slice() : null,
    pile: s.pile.map((x) => ({ p: x.p, cards: x.cards.slice(), type: x.combo.type })),
    top: top ? { p: top.p, cards: top.cards.slice(), type: top.combo.type, size: top.combo.size } : null,
    trickNo: s.trickNo,
    turn: s.phase === 'play' ? s.players[s.turn].id : null,
    phase: s.phase,
    mustPlay3C: s.mustPlay3C,
    revolution: s.revolution,
    deadline: s.deadline,
    exchange: s.phase === 'exchange' || rec ? {
      pending: Object.entries(s.exchange?.pending ?? {}).map(([id, x]) => ({ p: id, n: x.n, to: x.to })),
      mine: rec ? { gave: rec.gave.slice(), got: rec.got.slice(), with: rec.with, side: rec.side } : null,
      mustGive: s.exchange?.pending?.[pid] ? { ...s.exchange.pending[pid] } : null,
    } : null,
    log: s.log.slice(-20),
    result: s.phase === 'ended' ? s.result : null,
    opts: s.opts,
  };
}

// ---------- helpers for bots and the UI hint ----------
function subsets(arr, k) {
  const out = [];
  const rec = (start, cur) => {
    if (cur.length === k) { out.push(cur.slice()); return; }
    for (let i = start; i < arr.length; i++) { cur.push(arr[i]); rec(i + 1, cur); cur.pop(); }
  };
  rec(0, []);
  return out;
}

// Every play you could make from `hand` (straights: one card per rank, lowest suits, plus best top).
export function allPlays(hand, opts = DEFAULT_OPTIONS) {
  const byRank = {};
  for (const c of sortCards(hand)) (byRank[rankIdx(c)] ??= []).push(c);
  const out = [];
  for (const g of Object.values(byRank)) {
    for (let k = 1; k <= g.length; k++) for (const sub of subsets(g, k)) out.push(sub);
  }
  if (opts.straights) {
    const ranks = Object.keys(byRank).map(Number).filter((r) => r !== 12).sort((a, b) => a - b);
    for (let a = 0; a < ranks.length; a++) {
      for (let b = a; b < ranks.length && ranks[b] - ranks[a] === b - a; b++) {
        if (b - a + 1 < 3) continue;
        const rs = ranks.slice(a, b + 1);
        const low = rs.map((r) => byRank[r][0]);
        out.push(low);
        const hi = byRank[rs[rs.length - 1]];
        if (hi.length > 1) out.push([...low.slice(0, -1), hi[hi.length - 1]]);
      }
    }
  }
  return out;
}

export function legalPlays(s, pid) {
  if (s.phase !== 'play' || s.players[s.turn].id !== pid) return [];
  const top = topPlay(s);
  return allPlays(s.hands[pid], s.opts).filter((cards) => {
    if (s.mustPlay3C && !cards.includes('3C')) return false;
    const c = classify(cards, s.opts);
    return c && beats(c, top?.combo ?? null, s.opts, s.revolution);
  });
}

export const meta = { id: 'slave', name: 'Slave (ไพ่สลาฟ)', minPlayers: 3, maxPlayers: 8, art: '👑' };
