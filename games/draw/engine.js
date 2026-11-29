// Draw & Guess (วาดภาพทายคำ) rules engine. Pure logic, no DOM: runs in the host's browser and in Node tests.
//
// One-pager
// - Hook: your friend scribbles, everyone shouts (types) guesses; the funnier the drawing, the louder the room.
// - Core loop (5–20 s): guessers type guesses until they get it; the drawer adds one more line.
// - Round loop (~1.5 min per turn): drawer picks 1 of 3 words (15 s) → draws (default 80 s) while letters
//   are revealed as hints → reveal the word and points (6 s).
// - Session loop: everyone draws N times (default 2), then podium + awards + one-tap rematch.
// - 2–12 players (3–8 is best). No bots: a bot cannot draw, and a bot guesser is no fun to watch.
// - Laughs: terrible drawings, wrong guesses everyone can read, "so close!" near misses, the last-second guess.
//
// Scoring (bounded, so nobody runs away with it):
// - Guesser: 50 + up to 200 for speed, plus a first / second / third bonus of 40 / 20 / 10.
// - Drawer: 50 for each player who guesses, +50 if everyone gets it.
//
// Drawing strokes are streamed through engine.live() (small messages relayed by the host to everyone),
// so the full view is only re-sent when something else changes (guesses, hints, phases).
// Times come from clock() (Date.now in the browser, replaceable in tests).
import { WORDS } from './words.js';

let clock = () => Date.now();
export const setClock = (fn) => { clock = fn; };

export const DEFAULT_OPTIONS = {
  dgWords: 'th',   // word list language
  dgRounds: 2,     // times each player draws
  dgTime: 80,      // seconds to draw
  dgHints: true,   // reveal letters as time runs out
};
export const OPTIONS = [
  { key: 'dgWords', label: 'o_dgWords', choices: ['th', 'en'] },
  { key: 'dgRounds', label: 'o_dgRounds', choices: [2, 1, 3, 4] },
  { key: 'dgTime', label: 'o_dgTime', choices: [80, 60, 100, 120] },
  { key: 'dgHints', label: 'o_dgHints', choices: [true, false] },
];

export const CHOOSE_MS = 15000;
export const REVEAL_MS = 6000;
export const COLORS = ['#1e1e1e', '#ffffff', '#868e96', '#e03131', '#f76707', '#fcc419', '#37b24d', '#1c7ed6', '#7048e8', '#e64980', '#8d5524', '#ffc9a8'];
export const SIZES = [4, 10, 22, 44]; // in board units (board is 1000 x 750)
export const W = 1000;
export const H = 750;
const MAX_INK = 60000; // numbers (x and y) per drawing, keeps messages and saves small
const MAX_SEG = 400;
const MAX_GUESS = 40;
const CHAT_KEEP = 40;

const err = (key, args = {}) => { const e = new Error(key); e.key = 'dg_' + key; e.args = args; e.userError = true; throw e; };

export function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Letters as people see them (Thai vowels and tone marks stay on their consonant).
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('th', { granularity: 'grapheme' }) : null;
export const graphemes = (s) => (seg ? Array.from(seg.segment(s), (x) => x.segment) : Array.from(s));

// Compare guesses loosely: case, spaces, punctuation, and Thai sara am typed as two characters.
export function normalize(s) {
  return String(s).normalize('NFC').toLowerCase()
    .replace(/ํา/g, 'ำ')
    .replace(/[\s\-_.,!?'"`~()[\]{}:;/\\|*+=^%$#@&​]/g, '');
}

export function distance(a, b) {
  a = Array.from(a); b = Array.from(b);
  if (Math.abs(a.length - b.length) > 2) return 3;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

const drawerOf = (s) => s.order[s.turnNo % s.order.length];
const player = (s, id) => s.players.find((p) => p.id === id);
export const currentPlayer = (s) => (s.phase === 'ended' ? null : drawerOf(s));
// The host's deadline timer acts for these players when state.deadline passes (see tick()).
export const pendingPlayers = (s) => (s.phase === 'ended' ? [] : [drawerOf(s)]);
// What the host plays when a deadline passes: pick a word, or just advance the clock.
export const fallbackAction = (s) => (s.phase === 'choose' ? { type: 'choose', i: Math.floor(Math.random() * s.choices.length) } : { type: 'tick' });

export function setup(players, options = {}, rng = Math.random) {
  if (players.length < 2 || players.length > 12) err('needPlayers');
  const opts = { ...DEFAULT_OPTIONS, ...options };
  if (!WORDS[opts.dgWords]) opts.dgWords = 'th';
  const s = {
    opts,
    players: players.map((p) => ({ id: p.id, name: p.name, score: 0 })),
    order: shuffle(players.map((p) => p.id), rng),
    turnNo: 0,
    totalTurns: players.length * opts.dgRounds,
    deck: shuffle(WORDS[opts.dgWords].map((_, i) => i), rng),
    turnId: 0,
    phase: 'choose',
    choices: [],
    word: null,
    hints: [], // [{at, pos}] letters revealed over time
    revealed: [],
    startedAt: 0,
    endsAt: 0,
    deadline: null,
    strokes: [],
    guessed: {}, // pid -> {pts, ms, order}
    lastGuess: {},
    chat: [],
    chatNo: 0,
    turnResult: null,
    stats: {}, // pid -> {fastest, drawPts, guesses, close}
    result: null,
  };
  for (const p of s.players) s.stats[p.id] = { fastest: null, drawPts: 0, guesses: 0, close: 0, correct: 0 };
  startTurn(s, rng);
  return s;
}

function addChat(s, entry) {
  s.chat.push({ n: ++s.chatNo, ...entry });
  if (s.chat.length > CHAT_KEEP) s.chat.splice(0, s.chat.length - CHAT_KEEP);
}

function drawWords(s, n, rng) {
  const out = [];
  while (out.length < n) {
    if (!s.deck.length) s.deck = shuffle(WORDS[s.opts.dgWords].map((_, i) => i), rng);
    const w = WORDS[s.opts.dgWords][s.deck.pop()];
    if (!out.includes(w)) out.push(w);
  }
  return out;
}

function startTurn(s, rng = Math.random) {
  s.turnId++;
  s.phase = 'choose';
  s.choices = drawWords(s, 3, rng);
  s.word = null;
  s.hints = [];
  s.revealed = [];
  s.strokes = [];
  s.guessed = {};
  s.lastGuess = {};
  s.turnResult = null;
  s.deadline = clock() + CHOOSE_MS;
  s.endsAt = s.deadline;
  addChat(s, { k: 'choosing', p: drawerOf(s) });
}

function beginDrawing(s, word, rng = Math.random) {
  const now = clock();
  const ms = s.opts.dgTime * 1000;
  s.phase = 'draw';
  s.word = word;
  s.choices = [];
  s.startedAt = now;
  s.endsAt = now + ms;
  const g = graphemes(word);
  const open = shuffle(g.map((_, i) => i).filter((i) => g[i].trim()), rng);
  // 1 hint for short words, up to 3 for long ones; never reveal the whole word
  const n = s.opts.dgHints ? Math.min(3, Math.max(open.length >= 3 ? 1 : 0, Math.floor(open.length / 3))) : 0;
  const at = [[], [0.5], [0.45, 0.7], [0.4, 0.6, 0.8]][n];
  s.hints = open.slice(0, n).map((pos, i) => ({ at: now + Math.round(ms * at[i]), pos }));
  setDeadline(s);
}

function setDeadline(s) {
  if (s.phase === 'draw') {
    const next = s.hints.filter((h) => !s.revealed.includes(h.pos)).map((h) => h.at);
    s.deadline = Math.min(s.endsAt, ...next);
  }
}

function guessers(s) {
  return s.players.filter((p) => p.id !== drawerOf(s)).map((p) => p.id);
}

function endTurn(s, why) {
  const drawer = drawerOf(s);
  const n = Object.keys(s.guessed).length;
  const all = n > 0 && n === guessers(s).length;
  let drawPts = n * 50 + (all ? 50 : 0);
  player(s, drawer).score += drawPts;
  s.stats[drawer].drawPts += drawPts;
  const gains = { [drawer]: drawPts };
  for (const [pid, g] of Object.entries(s.guessed)) gains[pid] = g.pts;
  s.turnResult = { word: s.word, drawer, why, gains, all };
  s.phase = 'reveal';
  s.deadline = clock() + REVEAL_MS;
  s.endsAt = s.deadline;
  addChat(s, { k: 'wordWas', word: s.word, why });
}

function finish(s) {
  s.phase = 'ended';
  s.deadline = null;
  const rows = s.players.map((p) => ({ id: p.id, name: p.name, score: p.score })).sort((a, b) => b.score - a.score);
  const awards = [];
  const best = (key, cmp) => {
    let top = null;
    for (const p of s.players) {
      const v = s.stats[p.id][key];
      if (v == null || v === 0) continue;
      if (!top || cmp(v, top.v)) top = { p: p.id, v };
    }
    return top;
  };
  const fast = best('fastest', (a, b) => a < b);
  if (fast) awards.push({ k: 'aw_fast', ...fast, v: Math.round(fast.v / 100) / 10 });
  const art = best('drawPts', (a, b) => a > b);
  if (art) awards.push({ k: 'aw_artist', ...art });
  const close = best('close', (a, b) => a > b);
  if (close) awards.push({ k: 'aw_close', ...close });
  const chat = best('guesses', (a, b) => a > b);
  if (chat && chat.v >= 5) awards.push({ k: 'aw_guesses', ...chat });
  s.result = { rows, awards };
}

// Advance timers: choose timeout, hints, end of drawing, end of reveal. Safe to call any time.
function tick(s, rng = Math.random) {
  const now = clock();
  if (s.phase === 'choose' && now >= s.deadline) beginDrawing(s, s.choices[Math.floor(rng() * s.choices.length)], rng);
  if (s.phase === 'draw') {
    for (const h of s.hints) if (now >= h.at && !s.revealed.includes(h.pos)) s.revealed.push(h.pos);
    if (now >= s.endsAt) endTurn(s, 'time');
    else setDeadline(s);
  }
  if (s.phase === 'reveal' && now >= s.deadline) {
    s.turnNo++;
    if (s.turnNo >= s.totalTurns) finish(s);
    else startTurn(s, rng);
  }
}

export function act(s, pid, a, rng = Math.random) {
  if (!a || typeof a !== 'object') err('unknown');
  if (a.type === 'tick') { tick(s, rng); return; }
  if (s.phase === 'ended') err('gameOver');
  const me = player(s, pid);
  const drawer = drawerOf(s);
  switch (a.type) {
    case 'choose': {
      if (s.phase !== 'choose') err('notChoosing');
      if (pid !== drawer) err('notDrawer');
      const w = s.choices[a.i];
      if (!Number.isInteger(a.i) || !w) err('unknown');
      beginDrawing(s, w, rng);
      return;
    }
    case 'giveUp': {
      if (pid !== drawer || s.phase !== 'draw') err('notDrawer');
      endTurn(s, 'gaveUp');
      return;
    }
    case 'guess': {
      const text = String(a.text ?? '').trim().slice(0, MAX_GUESS);
      if (!text) return;
      if (!me) err('watching');
      const now = clock();
      if (now - (s.lastGuess[pid] ?? 0) < 350) err('slowDown');
      s.lastGuess[pid] = now;
      // outside drawing, or the drawer / people who already guessed: chat (secret while drawing)
      if (s.phase !== 'draw') { addChat(s, { k: 'chat', p: pid, text }); return; }
      if (pid === drawer || s.guessed[pid]) {
        addChat(s, { k: 'chat', p: pid, text, secret: true });
        return;
      }
      tick(s, rng);
      if (s.phase !== 'draw') return; // time ran out just now
      s.stats[pid].guesses++;
      const g = normalize(text);
      const w = normalize(s.word);
      if (g === w) {
        const order = Object.keys(s.guessed).length;
        const ms = s.opts.dgTime * 1000;
        const left = Math.max(0, s.endsAt - now) / ms;
        const pts = 50 + Math.round((200 * left) / 5) * 5 + ([40, 20, 10][order] ?? 0);
        const took = now - s.startedAt;
        s.guessed[pid] = { pts, ms: took, order };
        me.score += pts;
        const st = s.stats[pid];
        st.correct++;
        if (st.fastest == null || took < st.fastest) st.fastest = took;
        addChat(s, { k: 'correct', p: pid, pts });
        if (Object.keys(s.guessed).length >= guessers(s).length) endTurn(s, 'all');
        return;
      }
      const close = w.length >= 3 && distance(g, w) <= (w.length >= 8 ? 2 : 1);
      if (close) s.stats[pid].close++;
      addChat(s, { k: 'guess', p: pid, text, close });
      return;
    }
    default:
      err('unknown');
  }
}

// Streamed drawing: {turn, op:'seg', i, c, w, p:[x,y,...]} | {turn, op:'undo'} | {turn, op:'clear'}.
// Changes the state and returns what to relay to everyone, or null to drop it.
export function live(s, pid, d) {
  if (!d || s.phase !== 'draw' || pid !== drawerOf(s) || d.turn !== s.turnId) return null;
  if (d.op === 'undo') { s.strokes.pop(); return { turn: s.turnId, op: 'undo', len: s.strokes.length }; }
  if (d.op === 'clear') { s.strokes = []; return { turn: s.turnId, op: 'clear' }; }
  if (d.op !== 'seg') return null;
  const { i, c, w, p } = d;
  if (!Number.isInteger(i) || i < 0 || !Number.isInteger(c) || !COLORS[c] || !Number.isInteger(w) || !SIZES[w]) return null;
  if (!Array.isArray(p) || p.length < 2 || p.length > MAX_SEG || p.length % 2) return null;
  for (let k = 0; k < p.length; k++) {
    const v = p[k];
    if (!Number.isInteger(v) || v < 0 || v > (k % 2 ? H : W)) return null;
  }
  const ink = s.strokes.reduce((n, st) => n + st.p.length, 0);
  if (ink + p.length > MAX_INK) return null;
  let at;
  if (i < s.strokes.length - 1) return null;
  if (i === s.strokes.length - 1 && d.n > 0) { at = i; s.strokes[i].p.push(...p); }
  else { at = s.strokes.length; s.strokes.push({ c, w, p: p.slice() }); }
  return { turn: s.turnId, op: 'seg', i: at, c, w, p };
}

export function view(s, pid) {
  const drawer = drawerOf(s);
  const playing = !!player(s, pid);
  const knows = pid === drawer || !!s.guessed[pid] || s.phase === 'reveal' || s.phase === 'ended';
  const g = s.word ? graphemes(s.word) : [];
  return {
    phase: s.phase,
    turnId: s.turnId,
    turnNo: s.turnNo,
    totalTurns: s.totalTurns,
    round: Math.floor(s.turnNo / s.order.length) + 1,
    rounds: s.opts.dgRounds,
    opts: s.opts,
    drawer,
    order: s.order,
    players: s.players.map((p) => ({ id: p.id, name: p.name, score: p.score, guessed: !!s.guessed[p.id], order: s.guessed[p.id]?.order })),
    choices: pid === drawer && s.phase === 'choose' ? s.choices : null,
    word: knows && s.word ? s.word : null,
    mask: s.phase === 'draw' ? g.map((ch, i) => (!ch.trim() ? ' ' : s.revealed.includes(i) ? ch : null)) : null,
    endsAt: s.endsAt,
    deadline: s.deadline,
    strokes: s.phase === 'choose' ? [] : s.strokes,
    chat: s.chat.filter((m) => !m.secret || knows)
      .map((m) => (m.k === 'guess' && m.p !== pid ? { ...m, close: false } : m)),
    turnResult: s.turnResult,
    result: s.result,
    playing,
  };
}

export function nextRound(s) {
  return setup(s.players.map((p) => ({ id: p.id, name: p.name })), s.opts);
}

export const meta = { id: 'draw', name: 'Draw & Guess (วาดภาพทายคำ)', minPlayers: 2, maxPlayers: 12, art: '🎨' };
