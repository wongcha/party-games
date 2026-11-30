// Day & Night (กลางวัน-กลางคืน) rules engine. Pure logic, no DOM: runs in the host's browser and in Node tests.
//
// One-pager
// - Hook: a colour-matching shedding game where every card has two faces. Play an Eclipse and the
//   whole table turns over: every hand, the draw pile and the discard pile flip to the harsher Night side.
// - Core loop (5–15 s): match the top card by colour or by number/symbol, or play a wild; otherwise draw.
// - The show: Eclipse (the table goes dark, all hands flip), +5 Storms, Supernova (everyone else draws 2),
//   and catching a friend who forgot to shout "Last star!" with one card left.
// - Hidden information + public consequences: you only see the face of your cards that points at you,
//   but you can see the other face of everyone else's cards (and the back of the draw pile). So you know
//   what your friends will hold after an Eclipse, and they know what you will hold.
// - Round loop (3–6 min): first to empty their hand wins the round. Everyone else scores the points
//   left in their hand (lower is better).
// - Session loop: N rounds (default 3), lowest total wins, podium + awards, one-tap rematch.
// - 2–10 players (3–6 is best). Bots fill seats.
//
// Cards (112, each with a Day face and a Night face, paired at random every game):
// - Day colours: sun ☀ (yellow), sky ☁ (blue), leaf ♣ (green), berry ♥ (red).
//   Per colour: 1–9 twice, 2 × Nap (next player sleeps through their turn), 2 × Boomerang (reverse),
//   2 × Gift +1 (next draws 1 and misses their turn), 2 × Eclipse. Plus 4 × Rainbow (wild) and
//   4 × Rainbow +2 (wild, next draws 2 and misses their turn).
// - Night colours: moon ☾ (violet), star ✦ (teal), ember ▲ (orange), rose ◆ (pink).
//   Per colour: 1–9 twice, 2 × Howl (everyone else misses a turn: you go again), 2 × Boomerang,
//   2 × Storm +5 (next draws 5 and misses their turn), 2 × Eclipse. Plus 4 × Moonlight (wild) and
//   4 × Supernova (wild, every other player draws 2).
// - Eclipse: the Eclipse card itself turns over and its other face is the new top card (its action
//   does not trigger; if it is a wild, any colour may follow).
// - Last star: when you play down to one card, shout "Last star!" (button). Until the next player
//   acts, anyone can catch you if you didn't: you draw 2.
// - Draw: draw 1 card; if it can be played you may play it right away, otherwise your turn ends.
// House rules (lobby options): rounds, turn timer, hand size, draw until you can play, stacking draw
// cards, Last-star penalty, start on the Night side.
//
// Log entries and errors are language-neutral keys; the UI translates them.

export const DAY_COLORS = ['sun', 'sky', 'leaf', 'berry'];
export const NIGHT_COLORS = ['moon', 'star', 'ember', 'rose'];
export const COLORS = { day: DAY_COLORS, night: NIGHT_COLORS };
export const WILDS = ['rainbow', 'rainbow2', 'moonlight', 'nova'];
export const DRAWS = { gift: 1, rainbow2: 2, storm: 5 }; // cards that make the next player draw
export const ACTIONS = { day: ['nap', 'boom', 'gift', 'eclipse'], night: ['howl', 'boom', 'storm', 'eclipse'] };
export const WILD_OF = { day: ['rainbow', 'rainbow2'], night: ['moonlight', 'nova'] };
const POINTS = { nap: 20, boom: 20, gift: 20, eclipse: 20, howl: 30, storm: 20, rainbow: 40, rainbow2: 50, moonlight: 40, nova: 60 };
export const pointsOf = (f) => (typeof f.v === 'number' ? f.v : POINTS[f.v] ?? 20);
export const isWild = (f) => WILDS.includes(f.v);
export const other = (side) => (side === 'day' ? 'night' : 'day');

export const DEFAULT_OPTIONS = {
  rounds: 3,          // rounds per session (0 = no limit)
  turnTimer: 30,      // seconds per turn (0 = off); on timeout a card is played for you (or you draw)
  handSize: 7,
  drawMode: 'one',    // 'one': draw 1, play it if you can · 'until': keep drawing until you can play
  stack: false,       // a draw card can be answered with another one: the total passes on
  lastStar: 2,        // cards drawn when caught without shouting "Last star!" (0 = off)
  startSide: 'day',   // 'day' | 'night'
};

// Lobby options panel. Labels are i18n keys (games/daynight/text.js).
export const OPTIONS = [
  { key: 'rounds', label: 'o_rounds', choices: [3, 5, 1, 0] },
  { key: 'turnTimer', label: 'o_turnTimer', choices: [30, 20, 60, 0] },
  { key: 'handSize', label: 'o_dnHand', choices: [7, 5, 10] },
  { key: 'drawMode', label: 'o_dnDraw', choices: ['one', 'until'] },
  { key: 'stack', label: 'o_dnStack', choices: [false, true] },
  { key: 'lastStar', label: 'o_dnLastStar', choices: [2, 4, 0] },
  { key: 'startSide', label: 'o_dnStart', choices: ['day', 'night'] },
];

export const ECLIPSE_MS = 2200; // the UI animation; the engine does not wait for it

export function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function faces(side) {
  const out = [];
  for (const c of COLORS[side]) {
    for (let v = 1; v <= 9; v++) out.push({ c, v }, { c, v });
    for (const v of ACTIONS[side]) out.push({ c, v }, { c, v });
  }
  for (const v of WILD_OF[side]) for (let i = 0; i < 4; i++) out.push({ c: null, v });
  return out;
}

// 112 two-sided cards. The pairs are random and so is each card's id, so an id says nothing.
export function newDeck(rng = Math.random) {
  const day = faces('day');
  const night = shuffle(faces('night'), rng);
  return shuffle(day.map((d, i) => ({ day: d, night: night[i] })), rng);
}

export class GameError extends Error {
  constructor(key, args = {}) { super(key); this.key = 'dn_' + key; // i18n keys live in games/daynight/text.js
    this.args = args; this.userError = true; }
}
const err = (key, args) => { throw new GameError(key, args); };

export const face = (s, id) => s.cards[id][s.side];
export const backFace = (s, id) => s.cards[id][other(s.side)];
export const topId = (s) => s.discard[s.discard.length - 1];
export const top = (s) => face(s, topId(s));
const seatOf = (s, pid) => s.players.findIndex((p) => p.id === pid);
const n = (s) => s.players.length;
const step = (s, from, k = 1) => (((from + s.dir * k) % n(s)) + n(s)) % n(s);

// Can this card go on the pile now?
export function playable(s, id) {
  const f = face(s, id);
  if (s.pendingDraw) return DRAWS[f.v] != null && DRAWS[f.v] >= s.pendingDraw.v;
  if (isWild(f)) return true;
  if (s.color == null) return true; // a wild turned up by an Eclipse: anything goes
  if (f.c === s.color) return true;
  return f.v === top(s).v;
}

function setDeadline(s, secs) {
  s.deadline = secs > 0 ? Date.now() + secs * 1000 : null;
  s.deadlineLen = secs > 0 ? secs * 1000 : null;
}

function emptyStats(players) {
  return Object.fromEntries(players.map((p) => [p.id, {
    plays: 0, eclipses: 0, forced: 0, drew: 0, maxHand: 0, caught: 0, catches: 0, wins: 0, wilds: 0, novas: 0,
  }]));
}

// Turn the discard pile (all but the top card) into a new draw pile.
function refill(s, rng) {
  if (s.draw.length || s.discard.length < 2) return;
  const keep = s.discard.pop();
  s.draw = shuffle(s.discard, rng);
  s.discard = [keep];
  s.log.push({ k: 'reshuffle' });
}

function drawCards(s, pid, k, rng = Math.random) {
  const got = [];
  for (let i = 0; i < k; i++) {
    refill(s, rng);
    if (!s.draw.length) break;
    const id = s.draw.pop();
    s.hands[pid].push(id);
    got.push(id);
  }
  const st = s.stats[pid];
  st.drew += got.length;
  st.maxHand = Math.max(st.maxHand, s.hands[pid].length);
  return got;
}

// setup(players, options, rng, prev): prev = previous round's state for the next round of a session
export function setup(players, options = {}, rng = Math.random, prev = null) {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  if (players.length < 2 || players.length > 10) err('needPlayers');
  const round = prev ? prev.round + 1 : 1;
  const cards = newDeck(rng);
  const s = {
    game: 'daynight',
    opts,
    round,
    players: players.map((p) => ({ id: p.id, name: p.name })),
    cards,               // id -> {day, night}
    side: opts.startSide === 'night' ? 'night' : 'day',
    hands: Object.fromEntries(players.map((p) => [p.id, []])),
    draw: shuffle(cards.map((_, i) => i), rng), // top = last
    discard: [],         // top = last
    color: null,         // colour to match (null = any)
    turn: 0,
    dir: 1,
    phase: 'play',       // play → (drawn) → play … → ended
    drawn: null,         // the card just drawn, when it can be played
    pendingDraw: null,   // stacking: {n: total to draw, v: value of the last draw card}
    unsaid: null,        // a player down to one card who didn't shout "Last star!"
    lastPlay: null,      // {no, p, id, face, color, eclipse?}
    plays: 0,
    flips: 0,
    deadline: null,
    deadlineLen: null,
    log: [],
    result: null,
    totals: Object.fromEntries(players.map((p) => [p.id, prev?.totals?.[p.id] ?? 0])),
    stats: prev?.stats ?? emptyStats(players),
    sessionOver: false,
  };
  const first = (round - 1) % players.length; // the lead moves one seat each round
  for (let k = 0; k < opts.handSize; k++) for (let i = 0; i < players.length; i++) s.hands[players[(first + i) % players.length].id].push(s.draw.pop());
  for (const p of players) s.stats[p.id].maxHand = Math.max(s.stats[p.id].maxHand, opts.handSize);
  // the starting card must be a plain number
  for (let guard = 0; guard < 200; guard++) {
    const id = s.draw.pop();
    if (typeof face(s, id).v === 'number') { s.discard.push(id); break; }
    s.draw.splice(Math.floor(rng() * s.draw.length), 0, id);
  }
  s.color = top(s).c;
  s.turn = first;
  s.log.push({ k: 'roundStart', round, side: s.side });
  s.log.push({ k: 'leads', p: s.players[first].id });
  setDeadline(s, opts.turnTimer);
  return s;
}

function startTurn(s, seat) {
  s.turn = seat;
  s.phase = 'play';
  s.drawn = null;
  if (s.log.length > 60) s.log.splice(0, s.log.length - 40);
  setDeadline(s, s.opts.turnTimer);
}

function finishRound(s, winner) {
  const rows = s.players.map((p) => {
    const hand = s.hands[p.id];
    const points = hand.reduce((t, id) => t + pointsOf(face(s, id)), 0);
    s.totals[p.id] = (s.totals[p.id] ?? 0) + points;
    return { id: p.id, name: p.name, left: hand.length, points, grandTotal: s.totals[p.id], hand: hand.map((id) => ({ ...face(s, id) })) };
  });
  rows.sort((a, b) => a.points - b.points || a.left - b.left);
  rows.forEach((r) => { r.place = rows.filter((x) => x.points < r.points).length; });
  s.stats[winner].wins++;
  s.phase = 'ended';
  s.deadline = null;
  s.deadlineLen = null;
  s.unsaid = null;
  s.sessionOver = s.opts.rounds > 0 && s.round >= s.opts.rounds;
  s.result = { winner, rows, sessionOver: s.sessionOver, awards: s.sessionOver ? awards(s) : null };
  s.log.push({ k: 'roundOver', p: winner });
}

// Fun end-of-session awards, from stats.
export function awards(s) {
  const ids = s.players.map((p) => p.id);
  const best = (f, min = 1) => {
    let topP = null; let v = min - 1;
    for (const id of ids) { const x = f(s.stats[id]); if (x > v) { v = x; topP = id; } }
    return topP && v >= min ? { p: topP, v } : null;
  };
  const out = [];
  const add = (k, r) => { if (r) out.push({ k, ...r }); };
  add('aw_eclipse', best((x) => x.eclipses, 2));
  add('aw_storm', best((x) => x.forced, 6));
  add('aw_hoard', best((x) => x.maxHand, 13));
  add('aw_sharp', best((x) => x.catches, 1));
  add('aw_sleepy', best((x) => x.caught, 1));
  add('aw_wild', best((x) => x.wilds, 4));
  return out;
}

// Actions: {type:'play', id, color?, shout?} | {type:'draw'} | {type:'keep'} | {type:'shout'} | {type:'catch'}
export function act(s, pid, a, rng = Math.random) {
  if (!a || typeof a !== 'object') err('unknown');
  if (s.phase === 'ended') err('roundOver');
  const seat = seatOf(s, pid);
  if (seat < 0) err('notPlaying');

  if (a.type === 'shout') {
    if (s.unsaid === pid) { s.unsaid = null; s.log.push({ k: 'shouted', p: pid }); return s; }
    err('noShout');
  }
  if (a.type === 'catch') {
    const t = s.unsaid;
    if (!t || t === pid || s.hands[t].length !== 1) err('noCatch');
    s.unsaid = null;
    const got = drawCards(s, t, s.opts.lastStar, rng);
    s.stats[pid].catches++;
    s.stats[t].caught++;
    s.log.push({ k: 'caught', p: pid, t, n: got.length });
    return s;
  }
  if (s.players[s.turn].id !== pid) err('notYourTurn');
  // the next player acting closes the window to catch someone
  if (s.unsaid && s.unsaid !== pid) s.unsaid = null;

  if (a.type === 'keep') {
    if (s.phase !== 'drawn') err('noDrawn');
    s.log.push({ k: 'kept', p: pid });
    startTurn(s, step(s, seat));
    return s;
  }
  if (a.type === 'draw') {
    if (s.phase !== 'play') err('decideDrawn');
    if (s.pendingDraw) {
      const got = drawCards(s, pid, s.pendingDraw.n, rng);
      s.log.push({ k: 'drewPen', p: pid, n: got.length });
      s.pendingDraw = null;
      startTurn(s, step(s, seat));
      return s;
    }
    let got = [];
    let last = null;
    for (let guard = 0; guard < 120; guard++) {
      const g = drawCards(s, pid, 1, rng);
      if (!g.length) break;
      got.push(...g);
      last = g[0];
      if (s.opts.drawMode !== 'until' || playable(s, last)) break;
    }
    s.log.push({ k: 'drew', p: pid, n: got.length });
    if (last != null && playable(s, last)) {
      s.phase = 'drawn';
      s.drawn = last;
      setDeadline(s, s.opts.turnTimer ? Math.min(s.opts.turnTimer, 15) : 0);
    } else startTurn(s, step(s, seat));
    return s;
  }
  if (a.type !== 'play') err('unknown');
  const id = a.id;
  if (!Number.isInteger(id) || !s.hands[pid].includes(id)) err('dontHave');
  if (s.phase === 'drawn' && id !== s.drawn) err('onlyDrawn');
  if (!playable(s, id)) err(s.pendingDraw ? 'mustStack' : 'noMatch');
  const f = face(s, id);
  let color = f.c;
  if (isWild(f)) {
    if (!COLORS[s.side].includes(a.color)) err('pickColor');
    color = a.color;
  }
  s.hands[pid] = s.hands[pid].filter((x) => x !== id);
  s.discard.push(id);
  s.color = color;
  s.plays++;
  const st = s.stats[pid];
  st.plays++;
  if (isWild(f)) st.wilds++;
  s.lastPlay = { no: s.plays, p: pid, id, face: { ...f }, color };
  s.log.push({ k: 'played', p: pid, f: { ...f }, color: isWild(f) ? color : undefined });
  const left = s.hands[pid].length;
  if (left === 1 && s.opts.lastStar > 0) {
    if (a.shout) s.log.push({ k: 'shouted', p: pid });
    else s.unsaid = pid;
  }

  const N = n(s);
  let next = step(s, seat);
  switch (f.v) {
    case 'nap':
      s.log.push({ k: 'napped', p: s.players[next].id });
      next = step(s, seat, 2);
      break;
    case 'boom':
      s.dir = -s.dir;
      s.log.push({ k: 'reversed' });
      next = N === 2 ? seat : step(s, seat);
      break;
    case 'howl':
      s.log.push({ k: 'howl', p: pid });
      next = seat;
      break;
    case 'gift': case 'rainbow2': case 'storm': {
      const k = DRAWS[f.v];
      if (s.opts.stack) {
        s.pendingDraw = { n: (s.pendingDraw?.n ?? 0) + k, v: k };
        st.forced += k;
      } else {
        const victim = s.players[next].id;
        const got = drawCards(s, victim, k, rng);
        st.forced += got.length;
        s.log.push({ k: 'drewPen', p: victim, n: got.length });
        next = step(s, seat, 2);
      }
      break;
    }
    case 'nova': {
      st.novas++;
      for (const p of s.players) {
        if (p.id === pid) continue;
        const got = drawCards(s, p.id, 2, rng);
        st.forced += got.length;
      }
      s.log.push({ k: 'nova', p: pid });
      break;
    }
    case 'eclipse': {
      s.side = other(s.side);
      s.flips++;
      st.eclipses++;
      const nf = face(s, id);
      s.color = nf.c; // null when the other face is a wild: any colour may follow
      s.lastPlay.eclipse = { side: s.side, face: { ...nf } };
      s.log.push({ k: 'eclipse', p: pid, side: s.side });
      // a stack in progress can't survive the table turning over
      s.pendingDraw = null;
      break;
    }
    default: break;
  }
  if (left === 0) { finishRound(s, pid); return s; }
  startTurn(s, next);
  return s;
}

export function nextRound(s, players, rng = Math.random) {
  if (s.sessionOver) return setup(players ?? s.players, s.opts, rng, null); // rematch
  return setup(players ?? s.players, s.opts, rng, s);
}

export const currentPlayer = (s) => (s.phase === 'ended' ? null : s.players[s.turn].id);
export const pendingPlayers = (s) => (s.phase === 'ended' ? [] : [s.players[s.turn].id]);

// Sort a hand for display: by colour, then numbers, then actions, wilds last.
const ORDER = [...DAY_COLORS, ...NIGHT_COLORS];
const VORDER = ['nap', 'boom', 'gift', 'howl', 'storm', 'eclipse', 'rainbow', 'rainbow2', 'moonlight', 'nova'];
export const faceKey = (f) => (f.c == null ? 1000 : ORDER.indexOf(f.c) * 100) + (typeof f.v === 'number' ? f.v : 20 + VORDER.indexOf(f.v));

export function view(s, pid) {
  const playing = !!s.hands[pid];
  const myTurn = playing && s.phase !== 'ended' && s.players[s.turn].id === pid;
  const hand = playing ? s.hands[pid].map((id) => ({ id, ...face(s, id), ok: myTurn && (s.phase === 'play' || id === s.drawn) && playable(s, id) }))
    .sort((a, b) => faceKey(a) - faceKey(b) || a.id - b.id) : null;
  return {
    game: 'daynight',
    round: s.round,
    you: pid,
    side: s.side,
    players: s.players.map((p, i) => ({
      id: p.id,
      name: p.name,
      cards: s.hands[p.id].length,
      // the other face of their cards points at everyone else: public (sorted, so it says nothing about their hand order)
      backs: p.id === pid ? null : s.hands[p.id].map((id) => ({ ...backFace(s, id) })).sort((a, b) => faceKey(a) - faceKey(b)),
      total: s.totals[p.id] ?? 0,
      turn: s.phase !== 'ended' && i === s.turn,
    })),
    hand,
    top: s.discard.length ? { ...top(s) } : null,
    under: s.discard.slice(-4, -1).map((id) => ({ ...face(s, id) })),
    discardCount: s.discard.length,
    drawCount: s.draw.length,
    drawBack: s.draw.length ? { ...backFace(s, s.draw[s.draw.length - 1]) } : null, // the back of the draw pile
    color: s.color,
    dir: s.dir,
    turn: s.players[s.turn].id,
    phase: s.phase,
    drawn: myTurn && s.phase === 'drawn' ? s.drawn : null,
    pendingDraw: s.pendingDraw ? { ...s.pendingDraw } : null,
    unsaid: s.unsaid,
    lastPlay: s.lastPlay ? JSON.parse(JSON.stringify(s.lastPlay)) : null,
    flips: s.flips,
    deadline: s.deadline,
    deadlineLen: s.deadlineLen,
    log: s.log.slice(-20),
    result: s.phase === 'ended' ? s.result : null,
    opts: s.opts,
  };
}

export const meta = { id: 'daynight', name: 'Day & Night (กลางวัน-กลางคืน)', minPlayers: 2, maxPlayers: 10, art: '🌗' };
