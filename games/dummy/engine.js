// Dummy (ดัมมี่) rules engine, following the ดัมมี่ทุย (Dummy Tui) app rules.
// Pure logic, no DOM, so it runs in the host's browser and in Node tests.
// The host is the only one holding the full state; players receive
// view(state, pid), which hides other players' hands.
//
// Log entries, bonus labels and errors are language-neutral keys
// ({k, ...args}); the UI translates them into Thai or English.

export const SUITS = ['C', 'D', 'H', 'S']; // clubs, diamonds, hearts, spades
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const SPETO = ['QS', '2C']; // สเปโต: Q♠ and 2♣ are worth 50

export const DEFAULT_OPTIONS = {
  aceHigh: true,          // Q-K-A allowed (ดัมมี่ทุย: A is the top card)
  aceLow: false,          // A-2-3 not allowed
  speto: 50,
  headBonus: 50,          // เกิดหัว: melding the head card
  knockBonus: 50,         // น็อค
  spetoKnockBonus: 50,    // knocking with a speto as the last card
  darkMultiplier: 2,      // น็อคมืด: knock without having melded before: knocker's round score x2
  colorMultiplier: 2,     // น็อคสี: every card the knocker put on the table is one suit: x2 (x4 with dark)
  notBornMultiplier: 2,   // ลบมืด: players who never melded when someone knocks lose double for their hand
  feedLayoffPenalty: 50,  // ทิ้งมี่: you discard a card that fits a meld on the table and someone collects it
  feedHeadPenalty: 50,    // ทิ้งปี้หัว: someone melds the head card using a card you discarded
  fullDiscardPenalty: 50, // ทิ้งเต็ม: your discard makes a complete meld with the top two cards of the discard pile
  mustBeBornToLayOff: true, // ต้องเกิดก่อนฝาก: you must have melded before laying off
};

export const rankOf = (c) => c.slice(0, -1);
export const suitOf = (c) => c.slice(-1);
export const rankNum = (c) => RANKS.indexOf(rankOf(c)) + 1; // A=1 .. K=13

export function cardValue(c, opts = DEFAULT_OPTIONS) {
  if (SPETO.includes(c)) return opts.speto;
  const r = rankNum(c);
  if (r === 1) return 15;
  if (r >= 10) return 10;
  return 5;
}

export function handSize(nPlayers) {
  return { 2: 11, 3: 9, 4: 7 }[nPlayers];
}

export function newDeck() {
  const d = [];
  for (const s of SUITS) for (const r of RANKS) d.push(r + s);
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

// Returns {type:'set'|'run', cards:[sorted]} or null.
export function classifyMeld(cards, opts = DEFAULT_OPTIONS) {
  if (cards.length < 3 || new Set(cards).size !== cards.length) return null;
  const r0 = rankOf(cards[0]);
  if (cards.every((c) => rankOf(c) === r0)) {
    if (cards.length > 4) return null;
    return { type: 'set', cards: cards.slice().sort((a, b) => SUITS.indexOf(suitOf(a)) - SUITS.indexOf(suitOf(b))) };
  }
  const s0 = suitOf(cards[0]);
  if (!cards.every((c) => suitOf(c) === s0)) return null;
  const tryRun = (val) => {
    const sorted = cards.slice().sort((a, b) => val(a) - val(b));
    for (let i = 1; i < sorted.length; i++) if (val(sorted[i]) !== val(sorted[i - 1]) + 1) return null;
    return { type: 'run', cards: sorted };
  };
  const hasAce = cards.some((c) => rankNum(c) === 1);
  if (!hasAce) return tryRun(rankNum);
  if (opts.aceHigh) { const r = tryRun((c) => (rankNum(c) === 1 ? 14 : rankNum(c))); if (r) return r; }
  if (opts.aceLow) return tryRun(rankNum);
  return null;
}

export function canLayOff(meld, card, opts = DEFAULT_OPTIONS) {
  return !!classifyMeld([...meld.cards.map((x) => x.c), card], opts);
}

// ทิ้งเต็ม: does `card` make a complete meld with the two cards on top of the pile?
export function completesMeld(card, pile, opts = DEFAULT_OPTIONS) {
  const others = pile.slice(-2);
  if (others.length < 2) return false;
  for (let i = 0; i < others.length; i++) for (let j = i + 1; j < others.length; j++) {
    if (classifyMeld([card, others[i], others[j]], opts)) return true;
  }
  return false;
}

export class GameError extends Error {
  constructor(key, args = {}) { super(key); this.key = key; this.args = args; this.userError = true; }
}
const err = (key, args) => { throw new GameError(key, args); };

export function setup(players, options = {}, rng = Math.random, prev = null) {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  if (players.length < 2 || players.length > 4) err('needPlayers');
  const deck = shuffle(newDeck(), rng);
  const n = handSize(players.length);
  const hands = {};
  const round = prev ? prev.round + 1 : 1;
  const starter = (round - 1) % players.length;
  players.forEach((p) => { hands[p.id] = []; });
  for (let i = 0; i < n; i++) for (const p of players) hands[p.id].push(deck.pop());
  const head = deck.pop();
  const totals = {};
  players.forEach((p) => { totals[p.id] = prev?.totals?.[p.id] ?? 0; });
  return {
    game: 'dummy',
    opts,
    round,
    players: players.map((p) => ({ id: p.id, name: p.name })),
    hands,
    stock: deck,
    discard: [head],
    discardBy: [null], // who discarded each card in the pile (null = head card)
    feedable: {}, // card -> pid: discarded while it fitted a meld on the table (ทิ้งมี่ risk)
    head,
    melds: [], // {id, owner, type, cards:[{c, by}]}
    nextMeldId: 1,
    turn: starter,
    phase: 'draw', // draw -> play -> discard -> next player's draw ; 'ended'
    born: {}, // pid -> true once they have made a meld (เกิด)
    bornBeforeTurn: false, // was the current player already born when this turn started
    turnPlaced: 0,
    bonuses: Object.fromEntries(players.map((p) => [p.id, []])),
    log: [{ k: 'roundStart', round, p: players[starter].id }],
    result: null,
    totals,
  };
}

const current = (s) => s.players[s.turn];

function addBonus(s, pid, k, points, extra = {}) {
  s.bonuses[pid].push({ k, points, ...extra });
  s.log.push({ k: 'bonus', p: pid, b: k, points, ...extra });
}

function setMeldCards(meld, cards, by, opts) {
  const sorted = classifyMeld(cards, opts).cards;
  meld.cards = sorted.map((c) => meld.cards.find((x) => x.c === c) ?? { c, by });
}

// All actions: {type:'draw'} | {type:'collect', index, cards?:[], meldId?} |
// {type:'meld', cards:[]} | {type:'layoff', card, meldId} | {type:'discard', card}
export function act(s, pid, a) {
  if (s.phase === 'ended') err('roundOver');
  if (current(s).id !== pid) err('notYourTurn');
  const me = pid;
  const o = s.opts;
  switch (a.type) {
    case 'draw': {
      if (s.phase !== 'draw') err('alreadyDrew');
      s.bornBeforeTurn = !!s.born[me];
      s.turnPlaced = 0;
      if (s.stock.length === 0) { endRound(s, null); return s; }
      s.hands[me].push(s.stock.pop());
      s.phase = 'play';
      s.log.push({ k: 'drew', p: me });
      return s;
    }
    case 'collect': {
      if (s.phase !== 'draw') err('collectInsteadOfDraw');
      const idx = a.index;
      if (!Number.isInteger(idx) || idx < 0 || idx >= s.discard.length) err('pickDiscard');
      const target = s.discard[idx];
      const takenBy = s.discardBy.slice(idx);
      const others = s.discard.slice(idx + 1);
      const pool = [...s.hands[me], ...others];
      const withCards = a.cards ?? [];
      for (const c of withCards) if (!pool.includes(c)) err('dontHave', { c });
      let placed;
      let meld = null;
      if (a.meldId != null) {
        meld = s.melds.find((m) => m.id === a.meldId);
        if (!meld) err('noSuchMeld');
        if (o.mustBeBornToLayOff && !s.born[me]) err('mustBeBorn');
        if (!canLayOff(meld, target, o)) err('doesNotFit', { c: target });
        placed = [target];
      } else {
        if (withCards.length < 2) err('collectNeedsTwo');
        if (!classifyMeld([target, ...withCards], o)) err('notAMeld');
        placed = [target, ...withCards];
      }
      if (pool.length - (placed.length - 1) < 1) err('keepOne');
      // commit
      s.bornBeforeTurn = !!s.born[me];
      s.turnPlaced = placed.length;
      s.discard = s.discard.slice(0, idx);
      s.discardBy = s.discardBy.slice(0, idx);
      s.hands[me] = pool.filter((c) => !placed.includes(c));
      let newMeld = null;
      if (meld) {
        setMeldCards(meld, [...meld.cards.map((x) => x.c), target], me, o);
      } else {
        const m = classifyMeld(placed, o);
        newMeld = { id: s.nextMeldId++, owner: me, type: m.type, cards: m.cards.map((c) => ({ c, by: me })) };
        s.melds.push(newMeld);
        s.born[me] = true;
      }
      s.phase = 'play';
      s.log.push({ k: 'collected', p: me, c: target, n: others.length });
      if (newMeld) s.log.push({ k: 'melded', p: me, cards: newMeld.cards.map((x) => x.c) });
      // เกิดหัว
      if (target === s.head) addBonus(s, me, 'head', o.headBonus);
      // ทิ้งมี่: the collected card fitted a table meld when it was discarded
      const feeder = s.feedable[target];
      if (feeder && feeder !== me && o.feedLayoffPenalty) addBonus(s, feeder, 'feedLayoff', -o.feedLayoffPenalty, { c: target });
      // ทิ้งปี้หัว: head card melded together with a card someone else discarded
      if (target === s.head && newMeld && o.feedHeadPenalty) {
        const fed = new Set();
        others.forEach((c, i) => {
          const by = takenBy[i + 1];
          if (by && by !== me && placed.includes(c)) fed.add(by);
        });
        fed.forEach((by) => addBonus(s, by, 'feedHead', -o.feedHeadPenalty));
      }
      for (const c of [target, ...others]) delete s.feedable[c];
      return s;
    }
    case 'meld': {
      if (s.phase !== 'play') err('drawFirst');
      const cards = a.cards ?? [];
      for (const c of cards) if (!s.hands[me].includes(c)) err('dontHave', { c });
      const m = classifyMeld(cards, o);
      if (!m) err('notAMeld');
      if (s.hands[me].length - cards.length < 1) err('keepOne');
      s.hands[me] = s.hands[me].filter((c) => !cards.includes(c));
      s.melds.push({ id: s.nextMeldId++, owner: me, type: m.type, cards: m.cards.map((c) => ({ c, by: me })) });
      s.born[me] = true;
      s.turnPlaced += cards.length;
      s.log.push({ k: 'melded', p: me, cards: m.cards });
      return s;
    }
    case 'layoff': {
      if (s.phase !== 'play') err('drawFirst');
      if (o.mustBeBornToLayOff && !s.born[me]) err('mustBeBorn');
      const meld = s.melds.find((m) => m.id === a.meldId);
      if (!meld) err('pickMeld');
      if (!s.hands[me].includes(a.card)) err('dontHave', { c: a.card });
      if (!canLayOff(meld, a.card, o)) err('doesNotFit', { c: a.card });
      if (s.hands[me].length - 1 < 1) err('keepOne');
      s.hands[me] = s.hands[me].filter((c) => c !== a.card);
      setMeldCards(meld, [...meld.cards.map((x) => x.c), a.card], me, o);
      s.turnPlaced += 1;
      s.log.push({ k: 'laidOff', p: me, c: a.card, owner: meld.owner });
      return s;
    }
    case 'discard': {
      if (s.phase !== 'play') err('drawFirst');
      if (!s.hands[me].includes(a.card)) err('dontHave', { c: a.card });
      s.hands[me] = s.hands[me].filter((c) => c !== a.card);
      if (s.hands[me].length === 0) {
        // the last card is turned face down: this is the knock
        s.log.push({ k: 'knocked', p: me, c: a.card });
        endRound(s, me, a.card);
        return s;
      }
      const fits = s.melds.some((m) => canLayOff(m, a.card, o));
      if (fits) s.feedable[a.card] = me;
      // ทิ้งเต็ม: completes a meld with cards already in the discard pile
      const full = o.fullDiscardPenalty && completesMeld(a.card, s.discard, o);
      s.discard.push(a.card);
      s.discardBy.push(me);
      s.log.push({ k: 'discarded', p: me, c: a.card });
      if (full) addBonus(s, me, 'fullDiscard', -o.fullDiscardPenalty, { c: a.card });
      s.turn = (s.turn + 1) % s.players.length;
      s.phase = 'draw';
      if (s.stock.length === 0) s.log.push({ k: 'stockEmpty' });
      return s;
    }
    default:
      err('unknown');
  }
}

function endRound(s, knocker, knockCard = null) {
  const o = s.opts;
  s.phase = 'ended';
  let mult = 1;
  let kinds = [];
  if (knocker) {
    addBonus(s, knocker, 'knock', o.knockBonus);
    if (knockCard && SPETO.includes(knockCard)) addBonus(s, knocker, 'spetoKnock', o.spetoKnockBonus, { c: knockCard });
    const dark = !s.bornBeforeTurn;
    const mine = s.melds.flatMap((m) => m.cards).filter((x) => x.by === knocker).map((x) => x.c);
    const color = mine.length > 0 && mine.every((c) => suitOf(c) === suitOf(mine[0]));
    if (dark) { mult *= o.darkMultiplier; kinds.push('dark'); }
    if (color) { mult *= o.colorMultiplier; kinds.push('color'); }
  } else {
    s.log.push({ k: 'stockOut' });
  }
  const rows = s.players.map((p) => {
    const tableCards = s.melds.flatMap((m) => m.cards).filter((x) => x.by === p.id);
    const melded = tableCards.reduce((t, x) => t + cardValue(x.c, o), 0);
    let inHand = s.hands[p.id].reduce((t, c) => t + cardValue(c, o), 0);
    const notBorn = knocker && p.id !== knocker && !s.born[p.id];
    if (notBorn) inHand *= o.notBornMultiplier;
    const bonus = s.bonuses[p.id].reduce((t, b) => t + b.points, 0);
    let total = melded - inHand + bonus;
    const isKnocker = p.id === knocker;
    if (isKnocker && mult > 1) total *= mult;
    return {
      id: p.id, name: p.name, melded, inHand: -inHand, bonuses: s.bonuses[p.id], bonus, total,
      hand: s.hands[p.id].slice(), notBorn: !!notBorn, multiplier: isKnocker ? mult : 1, kinds: isKnocker ? kinds : [],
    };
  });
  rows.forEach((r) => { s.totals[r.id] = (s.totals[r.id] ?? 0) + r.total; r.grandTotal = s.totals[r.id]; });
  s.result = { knocker, knockCard, kinds, multiplier: mult, rows };
}

export function nextRound(s, players, rng = Math.random) {
  return setup(players ?? s.players, s.opts, rng, s);
}

export function view(s, pid) {
  const ended = s.phase === 'ended';
  return {
    game: 'dummy',
    round: s.round,
    you: pid,
    players: s.players.map((p, i) => ({
      id: p.id,
      name: p.name,
      cards: s.hands[p.id].length,
      total: s.totals[p.id] ?? 0,
      turn: i === s.turn,
      born: !!s.born[p.id],
    })),
    hand: s.hands[pid] ? s.hands[pid].slice() : null,
    stock: s.stock.length,
    discard: s.discard.slice(),
    head: s.head,
    melds: s.melds.map((m) => ({ id: m.id, owner: m.owner, type: m.type, cards: m.cards.map((x) => ({ ...x })) })),
    turn: s.players[s.turn].id,
    phase: s.phase,
    log: s.log.slice(-30),
    result: ended ? s.result : null,
    opts: s.opts,
  };
}

export const currentPlayer = (s) => (s.phase === 'ended' ? null : s.players[s.turn].id);

export const meta = { id: 'dummy', name: 'Dummy (ดัมมี่)', minPlayers: 2, maxPlayers: 4 };
