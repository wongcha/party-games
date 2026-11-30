// Sound effects and background music, all synthesised with the Web Audio API
// (no audio files to download). Both can be switched off; choices are remembered.

let ctx = null;
let sfxGain = null;
let musicGain = null;
const prefs = {
  sfx: localStorage.getItem('pg-sfx') !== 'off',
  music: localStorage.getItem('pg-music') !== 'off',
};
const listeners = new Set();

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  const master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(ctx.destination);
  sfxGain = ctx.createGain();
  sfxGain.gain.value = prefs.sfx ? 0.6 : 0;
  sfxGain.connect(master);
  musicGain = ctx.createGain();
  musicGain.gain.value = 0;
  musicGain.connect(master);
  return ctx;
}

// Browsers only allow audio after the first tap/click.
function unlock() {
  if (!ensure()) return;
  if (ctx.state === 'suspended') ctx.resume();
  if (prefs.music) startMusic();
}
['pointerdown', 'keydown'].forEach((ev) => addEventListener(ev, unlock, { once: false, passive: true }));

export function getPrefs() { return { ...prefs }; }
export function onPrefs(fn) { listeners.add(fn); }
export function setPref(key, on) {
  prefs[key] = on;
  localStorage.setItem('pg-' + key, on ? 'on' : 'off');
  if (ensure()) {
    if (key === 'sfx') sfxGain.gain.value = on ? 0.6 : 0;
    if (key === 'music') (on ? startMusic() : stopMusic());
  }
  listeners.forEach((fn) => fn(getPrefs()));
}

// ---------- effect building blocks ----------
function tone(freq, { at = 0, dur = 0.15, type = 'sine', vol = 0.3, slide = 0, out = null } = {}) {
  if (!ensure()) return;
  out ??= sfxGain;
  if (!prefs.sfx && out === sfxGain) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.05);
}

let noiseBuf = null;
function noise({ at = 0, dur = 0.06, vol = 0.4, freq = 3000, q = 1, type = 'bandpass', out = null } = {}) {
  if (!ensure()) return;
  out ??= sfxGain;
  if (!prefs.sfx && out === sfxGain) return;
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = ctx.currentTime + at;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 0.3);
  src.stop(t + dur + 0.02);
}

const N = (n) => 440 * Math.pow(2, (n - 69) / 12); // midi -> Hz

const effects = {
  click: () => tone(900, { dur: 0.05, type: 'triangle', vol: 0.12 }),
  card: () => { noise({ dur: 0.05, freq: 2500, vol: 0.35 }); tone(300, { dur: 0.05, type: 'triangle', vol: 0.08, slide: -120 }); },
  deal: (n = 6) => { for (let i = 0; i < n; i++) noise({ at: i * 0.07, dur: 0.045, freq: 2200 + Math.random() * 900, vol: 0.3 }); },
  draw: () => { noise({ dur: 0.08, freq: 1800, vol: 0.3, q: 0.7 }); noise({ at: 0.08, dur: 0.05, freq: 3200, vol: 0.25 }); },
  discard: () => { noise({ dur: 0.07, freq: 1400, vol: 0.4 }); tone(180, { dur: 0.09, type: 'sine', vol: 0.2, slide: -60 }); },
  meld: () => [72, 76, 79, 84].forEach((n, i) => tone(N(n), { at: i * 0.07, dur: 0.25, type: 'triangle', vol: 0.18 })),
  layoff: () => [79, 84].forEach((n, i) => tone(N(n), { at: i * 0.08, dur: 0.22, type: 'triangle', vol: 0.18 })),
  collect: () => { noise({ dur: 0.25, freq: 800, vol: 0.25, q: 0.5, type: 'lowpass' }); [67, 71, 74].forEach((n, i) => tone(N(n), { at: 0.1 + i * 0.06, dur: 0.2, type: 'square', vol: 0.06 })); },
  turn: () => { tone(N(88), { dur: 0.35, vol: 0.15 }); tone(N(93), { at: 0.12, dur: 0.5, vol: 0.12 }); },
  error: () => { tone(160, { dur: 0.18, type: 'sawtooth', vol: 0.08 }); tone(120, { at: 0.09, dur: 0.2, type: 'sawtooth', vol: 0.08 }); },
  join: () => { tone(N(76), { dur: 0.1, type: 'triangle', vol: 0.15 }); tone(N(83), { at: 0.08, dur: 0.18, type: 'triangle', vol: 0.15 }); },
  bonus: () => [84, 88, 91, 96].forEach((n, i) => tone(N(n), { at: i * 0.05, dur: 0.2, vol: 0.12 })),
  knock: () => {
    [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => tone(N(n), { at: i * 0.07, dur: 0.35, type: 'square', vol: 0.07 }));
    [72, 76, 79].forEach((n) => tone(N(n), { at: 0.55, dur: 0.9, type: 'triangle', vol: 0.14 }));
    for (let i = 0; i < 8; i++) tone(N(96 + (i % 4) * 2), { at: 0.6 + i * 0.05, dur: 0.1, vol: 0.05 });
  },
  // shedding games (Slave)
  play: (n = 1) => { noise({ dur: 0.06, freq: 1600, vol: 0.4 }); tone(N(60 + n * 4), { dur: 0.1, type: 'triangle', vol: 0.16, slide: -40 }); },
  slam: () => { noise({ dur: 0.18, freq: 400, vol: 0.5, q: 0.4, type: 'lowpass' }); tone(N(48), { dur: 0.3, type: 'square', vol: 0.12, slide: -40 }); [79, 84].forEach((n, i) => tone(N(n), { at: 0.08 + i * 0.06, dur: 0.2, type: 'triangle', vol: 0.12 })); },
  pass: () => { tone(N(67), { dur: 0.12, type: 'sine', vol: 0.08, slide: -120 }); },
  sweep: () => { noise({ dur: 0.35, freq: 1200, vol: 0.18, q: 0.4 }); tone(N(76), { at: 0.15, dur: 0.15, type: 'triangle', vol: 0.08 }); },
  tick: () => tone(1500, { dur: 0.04, type: 'square', vol: 0.05 }),
  pop: () => tone(N(84), { dur: 0.08, type: 'sine', vol: 0.1, slide: 300 }),
  finish: () => [72, 76, 79, 84, 88].forEach((n, i) => tone(N(n), { at: i * 0.06, dur: 0.3, type: 'triangle', vol: 0.14 })),
  revolution: () => {
    noise({ dur: 0.5, freq: 300, vol: 0.4, q: 0.3, type: 'lowpass' });
    [84, 79, 76, 72, 67, 64, 60].forEach((n, i) => tone(N(n), { at: 0.1 + i * 0.05, dur: 0.2, type: 'sawtooth', vol: 0.05 }));
    [60, 64, 67].forEach((n) => tone(N(n), { at: 0.5, dur: 0.6, type: 'square', vol: 0.06 }));
  },
  fanfare: () => {
    [[67, 0], [72, 0.15], [76, 0.3], [79, 0.45], [76, 0.65], [79, 0.8]].forEach(([n, at]) => tone(N(n), { at, dur: 0.25, type: 'square', vol: 0.07 }));
    [72, 76, 79, 84].forEach((n) => tone(N(n), { at: 0.95, dur: 1.1, type: 'triangle', vol: 0.12 }));
  },
  // bluffing games (Cheat)
  facedown: (n = 1) => { for (let i = 0; i < n; i++) noise({ at: i * 0.06, dur: 0.05, freq: 900 + i * 150, vol: 0.35, type: 'lowpass' }); },
  siren: () => { for (let i = 0; i < 3; i++) { tone(N(81), { at: i * 0.22, dur: 0.11, type: 'square', vol: 0.07 }); tone(N(76), { at: i * 0.22 + 0.11, dur: 0.11, type: 'square', vol: 0.07 }); } },
  drumroll: (secs = 1.2) => { const n = Math.floor(secs / 0.045); for (let i = 0; i < n; i++) noise({ at: i * 0.045, dur: 0.04, freq: 500 + (i % 2) * 120, vol: 0.12 + 0.25 * (i / n), q: 0.6, type: 'lowpass' }); },
  flip: () => { noise({ dur: 0.05, freq: 3000, vol: 0.3 }); tone(N(79), { dur: 0.06, type: 'triangle', vol: 0.06 }); },
  liar: () => { noise({ dur: 0.25, freq: 300, vol: 0.5, q: 0.4, type: 'lowpass' }); tone(110, { dur: 0.6, type: 'sawtooth', vol: 0.12 }); tone(116, { dur: 0.6, type: 'sawtooth', vol: 0.1 }); [62, 61, 60, 55].forEach((n, i) => tone(N(n), { at: 0.65 + i * 0.25, dur: i === 3 ? 0.6 : 0.22, type: 'triangle', vol: 0.12, slide: i === 3 ? -40 : 0 })); },
  truth: () => { [76, 79, 84, 88].forEach((n, i) => tone(N(n), { at: i * 0.06, dur: 0.35, type: 'triangle', vol: 0.14 })); tone(N(96), { at: 0.3, dur: 0.6, vol: 0.06 }); },
  // hidden-role games (Palace Plot)
  coins: (n = 1) => { for (let i = 0; i < Math.min(n, 5); i++) tone(N(88 + (i % 3) * 3), { at: i * 0.07, dur: 0.12, type: 'triangle', vol: 0.1 }); },
  shield: () => { noise({ dur: 0.12, freq: 2600, vol: 0.3, q: 2 }); tone(N(64), { dur: 0.35, type: 'square', vol: 0.06 }); tone(N(71), { at: 0.05, dur: 0.4, type: 'triangle', vol: 0.12 }); },
  curse: () => { [64, 63, 59, 58].forEach((n, i) => tone(N(n), { at: i * 0.12, dur: 0.3, type: 'sawtooth', vol: 0.05, slide: -20 })); noise({ at: 0.1, dur: 0.5, freq: 500, vol: 0.18, q: 0.5, type: 'lowpass' }); },
  exile: () => { tone(N(72), { dur: 0.9, type: 'sine', vol: 0.12, slide: -300 }); noise({ dur: 0.6, freq: 700, vol: 0.15, q: 0.3, type: 'lowpass' }); },
  lose: () => [67, 63, 60].forEach((n, i) => tone(N(n), { at: i * 0.18, dur: 0.3, type: 'triangle', vol: 0.12 })),
};

// ---------- background music: a relaxed, generated loop ----------
const CHORDS = [
  [57, 60, 64, 67], // Am7
  [53, 57, 60, 64], // Fmaj7
  [48, 52, 55, 59], // Cmaj7
  [55, 59, 62, 65], // G7
];
const SCALE = [69, 72, 74, 76, 79, 81, 84]; // A minor pentatonic-ish
let musicTimer = null;
let nextBarTime = 0;
let bar = 0;

function playBar(t0) {
  const beat = 60 / 92;
  const chord = CHORDS[bar % CHORDS.length];
  const mus = (freq, at, dur, type, vol) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 1800;
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + Math.min(0.08, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(f).connect(g).connect(musicGain);
    o.start(at); o.stop(at + dur + 0.05);
  };
  // soft pad
  chord.forEach((n) => mus(N(n), t0, beat * 4, 'triangle', 0.035));
  // bass
  mus(N(chord[0] - 12), t0, beat * 1.5, 'sine', 0.12);
  mus(N(chord[0] - 12), t0 + beat * 2, beat * 1.2, 'sine', 0.09);
  mus(N(chord[2] - 12), t0 + beat * 3, beat * 0.8, 'sine', 0.08);
  // plucky melody, skipping some steps so it breathes
  for (let i = 0; i < 8; i++) {
    if (Math.random() < 0.45) continue;
    const n = SCALE[Math.floor(Math.random() * SCALE.length)];
    mus(N(n), t0 + i * beat / 2, beat * 0.45, 'sine', 0.05);
  }
  // shaker
  for (let i = 0; i < 8; i++) noise({ at: t0 - ctx.currentTime + i * beat / 2, dur: 0.03, freq: 8000, vol: i % 2 ? 0.03 : 0.015, type: 'highpass', out: musicGain });
  bar++;
  return beat * 4;
}

function startMusic() {
  if (!ensure() || musicTimer) return;
  musicGain.gain.cancelScheduledValues(ctx.currentTime);
  musicGain.gain.setTargetAtTime(0.55, ctx.currentTime, 0.5);
  nextBarTime = ctx.currentTime + 0.1;
  musicTimer = setInterval(() => {
    while (nextBarTime < ctx.currentTime + 1.5) nextBarTime += playBar(nextBarTime);
  }, 300);
}

function stopMusic() {
  if (!ctx) return;
  clearInterval(musicTimer);
  musicTimer = null;
  musicGain.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
}

// Pause music when the tab is hidden.
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) stopMusic();
  else if (prefs.music && ctx.state === 'running') startMusic();
});

// Sound must never break the game: swallow any audio error.
export const sfx = Object.fromEntries(Object.entries(effects).map(([k, fn]) => [k, (...a) => {
  try { fn(...a); } catch (e) { console.warn('sound', k, e); }
}]));
