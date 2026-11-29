// Dummy (ดัมมี่) rules engine. Pure logic, no DOM, so it runs in the host's
// browser and in Node tests. The host is the only one holding the full state;
// players receive view(state, pid), which hides other players' hands.

export const SUITS = ['C', 'D', 'H', 'S']; // clubs, diamonds, hearts, spades
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const SPETO = ['QS', '2C']; // สเปโต: Q♠ and 2♣ are worth 50

export const DEFAULT_OPTIONS = {
  aceHigh: false,          // allow Q-K-A runs (A is always allowed in A-2-3)
  headBonus: 50,           // collecting the head card (หัว)
  knockBonus: 50,          // knocking (น็อค)
  darkKnockMultiplier: 2,  // knock with all melds made in the knocking turn (น็อคมืด)
  speto: 50,               // value of Q♠ / 2♣
  foolPenalty: 50,         // discarding a card the next player collects onto an existing meld (ทิ้งโง่)
  spetoFeedPenalty: 50,    // discarding a speto card that someone collects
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
  if (cards.length <= 4 && cards.every((c) => rankOf(c) === r0)) {
    return { type: 'set', cards: cards.slice().sort((a, b) => SUITS.indexOf(suitOf(a)) - SUITS.indexOf(suitOf(b))) };
  }
  const s0 = suitOf(cards[0]);
  if (!cards.every((c) => suitOf(c) === s0)) return null;
  const tryRun = (val) => {
    const sorted = cards.slice().sort((a, b) => val(a) - val(b));
    for (let i = 1; i < sorted.length; i++) if (val(sorted[i]) !== val(sorted[i - 1]) + 1) return null;
    return { type: 'run', cards: sorted };
  };
  const low = tryRun(rankNum);
  if (low) return low;
  if (opts.aceHigh) return tryRun((c) => (rankNum(c) === 1 ? 14 : rankNum(c)));
  return null;
}

// Can `card` be added to an existing meld?
export function canLayOff(meld, card, opts = DEFAULT_OPTIONS) {
  return !!classifyMeld([...meld.cards.map((x) => x.c), card], opts);
}

const err = (msg) => { const e = new Error(msg); e.userError = true; throw e; };

export function setup(players, options = {}, rng = Math.random, prev = null) {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  if (players.length < 2 || players.length > 4) err('Dummy needs 2–4 players');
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
    head,
    melds: [],
    nextMeldId: 1,
    turn: starter,
    phase: 'draw', // draw -> play -> (discard) -> next player's draw ; 'ended'
    mustUse: null, // card collected from the discard pile that must go on the table this turn
    meldedBefore: {}, // pid -> true once they have put any card on the table in an earlier turn
    turnMeldCount: 0, // cards put on the table this turn by the current player
    bonuses: Object.fromEntries(players.map((p) => [p.id, []])),
    lastDiscard: null, // {by, card, foolable}
    log: [`Round ${round} started. ${players[starter].name} goes first.`],
    result: null,
    totals,
  };
}

const current = (s) => s.players[s.turn];
const nameOf = (s, pid) => s.players.find((p) => p.id === pid)?.name ?? '?';

function removeFromHand(s, pid, cards) {
  const hand = s.hands[pid];
  for (const c of cards) if (!hand.includes(c)) err(`You don't have ${c}`);
  s.hands[pid] = hand.filter((c) => !cards.includes(c));
}

function addBonus(s, pid, label, points) {
  s.bonuses[pid].push({ label, points });
}

function checkMustUseCleared(s, cardsPlaced) {
  if (s.mustUse && cardsPlaced.includes(s.mustUse)) s.mustUse = null;
}

// All actions: {type:'draw'} | {type:'collect', index, cards?:[], meldId?} |
// {type:'meld', cards:[]} | {type:'layoff', card, meldId} | {type:'discard', card}
export function act(s, pid, a) {
  if (s.phase === 'ended') err('The round is over');
  if (current(s).id !== pid) err("It's not your turn");
  const me = pid;
  switch (a.type) {
    case 'draw': {
      if (s.phase !== 'draw') err('You already drew this turn');
      if (s.stock.length === 0) { endRound(s, null); return s; }
      s.hands[me].push(s.stock.pop());
      s.phase = 'play';
      s.log.push(`${nameOf(s, me)} drew from the stock.`);
      return s;
    }
    case 'collect': {
      if (s.phase !== 'draw') err('You can only collect instead of drawing');
      const idx = a.index;
      if (!(idx >= 0 && idx < s.discard.length)) err('Pick a card from the discard pile');
      const target = s.discard[idx];
      const taken = s.discard.slice(idx);
      const others = taken.slice(1);
      const handCards = a.cards ?? [];
      // the collected card must be used right away: either a new meld with cards
      // from hand (or other cards picked up), or laid off onto a meld on the table
      const pool = [...s.hands[me], ...others];
      for (const c of handCards) if (!pool.includes(c)) err(`You don't have ${c}`);
      let placed;
      if (a.meldId != null) {
        const meld = s.melds.find((m) => m.id === a.meldId);
        if (!meld) err('That meld does not exist');
        if (!canLayOff(meld, target, s.opts)) err(`${target} does not fit that meld`);
        placed = [target];
      } else {
        if (handCards.length < 2) err('Choose at least 2 cards to meld with the collected card');
        if (!classifyMeld([target, ...handCards], s.opts)) err('Those cards do not make a valid meld');
        placed = [target, ...handCards];
      }
      const handAfter = pool.length - (placed.length - 1);
      if (handAfter < 1) err('You must keep at least one card to discard');
      const wasTop = idx === s.discard.length - 1;
      // commit
      s.discard = s.discard.slice(0, idx);
      s.hands[me] = pool.filter((c) => !placed.includes(c));
      if (a.meldId != null) {
        const meld = s.melds.find((m) => m.id === a.meldId);
        meld.cards = classifyMeld([...meld.cards.map((x) => x.c), target], s.opts).cards.map((c) => meld.cards.find((x) => x.c === c) ?? { c, by: me });
      } else {
        const m = classifyMeld(placed, s.opts);
        s.melds.push({ id: s.nextMeldId++, owner: me, type: m.type, cards: m.cards.map((c) => ({ c, by: me })) });
      }
      s.turnMeldCount += placed.length;
      s.phase = 'play';
      s.log.push(`${nameOf(s, me)} collected ${target}${others.length ? ` (+${others.length} more)` : ''} from the discard pile.`);
      if (target === s.head) {
        addBonus(s, me, 'Collected the head card (เก็บหัว)', s.opts.headBonus);
        s.log.push(`${nameOf(s, me)} collected the head card! +${s.opts.headBonus}`);
      }
      const ld = s.lastDiscard;
      if (ld && wasTop && ld.card === target && ld.by !== me) {
        if (ld.foolable && s.opts.foolPenalty) {
          addBonus(s, ld.by, `Fed ${target} that fit a meld (ทิ้งโง่)`, -s.opts.foolPenalty);
          s.log.push(`${nameOf(s, ld.by)} discarded a card that fit a meld: −${s.opts.foolPenalty}`);
        } else if (SPETO.includes(target) && s.opts.spetoFeedPenalty) {
          addBonus(s, ld.by, `Fed speto ${target}`, -s.opts.spetoFeedPenalty);
          s.log.push(`${nameOf(s, ld.by)} discarded a speto card that was collected: −${s.opts.spetoFeedPenalty}`);
        }
      }
      s.lastDiscard = null;
      return s;
    }
    case 'meld': {
      if (s.phase !== 'play') err('Draw or collect first');
      const cards = a.cards ?? [];
      const m = classifyMeld(cards, s.opts);
      if (!m) err('Those cards do not make a valid meld (3+ same rank, or 3+ in a row of one suit)');
      if (s.hands[me].length - cards.length < 1) err('You must keep at least one card to discard');
      removeFromHand(s, me, cards);
      s.melds.push({ id: s.nextMeldId++, owner: me, type: m.type, cards: m.cards.map((c) => ({ c, by: me })) });
      s.turnMeldCount += cards.length;
      checkMustUseCleared(s, cards);
      s.log.push(`${nameOf(s, me)} melded ${m.cards.join(' ')}.`);
      return s;
    }
    case 'layoff': {
      if (s.phase !== 'play') err('Draw or collect first');
      const meld = s.melds.find((m) => m.id === a.meldId);
      if (!meld) err('Pick a meld on the table');
      if (!s.hands[me].includes(a.card)) err(`You don't have ${a.card}`);
      if (!canLayOff(meld, a.card, s.opts)) err(`${a.card} does not fit that meld`);
      if (s.hands[me].length - 1 < 1) err('You must keep at least one card to discard');
      removeFromHand(s, me, [a.card]);
      const sorted = classifyMeld([...meld.cards.map((x) => x.c), a.card], s.opts).cards;
      meld.cards = sorted.map((c) => meld.cards.find((x) => x.c === c) ?? { c, by: me });
      s.turnMeldCount += 1;
      checkMustUseCleared(s, [a.card]);
      s.log.push(`${nameOf(s, me)} laid off ${a.card} on ${nameOf(s, meld.owner)}'s meld.`);
      return s;
    }
    case 'discard': {
      if (s.phase !== 'play') err('Draw or collect first');
      if (s.mustUse) err(`You must put ${s.mustUse} on the table first`);
      if (!s.hands[me].includes(a.card)) err(`You don't have ${a.card}`);
      const foolable = s.melds.some((m) => canLayOff(m, a.card, s.opts));
      removeFromHand(s, me, [a.card]);
      s.discard.push(a.card);
      s.lastDiscard = { by: me, card: a.card, foolable };
      if (s.hands[me].length === 0) {
        s.log.push(`${nameOf(s, me)} discarded ${a.card} and KNOCKED! (น็อค)`);
        endRound(s, me);
        return s;
      }
      if (s.turnMeldCount > 0) s.meldedBefore[me] = true;
      s.log.push(`${nameOf(s, me)} discarded ${a.card}.`);
      s.turnMeldCount = 0;
      s.turn = (s.turn + 1) % s.players.length;
      s.phase = 'draw';
      if (s.stock.length === 0) s.log.push('The stock is empty: collect from the discard pile or end the round.');
      return s;
    }
    default:
      err('Unknown action');
  }
}

function endRound(s, knocker) {
  s.phase = 'ended';
  if (knocker) {
    const dark = !s.meldedBefore[knocker]; // everything went down in the knocking turn
    const pts = s.opts.knockBonus * (dark ? s.opts.darkKnockMultiplier : 1);
    addBonus(s, knocker, dark ? 'Dark knock (น็อคมืด)' : 'Knock (น็อค)', pts);
  } else {
    s.log.push('The stock ran out. Round over.');
  }
  const rows = s.players.map((p) => {
    const melded = s.melds.flatMap((m) => m.cards).filter((x) => x.by === p.id).reduce((t, x) => t + cardValue(x.c, s.opts), 0);
    const inHand = s.hands[p.id].reduce((t, c) => t + cardValue(c, s.opts), 0);
    const bonus = s.bonuses[p.id].reduce((t, b) => t + b.points, 0);
    const total = melded - inHand + bonus;
    return { id: p.id, name: p.name, melded, inHand: -inHand, bonuses: s.bonuses[p.id], bonus, total, hand: s.hands[p.id].slice() };
  });
  rows.forEach((r) => { s.totals[r.id] = (s.totals[r.id] ?? 0) + r.total; r.grandTotal = s.totals[r.id]; });
  s.result = { knocker, rows };
}

export function nextRound(s, players, rng = Math.random) {
  // players may have changed seats between rounds; keep totals by id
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
    })),
    hand: s.hands[pid] ? s.hands[pid].slice() : null,
    stock: s.stock.length,
    discard: s.discard.slice(),
    head: s.head,
    headCollected: !s.discard.includes(s.head),
    melds: s.melds.map((m) => ({ id: m.id, owner: m.owner, type: m.type, cards: m.cards.map((x) => ({ ...x })) })),
    turn: s.players[s.turn].id,
    phase: s.phase,
    mustUse: s.turn >= 0 && s.players[s.turn].id === pid ? s.mustUse : null,
    log: s.log.slice(-30),
    result: ended ? s.result : null,
    opts: s.opts,
  };
}

export const meta = { id: 'dummy', name: 'Dummy (ดัมมี่)', minPlayers: 2, maxPlayers: 4 };

export const currentPlayer = (s) => (s.phase === 'ended' ? null : s.players[s.turn].id);
