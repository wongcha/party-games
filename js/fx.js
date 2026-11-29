// Small visual helpers shared by the platform and games.
const ANIMALS = ['🐼', '🦄', '🐸', '🐙', '🦁', '🐧', '🐨', '🐯', '🐰', '🐻', '🐵', '🐳', '🦉', '🐢', '🦩', '🐹', '🦦', '🐞'];
const COLORS = ['#ff6b6b', '#ffa94d', '#ffd43b', '#69db7c', '#38d9a9', '#4dabf7', '#748ffc', '#b197fc', '#f783ac', '#63e6be'];
const BOT_FACE = { easy: '🐣', medium: '🦊', hard: '🐉' };

function hash(s) {
  let h = 2166136261;
  for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function avatar(p, size = '') {
  const h = hash(p.pid ?? p.id);
  const face = p.bot ? BOT_FACE[p.bot] ?? '🤖' : ANIMALS[h % ANIMALS.length];
  const color = COLORS[(h >> 5) % COLORS.length];
  return `<span class="avatar ${size}" style="--av:${color}">${face}</span>`;
}

export function confetti(n = 120) {
  const box = document.createElement('div');
  box.className = 'confetti';
  const colors = ['#ff6b6b', '#ffd43b', '#69db7c', '#4dabf7', '#b197fc', '#f783ac'];
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    p.style.left = Math.random() * 100 + 'vw';
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = Math.random() * 0.6 + 's';
    p.style.animationDuration = 1.8 + Math.random() * 1.6 + 's';
    p.style.setProperty('--drift', (Math.random() * 200 - 100) + 'px');
    p.style.setProperty('--spin', (Math.random() * 1080 - 540) + 'deg');
    if (i % 3 === 0) p.style.borderRadius = '50%';
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 4000);
}
