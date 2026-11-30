// Palace Plot (ชิงบัลลังก์) rules engine. Pure logic, no DOM: runs in the host's browser and in Node tests.
//
// One-pager
// - Hook: you secretly hold two allies at the old Siamese court. Claim to be anyone you like to grab
//   cowrie shells, rob, curse and stage a revolt. Lie well, call out liars, be the last one at court.
// - Core loop (5–15 s): on your turn pick one action (some need a role you may not have) → everyone
//   else can challenge the claim, and the target can block it by claiming a role of their own.
// - The reveal is the show: a challenge flips a card with a drumroll and a LIAR / TRUE stamp; the loser
//   turns one of their allies face up. Lose both and you are exiled (a ghost who bets on the winner).
// - Round loop (3–6 min): the last player with an ally left wins.
// - Session loop: N rounds (default 3), points by how long you lasted, podium + awards, one-tap rematch.
// - 3–8 players (4–6 is best). Bots fill seats.
// - Laughs and tension: a bluffed Monk that saves your last ally, a wrong challenge that costs the
//   challenger their own ally, the robbed player robbing back.
//
// Rules (an original design in the hidden-role bluffing genre):
// - Deck: five roles, 3 copies each (4 copies with 7–8 players). Everyone gets 2 face-down allies and
//   2 shells (เบี้ย). Leftover cards form the court deck.
// - Actions anyone may take: Farm (+1), Pray at the temple (pay 1, swap one ally with the deck),
//   Revolt (pay 7: a player loses an ally; can't be stopped; you must revolt with 10+ shells).
// - Role actions (claim the role; anyone may challenge):
//     Merchant 🧺  Trade: +3 shells.
//     Guard 🛡️    Patrol: +1 shell and secretly look at one of a player's allies. Blocks Rob.
//     Bandit 🗡️   Rob: take 2 shells from a player.
//     Shaman 🔮   Curse: pay 3, a player loses an ally.
//     Monk 🙏     Alms: +1 shell, and 1 from every player richer than you (at most 3). Blocks Curse.
// - Blocks: the target of Rob may claim Guard, the target of Curse may claim Monk. Anyone may
//   challenge a block.
// - Challenge: the claimant shows the role or admits they can't. Wrong side loses an ally. A true
//   card is shuffled back into the deck and replaced. A caught action is cancelled and its cost refunded.
//
// Log entries and errors are language-neutral keys; the UI translates them.

export const ROLES = ['merchant', 'guard', 'bandit', 'shaman', 'monk'];

// What each action needs. role = the role you claim; blockBy = role the target may claim to block.
export const ACTIONS = {
  farm: { cost: 0 },
  pray: { cost: 1 },
  revolt: { cost: 7, target: true },
  trade: { role: 'merchant', cost: 0 },
  patrol: { role: 'guard', cost: 0, target: true },
  rob: { role: 'bandit', cost: 0, target: true, blockBy: 'guard' },
  curse: { role: 'shaman', cost: 3, target: true, blockBy: 'monk' },
  alms: { role: 'monk', cost: 0 },
};
export const ACTION_ORDER = ['farm', 'trade', 'alms', 'patrol', 'rob', 'curse', 'pray', 'revolt'];
export const MUST_REVOLT = 10;
export const ALMS_MAX = 3;

export const DEFAULT_OPTIONS = {
  rounds: 3,          // rounds per session (0 = no limit)
  turnTimer: 30,      // seconds per turn (0 = off); on timeout you Farm (or Revolt with 10+)
  ppRespond: 8,       // seconds to challenge / block after a claim
  ppShells: 2,        // shells at the start
  ppBets: true,       // exiled players bet on the winner for +1 point
};

// Lobby options panel. Labels are i18n keys (games/plot/text.js).
export const OPTIONS = [
  { key: 'rounds', label: 'o_rounds', choices: [3, 5, 1, 0] },
  { key: 'turnTimer', label: 'o_turnTimer', choices: [30, 20, 60, 0] },
  { key: 'ppRespond', label: 'o_ppRespond', choices: [8, 5, 12, 20] },
  { key: 'ppShells', label: 'o_ppShells', choices: [2, 1, 3, 5] },
  { key: 'ppBets', label: 'o_ppBets', choices: [true, false] },
];

export const REVEAL_MS = 3600; // how long everyone watches a challenge reveal

export function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const copiesFor = (n) => (n >= 7 ? 4 : 3);
export function newDeck(n) {
  const d = [];
  for (const r of ROLES) for (let i = 0; i < copiesFor(n); i++) d.push(r);
  return d;
}

export class GameError extends Error {
  constructor(key, args = {}) { super(key); this.key = 'pp_' + key; // i18n keys live in games/plot/text.js
    this.args = args; this.userError = true; }
}
const err = (key, args) => { throw new GameError(key, args); };

const seatOf = (s, pid) => s.players.findIndex((p) => p.id === pid);
export const hidden = (s, pid) => s.allies[pid].filter((a) => !a.up);
export const alive = (s, pid) => hidden(s, pid).length > 0;
export const aliveIds = (s) => s.players.map((p) => p.id).filter((id) => alive(s, id));
export const holds = (s, pid, role) => hidden(s, pid).some((a) => a.role === role);

function setDeadline(s, secs) {
  s.deadline = secs > 0 ? Date.now() + secs * 1000 : null;
  s.deadlineLen = secs > 0 ? secs * 1000 : null;
}

function emptyStats(players) {
  return Object.fromEntries(players.map((p) => [p.id, {
    claims: 0, bluffs: 0, caught: 0, goodCh: 0, badCh: 0, stolen: 0, exiled: 0, bets: 0, wins: 0, blocks: 0,
  }]));
}

// setup(players, options, rng, prev): prev = previous round's state for the next round of a session
export function setup(players, options = {}, rng = Math.random, prev = null) {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  if (players.length < 3 || players.length > 8) err('needPlayers');
  const n = players.length;
  const round = prev ? prev.round + 1 : 1;
  const deck = shuffle(newDeck(n), rng);
  const allies = Object.fromEntries(players.map((p) => [p.id, [{ role: deck.pop(), up: false }, { role: deck.pop(), up: false }]]));
  const first = (round - 1) % n; // the first player moves one seat each round
  const s = {
    game: 'plot',
    opts,
    round,
    players: players.map((p) => ({ id: p.id, name: p.name })),
    allies,
    shells: Object.fromEntries(players.map((p) => [p.id, opts.ppShells])),
    deck,
    turn: first,
    phase: 'action',   // action → respond → (reveal → lose) → blockRespond → … → action … → ended
    act: null,         // the action in progress: {p, type, target, role, cost}
    block: null,       // a block in progress: {p, role}
    blockOnly: false,  // respond phase after a failed challenge: only the target may still block
    responded: {},     // pid -> true when they let it go
    reveal: null,      // last challenge, public: {no, claimant, challenger, role, truth, loser, kind}
    reveals: 0,
    lose: null,        // {p, then} someone must turn an ally face up
    peeks: Object.fromEntries(players.map((p) => [p.id, []])), // private: what Guards saw
    claims: Object.fromEntries(players.map((p) => [p.id, []])), // public: roles claimed this round
    out: [],           // exile order
    bets: {},          // ghost pid -> pid they bet on
    deadline: null,
    deadlineLen: null,
    log: [],
    result: null,
    totals: Object.fromEntries(players.map((p) => [p.id, prev?.totals?.[p.id] ?? 0])),
    stats: prev?.stats ?? emptyStats(players),
    sessionOver: false,
  };
  s.log.push({ k: 'roundStart', round });
  s.log.push({ k: 'first', p: s.players[first].id });
  setDeadline(s, opts.turnTimer);
  return s;
}

// ---------- flow helpers ----------
function nextSeat(s, from) {
  const n = s.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    if (alive(s, s.players[i].id)) return i;
  }
  return from;
}

function endTurn(s) {
  s.act = null; s.block = null; s.blockOnly = false; s.responded = {}; s.lose = null;
  if (aliveIds(s).length <= 1) { finishRound(s); return; }
  s.turn = nextSeat(s, s.turn);
  s.phase = 'action';
  setDeadline(s, s.opts.turnTimer);
}

function finishRound(s) {
  const winner = aliveIds(s)[0];
  const n = s.players.length;
  // places: winner first, then the last exiled, and so on
  const order = [winner, ...s.out.slice().reverse()].filter(Boolean);
  const rows = order.map((id, place) => {
    const bet = s.opts.ppBets && s.bets[id] === winner ? 1 : 0;
    const points = n - 1 - place + (place === 0 ? 2 : 0) + bet;
    s.totals[id] = (s.totals[id] ?? 0) + points;
    if (bet) s.stats[id].bets++;
    return { id, name: s.players.find((p) => p.id === id).name, place, points, bet: !!bet, grandTotal: s.totals[id] };
  });
  s.stats[winner].wins++;
  s.phase = 'ended';
  s.act = null; s.block = null; s.lose = null; s.responded = {};
  s.deadline = null; s.deadlineLen = null;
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
  add('aw_liar', best((x) => x.bluffs - x.caught, 2));
  add('aw_detective', best((x) => x.goodCh, 1));
  add('aw_paranoid', best((x) => x.badCh, 2));
  add('aw_bandit', best((x) => x.stolen, 4));
  add('aw_feared', best((x) => x.exiled, 2));
  add('aw_wall', best((x) => x.blocks, 2));
  add('aw_oracle', best((x) => x.bets, 1));
  add('aw_honest', best((x) => (x.claims >= 4 ? Math.round(100 * (1 - x.bluffs / x.claims)) : 0), 80));
  return out;
}

// Turn one of pid's allies face up; exile them when none are left.
function loseAlly(s, pid, i) {
  const h = s.allies[pid];
  const idx = i != null && h[i] && !h[i].up ? i : h.findIndex((a) => !a.up);
  if (idx < 0) return;
  h[idx].up = true;
  s.log.push({ k: 'lost', p: pid, r: h[idx].role });
  if (!alive(s, pid)) {
    s.out.push(pid);
    s.shells[pid] = 0;
    s.log.push({ k: 'exiled', p: pid });
    const by = s.lose?.by;
    if (by && by !== pid) s.stats[by].exiled++;
  }
}

// Someone must lose an ally, then `then` happens. With a single ally left there is no choice.
function startLose(s, pid, then, why, by) {
  if (!alive(s, pid)) { cont(s, then); return; }
  s.lose = { p: pid, then, why, by };
  if (hidden(s, pid).length === 1) { loseAlly(s, pid); s.lose = null; cont(s, then); return; }
  s.phase = 'lose';
  s.responded = {};
  setDeadline(s, s.opts.turnTimer);
}

// After a challenge or loss: what happens next.
function cont(s, then) {
  if (aliveIds(s).length <= 1) { finishRound(s); return; }
  if (then === 'end') { endTurn(s); return; }
  if (then === 'resolve') { resolveAction(s); return; }
  if (then === 'blockOpen') {
    // the claim held up; the target may still block (if they can and are still at court)
    const a = s.act;
    const spec = ACTIONS[a.type];
    if (spec.blockBy && a.target && alive(s, a.target) && alive(s, a.p)) {
      s.phase = 'respond'; s.blockOnly = true; s.responded = {};
      setDeadline(s, s.opts.ppRespond);
      return;
    }
    resolveAction(s);
  }
}

// Swap a truthfully shown card for a fresh one from the deck.
function replaceCard(s, pid, role) {
  const h = s.allies[pid];
  const i = h.findIndex((a) => !a.up && a.role === role);
  s.deck.push(role);
  s.deck = shuffle(s.deck);
  h[i] = { role: s.deck.pop(), up: false };
  // anything a Guard saw of this player may be stale now
  for (const id in s.peeks) s.peeks[id] = s.peeks[id].filter((x) => x.p !== pid);
}

function resolveAction(s) {
  const a = s.act;
  const sh = s.shells;
  const st = s.stats[a.p];
  switch (a.type) {
    case 'farm': sh[a.p] += 1; break;
    case 'trade': sh[a.p] += 3; break;
    case 'alms': {
      // +1 from the bank, and 1 from every richer player (at most ALMS_MAX in all)
      let got = 1;
      const n = s.players.length;
      const mine = sh[a.p];
      for (let k = 1; k < n && got < ALMS_MAX; k++) {
        const id = s.players[(seatOf(s, a.p) + k) % n].id;
        if (!alive(s, id) || sh[id] <= mine) continue;
        sh[id]--; got++; st.stolen++;
      }
      sh[a.p] += got;
      s.log.push({ k: 'almsGot', p: a.p, n: got });
      break;
    }
    case 'rob': {
      const got = Math.min(2, sh[a.target]);
      sh[a.target] -= got; sh[a.p] += got;
      st.stolen += got;
      s.log.push({ k: 'robbed', p: a.p, t: a.target, n: got });
      break;
    }
    case 'patrol': {
      sh[a.p] += 1;
      const h = s.allies[a.target].map((x, i) => [x, i]).filter(([x]) => !x.up);
      if (h.length) {
        const [card, i] = h[Math.floor(Math.random() * h.length)];
        s.peeks[a.p] = s.peeks[a.p].filter((x) => !(x.p === a.target && x.i === i));
        s.peeks[a.p].push({ p: a.target, i, role: card.role, at: s.log.length });
        if (s.peeks[a.p].length > 6) s.peeks[a.p].shift();
      }
      break;
    }
    case 'curse': case 'revolt':
      s.log.push({ k: 'hit', p: a.p, t: a.target, a: a.type });
      startLose(s, a.target, 'end', 'action', a.p);
      return;
    case 'pray': {
      const h = s.allies[a.p];
      const old = h[a.i].role;
      s.deck.push(old);
      s.deck = shuffle(s.deck);
      h[a.i] = { role: s.deck.pop(), up: false };
      for (const id in s.peeks) s.peeks[id] = s.peeks[id].filter((x) => x.p !== a.p);
      break;
    }
  }
  endTurn(s);
}

// A challenge on the action (kind 'action') or on the block (kind 'block').
function challenge(s, by, kind) {
  const claimant = kind === 'block' ? s.block.p : s.act.p;
  const role = kind === 'block' ? s.block.role : ACTIONS[s.act.type].role;
  const truth = holds(s, claimant, role);
  const loser = truth ? by : claimant;
  s.stats[by][truth ? 'badCh' : 'goodCh']++;
  if (!truth) s.stats[claimant].caught++;
  s.reveals++;
  s.reveal = { no: s.reveals, kind, claimant, challenger: by, role, truth, loser, act: s.act.type };
  s.log.push({ k: truth ? 'chFail' : 'chWin', p: by, c: claimant, r: role });
  if (truth) replaceCard(s, claimant, role);
  // what happens once the loser has lost an ally
  let then;
  if (kind === 'action') {
    if (truth) then = 'blockOpen';
    else { s.shells[s.act.p] += s.act.cost; then = 'end'; } // caught: cancelled, cost refunded
  } else then = truth ? 'end' : 'resolve'; // block held → action stopped; block was a lie → action goes ahead
  s.reveal.then = then;
  s.phase = 'reveal';
  s.responded = {};
  s.deadline = Date.now() + REVEAL_MS;
  s.deadlineLen = REVEAL_MS;
}

// Who may respond right now, and how.
function canChallenge(s, pid) {
  if (s.phase === 'respond') return !s.blockOnly && !!ACTIONS[s.act.type].role && pid !== s.act.p;
  if (s.phase === 'blockRespond') return pid !== s.block.p;
  return false;
}
export function canBlock(s, pid) {
  if (s.phase !== 'respond') return false;
  const spec = ACTIONS[s.act.type];
  return !!spec.blockBy && s.act.target === pid;
}

// Actions: {type:'farm'|'trade'|'alms'} | {type:'patrol'|'rob'|'curse'|'revolt', target} | {type:'pray', i}
//   | {type:'challenge'} | {type:'block'} | {type:'allow'} | {type:'lose', i} | {type:'next'} | {type:'bet', on}
export function act(s, pid, a) {
  if (!a || typeof a !== 'object') err('unknown');
  if (s.phase === 'ended') err('roundOver');
  if (seatOf(s, pid) < 0) err('notPlaying');

  if (a.type === 'bet') {
    if (!s.opts.ppBets) err('unknown');
    if (alive(s, pid)) err('notGhost');
    if (s.bets[pid]) err('already');
    if (!alive(s, a.on)) err('badTarget');
    s.bets[pid] = a.on;
    s.log.push({ k: 'bet', p: pid });
    return s;
  }
  if (!alive(s, pid)) err('exiledYou');

  if (a.type === 'next') {
    if (s.phase !== 'reveal') err('noReveal');
    if (s.deadline && Date.now() < s.deadline - 400) err('waitReveal'); // nobody cuts the reveal short
    const r = s.reveal;
    s.reveal = { ...r, done: true };
    const why = r.kind === 'block' ? (r.truth ? 'badChBlock' : 'caughtBlock') : (r.truth ? 'badCh' : 'caught');
    startLose(s, r.loser, r.then, why, r.truth ? r.claimant : r.challenger);
    return s;
  }
  if (a.type === 'lose') {
    if (s.phase !== 'lose' || s.lose.p !== pid) err('notLosing');
    const i = a.i;
    if (!Number.isInteger(i) || !s.allies[pid][i] || s.allies[pid][i].up) err('badCard');
    const then = s.lose.then;
    loseAlly(s, pid, i);
    s.lose = null;
    cont(s, then);
    return s;
  }
  if (a.type === 'challenge' || a.type === 'block' || a.type === 'allow') {
    if (s.phase !== 'respond' && s.phase !== 'blockRespond') err('nothingToAnswer');
    if (!pendingPlayers(s).includes(pid)) err(s.responded[pid] ? 'already' : 'notYours');
    if (a.type === 'challenge') {
      if (!canChallenge(s, pid)) err('cantChallenge');
      challenge(s, pid, s.phase === 'blockRespond' ? 'block' : 'action');
      return s;
    }
    if (a.type === 'block') {
      if (!canBlock(s, pid)) err('cantBlock');
      const role = ACTIONS[s.act.type].blockBy;
      s.block = { p: pid, role };
      claim(s, pid, role);
      s.stats[pid].blocks++;
      s.log.push({ k: 'block', p: pid, r: role, a: s.act.type });
      s.phase = 'blockRespond';
      s.responded = {};
      setDeadline(s, s.opts.ppRespond);
      return s;
    }
    s.responded[pid] = true;
    if (pendingPlayers(s).length === 0) {
      if (s.phase === 'blockRespond') { s.log.push({ k: 'blocked', p: s.block.p, a: s.act.type }); endTurn(s); }
      else resolveAction(s);
    }
    return s;
  }

  // a new action on your turn
  if (s.phase !== 'action') err('waitAnswer');
  if (s.players[s.turn].id !== pid) err('notYourTurn');
  const spec = ACTIONS[a.type];
  if (!spec) err('unknown');
  if (s.shells[pid] >= MUST_REVOLT && a.type !== 'revolt') err('mustRevolt', { n: MUST_REVOLT });
  if (s.shells[pid] < spec.cost) err('noShells', { n: spec.cost });
  let target = null;
  if (spec.target) {
    target = a.target;
    if (target === pid || seatOf(s, target) < 0 || !alive(s, target)) err('badTarget');
  }
  let i = null;
  if (a.type === 'pray') {
    i = a.i;
    if (!Number.isInteger(i) || !s.allies[pid][i] || s.allies[pid][i].up) err('badCard');
  }
  s.shells[pid] -= spec.cost;
  s.act = { p: pid, type: a.type, target, role: spec.role ?? null, cost: spec.cost, i };
  s.block = null; s.blockOnly = false; s.reveal = s.reveal ? { ...s.reveal, done: true } : null;
  if (spec.role) claim(s, pid, spec.role);
  s.log.push({ k: 'act', p: pid, a: a.type, t: target });
  if (!spec.role && !spec.blockBy) { resolveAction(s); return s; }
  s.phase = 'respond';
  s.responded = {};
  setDeadline(s, s.opts.ppRespond);
  return s;
}

function claim(s, pid, role) {
  const st = s.stats[pid];
  st.claims++;
  if (!holds(s, pid, role)) st.bluffs++;
  s.claims[pid] = [...s.claims[pid].filter((r) => r !== role), role].slice(-3);
}

export function nextRound(s, players, rng = Math.random) {
  if (s.sessionOver) return setup(players ?? s.players, s.opts, rng, null); // rematch
  return setup(players ?? s.players, s.opts, rng, s);
}

// Who the host is waiting on (bots and timers use this).
export function pendingPlayers(s) {
  const live = aliveIds(s);
  switch (s.phase) {
    case 'action': return [s.players[s.turn].id];
    case 'respond':
      if (s.blockOnly) return [s.act.target].filter((id) => live.includes(id) && !s.responded[id]);
      return live.filter((id) => id !== s.act.p && !s.responded[id]);
    case 'blockRespond': return live.filter((id) => id !== s.block.p && !s.responded[id]);
    case 'reveal': return [s.reveal.loser];
    case 'lose': return [s.lose.p];
    default: return [];
  }
}

export const currentPlayer = (s) => (s.phase === 'action' ? s.players[s.turn].id : null);

// Safe move for timeouts: Farm (or Revolt the richest rival with 10+), let claims go, lose the first ally.
export function fallbackAction(s, pid) {
  if (s.phase === 'respond' || s.phase === 'blockRespond') return { type: 'allow' };
  if (s.phase === 'reveal') return { type: 'next' };
  if (s.phase === 'lose') return { type: 'lose', i: s.allies[pid].findIndex((a) => !a.up) };
  if (s.shells[pid] >= MUST_REVOLT) {
    const t = aliveIds(s).filter((id) => id !== pid).sort((a, b) => s.shells[b] - s.shells[a])[0];
    return { type: 'revolt', target: t };
  }
  return { type: 'farm' };
}

export function view(s, pid) {
  const playing = !!s.allies[pid];
  return {
    game: 'plot',
    round: s.round,
    you: pid,
    players: s.players.map((p, i) => ({
      id: p.id,
      name: p.name,
      shells: s.shells[p.id],
      total: s.totals[p.id] ?? 0,
      // face-down allies stay secret, except to their owner
      allies: s.allies[p.id].map((a) => (a.up || p.id === pid ? { role: a.role, up: a.up } : { role: null, up: false })),
      alive: alive(s, p.id),
      turn: s.phase === 'action' && i === s.turn,
      responded: !!s.responded[p.id],
      claims: s.claims[p.id].slice(),
      bet: s.phase === 'ended' ? s.bets[p.id] ?? null : !!s.bets[p.id],
    })),
    playing,
    turn: s.players[s.turn].id,
    phase: s.phase,
    act: s.act ? { p: s.act.p, type: s.act.type, target: s.act.target, role: s.act.role, cost: s.act.cost } : null,
    block: s.block ? { ...s.block } : null,
    blockOnly: s.blockOnly,
    waitingOn: pendingPlayers(s),
    canChallenge: playing && pendingPlayers(s).includes(pid) && canChallenge(s, pid),
    canBlock: playing && pendingPlayers(s).includes(pid) && canBlock(s, pid),
    reveal: s.reveal ? { ...s.reveal } : null,
    lose: s.lose ? { p: s.lose.p, why: s.lose.why } : null,
    peeks: playing ? s.peeks[pid].slice() : [],
    myBet: s.bets[pid] ?? null,
    deck: s.deck.length,
    out: s.out.slice(),
    deadline: s.deadline,
    deadlineLen: s.deadlineLen,
    log: s.log.slice(-20),
    result: s.phase === 'ended' ? s.result : null,
    opts: s.opts,
  };
}

export const meta = { id: 'plot', name: 'Palace Plot (ชิงบัลลังก์)', minPlayers: 3, maxPlayers: 8, art: '👑' };
