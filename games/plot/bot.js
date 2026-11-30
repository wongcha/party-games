// Palace Plot bots. The host calls botAction(state, pid, level) for each bot it is waiting on.
// Bots only use what a player could know: their own allies, face-up cards, what their Guard saw,
// and the public claims.
import { ROLES, ACTIONS, MUST_REVOLT, copiesFor, hidden, aliveIds, holds, fallbackAction as safe } from './engine.js';

export const LEVELS = {
  easy: { label: 'Easy', emoji: '🐣' },
  medium: { label: 'Medium', emoji: '🦊' },
  hard: { label: 'Hard', emoji: '🐉' },
};

const VALUE = { shaman: 5, merchant: 4.6, monk: 4.2, bandit: 3.2, guard: 2.8 };
const BLUFF = { easy: 0.12, medium: 0.25, hard: 0.22 }; // how often a bot plays a role it lacks

// log-space helpers: P(a hand of h unknown cards holds none of K copies, drawn from U unknown cards)
const lc = (n, k) => { if (k < 0 || k > n) return -Infinity; let v = 0; for (let i = 1; i <= k; i++) v += Math.log((n - k + i) / i); return v; };
const noneChance = (h, U, K) => (K <= 0 ? 1 : h > U - K ? 0 : Math.exp(lc(U - K, h) - lc(U, h)));

// What I know about who holds what.
function knowledge(s, me) {
  const seen = Object.fromEntries(ROLES.map((r) => [r, 0])); // copies I can account for
  for (const a of hidden(s, me)) seen[a.role]++;
  for (const p of s.players) for (const a of s.allies[p.id]) if (a.up) seen[a.role]++;
  const peeked = {}; // pid -> roles I saw (still face down)
  for (const x of s.peeks[me] ?? []) {
    const a = s.allies[x.p]?.[x.i];
    if (!a || a.up || a.role !== x.role) continue; // stale
    (peeked[x.p] ??= []).push(x.role);
    seen[x.role]++;
  }
  return { seen, peeked };
}

// How likely is it that `pid` does NOT hold `role`, from `me`'s point of view? (0 = surely true, 1 = surely a lie)
export function lieChance(s, me, pid, role, level = 'medium') {
  const { seen, peeked } = knowledge(s, me);
  if ((peeked[pid] ?? []).includes(role)) return 0;
  const total = copiesFor(s.players.length);
  const K = total - seen[role];
  if (K <= 0) return 1;
  const h = hidden(s, pid).length - (peeked[pid]?.length ?? 0);
  if (h <= 0) return 1;
  const all = ROLES.length * total;
  const U = all - Object.values(seen).reduce((a, b) => a + b, 0);
  const pHold = 1 - noneChance(h, U, K);
  let b = BLUFF.medium + 0.05;
  // claiming more different roles than you have allies means some of it is a lie
  if (level !== 'easy') {
    const claims = s.claims[pid] ?? [];
    if (claims.length > hidden(s, pid).length) b += 0.25;
  }
  const lie = (1 - pHold) * b;
  return lie / (lie + pHold);
}

const rivals = (s, me) => aliveIds(s).filter((id) => id !== me);
// the most dangerous rival: most allies, then most shells
function threat(s, me, filter = () => true) {
  return rivals(s, me).filter(filter).sort((a, b) => (hidden(s, b).length * 10 + s.shells[b]) - (hidden(s, a).length * 10 + s.shells[a]))[0];
}

function chooseAction(s, me, level) {
  const sh = s.shells[me];
  const r = Math.random();
  const rv = rivals(s, me);
  if (sh >= MUST_REVOLT) return { type: 'revolt', target: threat(s, me) };
  if (sh >= 7 && (level !== 'easy' || r < 0.5)) return { type: 'revolt', target: level === 'easy' ? rv[Math.floor(r * rv.length)] : threat(s, me) };
  const mine = new Set(hidden(s, me).map((a) => a.role));
  const { seen } = knowledge(s, me);
  const total = copiesFor(s.players.length);
  const publicGone = (role) => s.players.reduce((t, p) => t + s.allies[p.id].filter((a) => a.up && a.role === role).length, 0) >= total;
  // hard bots keep their story straight: only bluff roles they already claimed, or while they have a free slot
  const myClaims = s.claims[me] ?? [];
  const consistent = (role) => level !== 'hard' || myClaims.includes(role) || myClaims.length < hidden(s, me).length;
  const bluffOk = (role) => !publicGone(role) && seen[role] < total - (level === 'hard' ? 1.5 : 1) && consistent(role) && Math.random() < BLUFF[level] * (level === 'hard' && myClaims.includes(role) ? 1.6 : 1);
  const richest = threat(s, me, (id) => s.shells[id] >= 2) ?? rv.sort((a, b) => s.shells[b] - s.shells[a])[0];
  const richer = rv.filter((id) => s.shells[id] > sh).length;
  // a rival who keeps claiming Monk will just block a curse: save up for a Revolt instead
  const monky = (id) => (s.claims[id] ?? []).includes('monk') && (level !== 'easy' || Math.random() < 0.5);
  const ct = level === 'easy' ? rv.filter((id) => !monky(id))[0] : threat(s, me, (id) => !monky(id));
  const curseTarget = () => ct;

  // honest options first, best one wins
  const opts = [];
  if (mine.has('shaman') && sh >= 3 && curseTarget()) opts.push([level === 'easy' ? 5 : 9, { type: 'curse', target: curseTarget() }]);
  if (mine.has('merchant')) opts.push([7, { type: 'trade' }]);
  if (mine.has('bandit') && richest && s.shells[richest] >= 2) opts.push([6 + (level === 'hard' && !holdsKnown(s, me, richest, 'guard') ? 1 : 0), { type: 'rob', target: richest }]);
  if (mine.has('monk')) opts.push([4 + Math.min(2, richer) * 2, { type: 'alms' }]);
  if (mine.has('guard')) opts.push([4, { type: 'patrol', target: threat(s, me) }]);
  // bluffs
  if (!mine.has('shaman') && sh >= 3 && curseTarget() && bluffOk('shaman')) opts.push([8.5, { type: 'curse', target: curseTarget() }]);
  if (!mine.has('merchant') && bluffOk('merchant')) opts.push([7.5, { type: 'trade' }]);
  if (!mine.has('bandit') && richest && s.shells[richest] >= 2 && bluffOk('bandit')) opts.push([6.5, { type: 'rob', target: richest }]);
  if (!mine.has('monk') && richer >= 2 && bluffOk('monk')) opts.push([6.6, { type: 'alms' }]);
  // two weak allies and a shell to spare: try the temple
  const weak = hidden(s, me).filter((a) => a.role === 'guard' || a.role === 'bandit').length === hidden(s, me).length;
  if (weak && sh >= 1 && sh < 6 && level !== 'easy' && Math.random() < 0.25) {
    const g = s.allies[me].findIndex((a) => !a.up && a.role === 'guard');
    opts.push([5.5, { type: 'pray', i: g >= 0 ? g : s.allies[me].findIndex((a) => !a.up) }]);
  }
  opts.push([3, { type: 'farm' }]);
  if (level === 'easy') opts.forEach((o) => { o[0] += Math.random() * 4; });
  opts.sort((a, b) => b[0] - a[0]);
  return opts[0][1];
}

const holdsKnown = (s, me, pid, role) => (s.peeks[me] ?? []).some((x) => x.p === pid && x.role === role && s.allies[pid][x.i] && !s.allies[pid][x.i].up && s.allies[pid][x.i].role === role);

function decideRespond(s, me, level) {
  const a = s.act;
  const mineLeft = hidden(s, me).length;
  const r = Math.random();
  if (s.phase === 'blockRespond') {
    const p = lieChance(s, me, s.block.p, s.block.role, level);
    const iAmActor = a.p === me;
    if (p >= 1) return level === 'easy' && r > 0.6 ? 'allow' : 'challenge';
    if (p <= 0) return 'allow';
    const need = iAmActor ? (a.type === 'curse' ? 0.45 : 0.6) : 0.8;
    if (level === 'easy') return r < 0.08 ? 'challenge' : 'allow';
    if (mineLeft === 1 && p < 0.85) return 'allow';
    return p > need + 0.05 ? 'challenge' : 'allow';
  }
  // respond to an action
  const iAmTarget = a.target === me;
  const spec = ACTIONS[a.type];
  if (iAmTarget && spec.blockBy) {
    if (holds(s, me, spec.blockBy)) return level === 'easy' && r < 0.1 ? 'allow' : 'block';
    if (s.blockOnly) {
      // the claim was true; a bluffed block is the only way out
      if (a.type === 'curse') return r < (mineLeft === 1 ? { easy: 0.4, medium: 0.75, hard: 0.85 }[level] : { easy: 0.2, medium: 0.25, hard: 0.12 }[level]) ? 'block' : 'allow';
      return r < { easy: 0.15, medium: 0.15, hard: 0.06 }[level] && s.shells[me] >= 2 ? 'block' : 'allow';
    }
  }
  if (s.blockOnly) return 'allow';
  const p = lieChance(s, me, a.p, spec.role, level);
  if (p >= 1) return level === 'easy' && r > 0.6 ? 'allow' : 'challenge';
  if (p <= 0) return iAmTarget && spec.blockBy && a.type === 'curse' && mineLeft === 1 && r < 0.8 ? 'block' : 'allow';
  if (iAmTarget && a.type === 'curse') {
    // being cursed: challenge (if it's likely a lie) or bluff a Monk
    if (mineLeft === 1) return p > 0.45 ? 'challenge' : r < { easy: 0.4, medium: 0.75, hard: 0.85 }[level] ? 'block' : 'challenge';
    if (p > 0.6 && level !== 'easy') return 'challenge';
    return r < { easy: 0.2, medium: 0.25, hard: 0.12 }[level] ? 'block' : 'allow';
  }
  if (iAmTarget && a.type === 'rob' && s.shells[me] >= 2) {
    if (p > 0.6 && level !== 'easy' && mineLeft > 1) return 'challenge';
    if (r < { easy: 0.15, medium: 0.15, hard: 0.06 }[level]) return 'block';
  }
  if (level === 'easy') return r < 0.06 ? 'challenge' : 'allow';
  if (mineLeft === 1 && p < 0.85) return 'allow';
  // challenge less when others can still do it, more when the claim hurts me or helps the leader
  const stake = iAmTarget ? -0.12 : (threat(s, me) === a.p ? -0.05 : 0.05);
  return p > (level === 'hard' ? 0.68 : 0.7) + stake ? 'challenge' : 'allow';
}

function chooseLoss(s, me, level) {
  const h = s.allies[me].map((a, i) => [a, i]).filter(([a]) => !a.up);
  if (level === 'easy') return h[Math.floor(Math.random() * h.length)][1];
  h.sort((x, y) => VALUE[x[0].role] - VALUE[y[0].role]);
  return h[0][1];
}

export function botAction(s, pid, level = 'medium') {
  switch (s.phase) {
    case 'action': return chooseAction(s, pid, level);
    case 'respond': case 'blockRespond': return { type: decideRespond(s, pid, level) };
    case 'reveal': return { type: 'next' };
    case 'lose': return { type: 'lose', i: chooseLoss(s, pid, level) };
    default: return safe(s, pid);
  }
}

export const fallbackAction = safe;

// Watchable pacing: think for a moment on a turn, react quickly to claims, never cut the reveal short.
export function delay(s, pid) {
  if (s.phase === 'reveal') return (Math.max(0, s.deadline - Date.now()) + 150) / 0.8;
  if (s.phase === 'respond' || s.phase === 'blockRespond') {
    const involved = s.act?.target === pid || s.act?.p === pid;
    return Object.keys(s.responded).length && !involved ? 250 + Math.random() * 350 : 800 + Math.random() * 900;
  }
  if (s.phase === 'lose') return 1100;
  return 1400;
}
