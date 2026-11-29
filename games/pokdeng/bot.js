// Pok Deng bots. The host calls botAction(state, pid, level) for each bot it is waiting on.
// Bots only use what a player could see: their own cards, bets, and who drew a third card.
import { evaluate, BETS } from './engine.js';

export const LEVELS = {
  easy: { label: 'Easy', emoji: '🐣' },
  medium: { label: 'Medium', emoji: '🦊' },
  hard: { label: 'Hard', emoji: '🐉' },
};

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// Quick bets, slower decisions so people can watch the dealer think.
export const delay = (s) => (s.phase === 'bet' ? 600 : s.phase === 'dealer' ? 1500 : 1000);

function bet(s, pid, level) {
  if (level === 'easy') return pick(BETS);
  const chips = s.chips[pid];
  const start = s.opts.pdChips;
  // medium: steady; hard: bet bigger when ahead, smaller when behind
  if (level === 'medium') return Math.random() < 0.6 ? 20 : pick([10, 50]);
  if (chips > start * 1.3) return pick([50, 100]);
  if (chips < start * 0.7) return pick([10, 20]);
  return pick([20, 50]);
}

// Should this hand take a third card?
function wantsCard(s, pid, level) {
  const e = evaluate(s.hands[pid], s.opts);
  const p = e.points;
  if (level === 'easy') return p <= 3 || (p <= 5 && Math.random() < 0.4);
  if (pid !== s.dealer) {
    if (level === 'medium') return p <= 3 || (p === 4 && Math.random() < 0.5);
    // hard: a two-card ×2 hand is worth keeping on 4+
    if (e.deng > 1) return p <= 3;
    return p <= 4;
  }
  // dealer: look at the table. Players who stood probably hold 5+; players who drew are weaker.
  const live = s.players.filter((x) => x.id !== pid && s.choice[x.id] && s.choice[x.id] !== 'pok');
  if (!live.length) return false; // everyone else already settled (pok): nothing to gain
  const stood = live.filter((x) => s.choice[x.id] === 'stand').length;
  if (p <= 3) return true;
  if (p >= 6) return false;
  if (level === 'medium') return p === 4;
  // hard dealer on 4–5: draw if most live players stood (they likely beat 4–5)
  return stood / live.length > (p === 4 ? 0.3 : 0.6);
}

export function botAction(s, pid, level = 'medium') {
  if (s.phase === 'bet') return { type: 'bet', amount: bet(s, pid, level) };
  return { type: wantsCard(s, pid, level) ? 'draw' : 'stand' };
}

// Safe move for timeouts: repeat the last bet; draw on 0–3, stand on 4+.
export function fallbackAction(s, pid) {
  if (s.phase === 'bet') return { type: 'bet', amount: BETS.includes(s.lastBets?.[pid]) ? s.lastBets[pid] : BETS[0] };
  return { type: evaluate(s.hands[pid], s.opts).points <= 3 ? 'draw' : 'stand' };
}
