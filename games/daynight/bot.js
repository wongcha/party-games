// Day & Night bots. The host calls botAction(state, pid, level) when a bot is up.
// Bots only use what a player could see: the face of their own cards that points at them, the top
// card, card counts and the other face of everyone else's cards.
import { COLORS, DRAWS, face, backFace, isWild, playable, pointsOf } from './engine.js';

export const LEVELS = {
  easy: { label: 'Easy', emoji: '🐣' },
  medium: { label: 'Medium', emoji: '🦊' },
  hard: { label: 'Hard', emoji: '🐉' },
};

const seatOf = (s, pid) => s.players.findIndex((p) => p.id === pid);
const nextId = (s, pid, k = 1) => {
  const n = s.players.length;
  return s.players[(((seatOf(s, pid) + s.dir * k) % n) + n) % n].id;
};

// The colour I hold most of (ignoring one card I'm about to play).
export function bestColor(s, pid, skip = null, rnd = false) {
  const cols = COLORS[s.side];
  if (rnd) return cols[Math.floor(Math.random() * cols.length)];
  const cnt = Object.fromEntries(cols.map((c) => [c, 0]));
  for (const id of s.hands[pid]) {
    if (id === skip) continue;
    const f = face(s, id);
    if (f.c && cnt[f.c] != null) cnt[f.c] += 1 + (typeof f.v === 'number' ? 0 : 0.5);
  }
  let best = cols[0];
  for (const c of cols) if (cnt[c] > cnt[best] + (Math.random() - 0.5) * 0.01) best = c;
  return best;
}

const forgets = { easy: 0.3, medium: 0.1, hard: 0 };
const catches = { easy: 0.35, medium: 0.8, hard: 1 };

function playCard(s, pid, id, level) {
  const f = face(s, id);
  const a = { type: 'play', id };
  if (isWild(f)) a.color = bestColor(s, pid, id, level === 'easy' && Math.random() < 0.4);
  if (s.hands[pid].length === 2) a.shout = Math.random() >= forgets[level];
  return a;
}

// How good is playing this card now? Higher is better.
function score(s, pid, id, level) {
  const f = face(s, id);
  const hand = s.hands[pid];
  const nxt = nextId(s, pid);
  const threat = Math.max(0, 6 - s.hands[nxt].length); // the fewer cards they have, the more it's worth hurting them
  const leader = Math.min(...s.players.filter((p) => p.id !== pid).map((p) => s.hands[p.id].length));
  let v = pointsOf(f) / 20; // get rid of heavy cards
  if (isWild(f)) v -= hand.length > 2 ? 6 : 0; // keep wilds for when nothing else fits
  if (DRAWS[f.v]) v += 1 + threat * 1.2;
  if (f.v === 'nap' || f.v === 'howl') v += threat * (f.v === 'howl' ? 1.1 : 0.9);
  if (f.v === 'nova') v += leader <= 2 ? 6 : 0;
  if (f.v === 'boom') v += s.players.length > 2 && s.hands[nextId(s, pid, -1)].length > s.hands[nxt].length ? 1.5 : 0;
  // keep the colour I hold most of
  if (f.c && f.c === bestColor(s, pid, id)) v += 0.8;
  if (f.v === 'eclipse' && level === 'hard') {
    // after an Eclipse everyone holds the faces I can see on their backs: is the leader's other side weak?
    const lead = s.players.filter((p) => p.id !== pid).sort((a, b) => s.hands[a.id].length - s.hands[b.id].length)[0];
    const strong = s.hands[lead.id].filter((x) => { const b = backFace(s, x); return isWild(b) || DRAWS[b.v]; }).length;
    v += strong === 0 ? 3 : -strong;
  }
  return v + Math.random() * 0.3;
}

export function botAction(s, pid, level = 'medium') {
  if (s.unsaid && s.unsaid !== pid && s.hands[s.unsaid].length === 1 && Math.random() < catches[level]) return { type: 'catch' };
  if (s.phase === 'drawn') {
    const f = face(s, s.drawn);
    if (level !== 'easy' && isWild(f) && s.hands[pid].length > 4 && Math.random() < 0.6) return { type: 'keep' };
    return playCard(s, pid, s.drawn, level);
  }
  const opts = s.hands[pid].filter((id) => playable(s, id));
  if (!opts.length) return { type: 'draw' };
  if (s.pendingDraw && level === 'easy' && Math.random() < 0.3) return { type: 'draw' };
  if (level === 'easy') {
    const plain = opts.filter((id) => !isWild(face(s, id)));
    const pool = plain.length && Math.random() < 0.7 ? plain : opts;
    return playCard(s, pid, pool[Math.floor(Math.random() * pool.length)], level);
  }
  const ranked = opts.map((id) => ({ id, v: score(s, pid, id, level) - (level === 'medium' ? Math.random() * 1.5 : 0) })).sort((a, b) => b.v - a.v);
  return playCard(s, pid, ranked[0].id, level);
}

// Safe move for timeouts and rejected moves: play something sensible, else draw.
export function fallbackAction(s, pid) {
  if (s.phase === 'drawn') {
    const f = face(s, s.drawn);
    return isWild(f) ? { type: 'keep' } : { type: 'play', id: s.drawn, shout: true };
  }
  const opts = s.hands[pid].filter((id) => playable(s, id));
  const plain = opts.find((id) => !isWild(face(s, id)));
  const id = plain ?? opts[0];
  if (id == null) return { type: 'draw' };
  const a = { type: 'play', id, shout: true };
  if (isWild(face(s, id))) a.color = bestColor(s, pid, id);
  return a;
}

export function delay(s, pid) {
  // a fair moment for whoever forgot to shout "Last star!" to remember
  if (s.unsaid && s.unsaid !== pid) return 1500 + Math.random() * 700;
  if (s.phase === 'drawn') return 800;
  // after an Eclipse give people a moment to watch the table turn over
  if (s.lastPlay?.eclipse && s.lastPlay.no === s.plays) return 2300;
  return 1200;
}
