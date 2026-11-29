// Draw & Guess screen. The artist draws on a canvas (strokes streamed through ctx.live);
// everyone else watches live and types guesses.
import { COLORS, SIZES, W, H } from './engine.js';
import { RULES } from './text.js';
import { avatar, confetti } from '../../js/fx.js';
import { t as tr, getLang } from '../../js/i18n.js';

const t = (k, v) => tr('dg_' + k, v);
const EMOJI = ['👏', '😂', '😱', '🔥', '😭', '🙏'];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ERASER = 1; // white
const MAX_INK = 60000;
const copyStrokes = (st) => st.map((s) => ({ c: s.c, w: s.w, p: s.p.slice() }));
const inkOf = (st) => st.reduce((n, s) => n + s.p.length, 0);

function loadCss() {
  if (document.getElementById('dg-css')) return;
  const l = document.createElement('link');
  l.id = 'dg-css';
  l.rel = 'stylesheet';
  l.href = new URL('./draw.css', import.meta.url).href;
  document.head.appendChild(l);
}

export function mount(el, ctx) {
  loadCss();
  let view = null;
  let prev = null;
  let me = null;
  let isHost = false;
  let roomPlayers = {};
  let strokes = []; // what this screen shows
  let strokesTurn = -1;
  let color = 0;
  let size = 1;
  let lastTick = -1;
  let resultHidden = false;
  let modalKind = null;
  let lastChatN = 0;
  let toolsKey = null;
  // drawing in progress (artist only)
  let active = null; // pointerId
  let curIdx = -1;
  let pending = [];
  let sentN = 0;
  let lastSend = 0;

  el.innerHTML = `<div class="dg">
    <div class="dg-top"><div class="dg-round"></div><div class="dg-word"></div><div class="dg-clock"><span></span></div></div>
    <div class="dg-seats"></div>
    <div class="dg-stage">
      <div class="dg-board"><canvas></canvas><div class="dg-over hidden"></div></div>
      <div class="dg-tools"></div>
    </div>
    <div class="dg-side">
      <div class="dg-chat" aria-live="polite"></div>
      <form class="dg-input" autocomplete="off">
        <input name="g" maxlength="40" enterkeyhint="send" autocapitalize="off" autocorrect="off" spellcheck="false">
        <button class="btn primary" type="submit">${t('send')}</button>
      </form>
      <div class="dg-emotes">${EMOJI.map((e) => `<button class="emo-btn" type="button" data-emo="${e}">${e}</button>`).join('')}
        <span class="dg-foot"></span></div>
    </div>
    <div class="d-modal hidden"></div>
  </div>`;
  const q = (s) => el.querySelector(s);
  const canvas = q('canvas');
  const g2 = canvas.getContext('2d');
  const input = q('.dg-input input');

  const amDrawer = () => view && view.drawer === me && view.phase === 'draw';

  // ---------- canvas ----------
  let scale = 1;
  function sizeCanvas() {
    const box = q('.dg-board');
    const w = box.clientWidth;
    if (!w) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.round(w * dpr);
    if (canvas.width !== pw) {
      canvas.width = pw;
      canvas.height = Math.round(pw * (H / W));
      redraw();
    }
    scale = canvas.width / W;
  }
  function paint(st, from = 0) {
    const p = st.p;
    g2.strokeStyle = g2.fillStyle = COLORS[st.c];
    g2.lineWidth = SIZES[st.w] * scale;
    g2.lineCap = g2.lineJoin = 'round';
    if (p.length === 2 || (from === 0 && p.length <= 2)) {
      g2.beginPath();
      g2.arc(p[0] * scale, p[1] * scale, (SIZES[st.w] * scale) / 2, 0, Math.PI * 2);
      g2.fill();
      if (p.length <= 2) return;
    }
    const s = Math.max(0, from - 2);
    g2.beginPath();
    g2.moveTo(p[s] * scale, p[s + 1] * scale);
    for (let k = s + 2; k < p.length; k += 2) g2.lineTo(p[k] * scale, p[k + 1] * scale);
    g2.stroke();
  }
  function redraw() {
    scale = canvas.width / W;
    g2.fillStyle = '#fff';
    g2.fillRect(0, 0, canvas.width, canvas.height);
    for (const st of strokes) paint(st);
  }

  // ---------- drawing input (artist) ----------
  const pt = (e) => {
    const r = canvas.getBoundingClientRect();
    return [Math.max(0, Math.min(W, Math.round(((e.clientX - r.left) / r.width) * W))), Math.max(0, Math.min(H, Math.round(((e.clientY - r.top) / r.height) * H)))];
  };
  function flush() {
    while (pending.length && curIdx >= 0) {
      const chunk = pending.splice(0, 400);
      const st = strokes[curIdx];
      ctx.live({ turn: view.turnId, op: 'seg', i: curIdx, n: sentN, c: st.c, w: st.w, p: chunk });
      sentN += chunk.length;
      lastSend = Date.now();
    }
  }
  const flushInt = setInterval(() => { if (!el.isConnected) { clearInterval(flushInt); return; } flush(); }, 60);
  canvas.addEventListener('pointerdown', (e) => {
    if (!amDrawer() || active !== null) return;
    if (inkOf(strokes) > MAX_INK - 500) { ctx.toast(t('clear') + '?', 'ok'); return; }
    e.preventDefault();
    active = e.pointerId;
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    const [x, y] = pt(e);
    strokes.push({ c: color, w: size, p: [x, y] });
    curIdx = strokes.length - 1;
    pending = [x, y];
    sentN = 0;
    paint(strokes[curIdx]);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== active) return;
    e.preventDefault();
    const st = strokes[curIdx];
    if (!st) return;
    const evs = e.getCoalescedEvents?.() ?? [e];
    const from = st.p.length;
    for (const ev of evs.length ? evs : [e]) {
      const [x, y] = pt(ev);
      const lx = st.p[st.p.length - 2], ly = st.p[st.p.length - 1];
      if (Math.hypot(x - lx, y - ly) < 2.5) continue;
      if (inkOf(strokes) >= MAX_INK) break;
      st.p.push(x, y);
      pending.push(x, y);
    }
    if (st.p.length > from) paint(st, from);
  });
  const up = (e) => {
    if (e.pointerId !== active) return;
    active = null;
    flush();
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('lostpointercapture', up);

  function undo() {
    if (!strokes.length) return;
    flush();
    strokes.pop();
    curIdx = -1;
    redraw();
    ctx.live({ turn: view.turnId, op: 'undo' });
    lastSend = Date.now();
  }
  function clearAll() {
    flush();
    strokes = [];
    curIdx = -1;
    redraw();
    ctx.live({ turn: view.turnId, op: 'clear' });
    lastSend = Date.now();
  }

  // live strokes from the host (everyone but the artist, who already has them)
  function live(d) {
    if (!view || d.turn !== view.turnId || view.drawer === me) return;
    if (d.op === 'clear') { strokes = []; redraw(); return; }
    if (d.op === 'undo') { strokes.length = Math.min(strokes.length, d.len); redraw(); return; }
    if (d.op !== 'seg') return;
    if (d.i === strokes.length - 1 && d.i >= 0 && d.n !== 0 && strokes[d.i].c === d.c) {
      const st = strokes[d.i];
      const from = st.p.length;
      st.p.push(...d.p);
      paint(st, from);
    } else if (d.i >= strokes.length) {
      strokes.push({ c: d.c, w: d.w, p: d.p.slice() });
      paint(strokes[strokes.length - 1]);
    }
  }

  // ---------- input ----------
  q('.dg-input').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || !view) return;
    ctx.act({ type: 'guess', text });
    input.value = '';
    input.focus();
  });
  el.addEventListener('click', (e) => {
    const tg = e.target.closest('[data-emo],[data-x],[data-color],[data-size],[data-choose]');
    if (!tg || !view) return;
    if (tg.dataset.emo) { ctx.emote?.(tg.dataset.emo); return; }
    if (tg.dataset.color) { color = +tg.dataset.color; if (color === ERASER && size < 2) size = 2; toolsKey = ''; drawTools(); return; }
    if (tg.dataset.size) { size = +tg.dataset.size; toolsKey = ''; drawTools(); return; }
    if (tg.dataset.choose) { ctx.act({ type: 'choose', i: +tg.dataset.choose }); return; }
    const x = tg.dataset.x;
    if (x === 'undo') undo();
    if (x === 'clear' && strokes.length && confirm(t('clearConfirm'))) clearAll();
    if (x === 'giveUp' && confirm(t('giveUpConfirm'))) ctx.act({ type: 'giveUp' });
    if (x === 'rules') openModal(RULES[getLang()] + `<div class="row center"><button class="btn primary" data-x="close">${t('gotIt')}</button></div>`, 'rules');
    if (x === 'close') closeModal();
    if (x === 'next') ctx.host('nextRound');
    if (x === 'end' && confirm(t('endConfirm'))) ctx.host('endGame');
    if (x === 'hideResult') { resultHidden = true; closeModal(); draw(); }
    if (x === 'showResult') { resultHidden = false; draw(); }
  });

  let modalHtml = '';
  function openModal(html, kind) {
    const m = q('.d-modal');
    if (kind === modalKind && html === modalHtml && !m.classList.contains('hidden')) return;
    modalHtml = html;
    if (modalKind !== kind || m.classList.contains('hidden')) m.innerHTML = `<div class="d-modal-box">${html}</div>`;
    else m.querySelector('.d-modal-box').innerHTML = html;
    m.classList.remove('hidden');
    modalKind = kind;
  }
  function closeModal() { q('.d-modal').classList.add('hidden'); modalKind = null; }

  // ---------- render ----------
  const name = (id) => view.players.find((p) => p.id === id)?.name ?? roomPlayers[id]?.name ?? '?';
  const av = (id, size = 'xs') => avatar(roomPlayers[id] ?? { pid: id }, size);

  function drawTools() {
    const box = q('.dg-tools');
    const key = amDrawer() ? `d${color}:${size}` : '';
    if (key === toolsKey) return;
    toolsKey = key;
    if (!key) { box.innerHTML = ''; box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    box.innerHTML = `
      <div class="dg-palette">${COLORS.map((c, i) => i === ERASER ? '' : `<button type="button" class="dg-sw ${i === color ? 'on' : ''}" style="--c:${c}" data-color="${i}" aria-label="${c}"></button>`).join('')}
        <button type="button" class="dg-sw eraser ${color === ERASER ? 'on' : ''}" data-color="${ERASER}" title="${t('eraser')}">🧽</button></div>
      <div class="dg-row">
        ${SIZES.map((s, i) => `<button type="button" class="dg-size ${i === size ? 'on' : ''}" data-size="${i}" title="${t('size')}"><i style="--s:${Math.max(4, Math.round(s * 0.55))}px;--c:${color === ERASER ? '#ccc' : COLORS[color]}"></i></button>`).join('')}
        <button type="button" class="btn small" data-x="undo">↩️ ${t('undo')}</button>
        <button type="button" class="btn small" data-x="clear">🗑️ ${t('clear')}</button>
        <button type="button" class="btn small ghost" data-x="giveUp">${t('giveUp')}</button>
      </div>`;
  }

  function wordHtml(v) {
    if (v.phase === 'choose') return `<span class="dg-hintline">${esc(t('choosing', { p: name(v.drawer) }))}</span>`;
    if (v.phase === 'draw') {
      if (v.drawer === me) return `<span class="dg-label">${t('drawThis')}</span> <b class="dg-secret">${esc(v.word)}</b>`;
      if (v.word) return `<b class="dg-secret got">✓ ${esc(v.word)}</b>`;
      const n = v.mask.filter((c) => c !== ' ').length;
      return `<span class="dg-mask">${v.mask.map((c) => (c === ' ' ? '<i class="sp"></i>' : c ? `<i class="open">${esc(c)}</i>` : '<i></i>')).join('')}</span><small class="dg-count">${t('letters', { n })}</small>`;
    }
    if (v.phase === 'reveal' || v.phase === 'ended') return v.turnResult ? `<span class="dg-label">${t('wordWas')}</span> <b class="dg-secret">${esc(v.turnResult.word)}</b>` : '';
    return '';
  }

  function chatHtml(v) {
    return v.chat.slice(-30).map((m) => {
      const who = `<b class="who">${esc(name(m.p))}</b>`;
      switch (m.k) {
        case 'choosing': return `<div class="m sys">✏️ ${esc(t('c_choosing', { p: name(m.p) }))}</div>`;
        case 'correct': return `<div class="m ok">🎉 ${esc(t('c_correct', { p: name(m.p), n: m.pts }))}</div>`;
        case 'wordWas': return `<div class="m word">💡 ${esc(t('c_wordWas', { w: m.word }))}</div>`;
        case 'guess': return `<div class="m">${who}: ${esc(m.text)}${m.close ? ` <span class="close-tag">${t('c_close')}</span>` : ''}</div>`;
        default: return `<div class="m ${m.secret ? 'secret' : ''}">${m.secret ? '🤫 ' : ''}${who}: ${esc(m.text)}</div>`;
      }
    }).join('');
  }

  function overlayHtml(v) {
    if (v.phase === 'choose') {
      if (v.choices) return `<div class="dg-pick"><p>${t('pickWord')}</p>${v.choices.map((w, i) => `<button type="button" class="btn primary big dg-choice" style="--d:${i}" data-choose="${i}">${esc(w)}</button>`).join('')}<div class="dg-cd"></div></div>`;
      return `<div class="dg-wait">${av(v.drawer, '')}<p>${esc(t('choosing', { p: name(v.drawer) }))}</p><div class="dg-cd"></div></div>`;
    }
    if (v.phase === 'reveal' && v.turnResult) {
      const r = v.turnResult;
      const why = r.why === 'all' ? t('allGuessed') : r.why === 'gaveUp' ? t('gaveUpMsg') : t('timeUp');
      const rows = Object.entries(r.gains).filter(([id, n]) => n > 0 || id === r.drawer).sort((a, b) => b[1] - a[1]);
      const guessedAny = Object.keys(r.gains).length > 1;
      return `<div class="dg-reveal"><div class="why">${why}</div><div class="dg-label">${t('wordWas')}</div><div class="big">${esc(r.word)}</div>
        <ul>${rows.map(([id, n], i) => `<li style="--d:${i}">${av(id)} <span class="nm">${esc(id === r.drawer ? t('drawerPts', { p: name(id) }) : name(id))}</span><b>+${n}</b></li>`).join('')}</ul>
        ${guessedAny ? '' : `<p class="muted">${t('nobody')}</p>`}
        <div class="dg-cd"></div></div>`;
    }
    return '';
  }

  function resultHtml(v) {
    const rows = v.result.rows;
    const podium = `<div class="podium">${[1, 0, 2].map((i) => rows[i] ? `
      <div class="pod p${i + 1}" style="--d:${[2, 3, 1][i]}">${av(rows[i].id, '')}
        <b>${esc(rows[i].name)}</b><span>${rows[i].score} ${t('pts')}</span><div class="step">${i + 1}</div></div>` : '').join('')}</div>`;
    const unit = { aw_fast: 'awSec', aw_artist: 'awPts', aw_close: 'awTimes', aw_guesses: 'awTimes' };
    const awards = v.result.awards.length ? `<div class="awards">${v.result.awards.map((a, i) => `<div class="award" style="--d:${i}">${t(a.k)} <b>${esc(name(a.p))}</b> <small>${t(unit[a.k], { v: a.v })}</small></div>`).join('')}</div>` : '';
    return `<div class="trophy">🏆</div><h2 class="center">${t('results')}</h2>${podium}
      <ol class="dg-ranks">${rows.map((r, i) => `<li class="${r.id === me ? 'me' : ''}"><span class="pl">${i + 1}</span> ${av(r.id)} <span class="nm">${esc(r.name)}</span><b>${r.score}</b></li>`).join('')}</ol>
      ${awards}
      <div class="row center">
        ${isHost ? `<button class="btn primary" data-x="next">${t('playAgain')}</button> <button class="btn" data-x="end">${t('backLobby')}</button>` : `<span class="muted">${t('waitNext')}</span>`}
        <button class="btn" data-x="hideResult">🎨</button>
      </div>`;
  }

  function syncStrokes(v) {
    const fresh = v.turnId !== strokesTurn;
    if (v.drawer === me && v.phase === 'draw') {
      // the artist's own screen is the source of truth; only adopt the host's copy on a new turn,
      // after a reload, or when idle and the host's copy differs (e.g. the host reloaded)
      const idle = active === null && !pending.length && Date.now() - lastSend > 2000;
      if (fresh || (idle && (v.strokes.length !== strokes.length || inkOf(v.strokes) !== inkOf(strokes)))) {
        strokes = copyStrokes(v.strokes);
        curIdx = -1;
        redraw();
      }
    } else if (fresh || v.strokes.length !== strokes.length || inkOf(v.strokes) !== inkOf(strokes)) {
      strokes = copyStrokes(v.strokes);
      redraw();
    }
    strokesTurn = v.turnId;
  }

  function draw() {
    if (!view) return;
    const v = view;
    sizeCanvas();
    q('.dg-round').innerHTML = `${t('roundOf', { n: Math.min(v.round, v.rounds), m: v.rounds })}<small>${t('turnOf', { n: Math.min(v.turnNo + 1, v.totalTurns), m: v.totalTurns })}</small>`;
    q('.dg-word').innerHTML = wordHtml(v);
    const sorted = v.players.slice().sort((a, b) => b.score - a.score);
    q('.dg-seats').innerHTML = sorted.map((p) => {
      const rp = roomPlayers[p.id] ?? { pid: p.id };
      const tag = p.id === v.drawer && v.phase !== 'ended' ? '<span class="tag draw">✏️</span>' : p.guessed ? '<span class="tag ok">✓</span>' : '';
      return `<div class="dg-seat ${p.id === me ? 'me' : ''} ${p.guessed ? 'got' : ''} ${p.id === v.drawer ? 'drawer' : ''} ${rp.connected === false ? 'offline' : ''}" data-seat-of="${esc(p.id)}">
        ${avatar(rp, 'sm')}${tag}<div class="n">${esc(p.name)}</div><div class="s"><b>${p.score}</b></div></div>`;
    }).join('');
    syncStrokes(v);
    canvas.classList.toggle('can-draw', amDrawer());
    drawTools();

    const over = q('.dg-over');
    const oh = overlayHtml(v);
    if (oh) {
      const kind = v.phase + v.turnId;
      if (over.dataset.kind !== kind || over.classList.contains('hidden')) { over.innerHTML = oh; over.dataset.kind = kind; }
      over.classList.remove('hidden');
    } else { over.classList.add('hidden'); over.dataset.kind = ''; }

    // chat
    const chat = q('.dg-chat');
    const atBottom = chat.scrollHeight - chat.scrollTop - chat.clientHeight < 40;
    chat.innerHTML = chatHtml(v);
    if (atBottom || lastChatN !== (v.chat.at(-1)?.n ?? 0)) chat.scrollTop = chat.scrollHeight;
    lastChatN = v.chat.at(-1)?.n ?? 0;

    // input
    const guessing = v.phase === 'draw' && v.playing && v.drawer !== me && !v.word;
    input.placeholder = !v.playing ? t('watchingNote') : guessing ? t('guessPh') : v.phase === 'draw' ? t('chatPh') : t('chatPhAll');
    input.disabled = !v.playing;
    q('.dg-input').classList.toggle('guessing', guessing);
    q('.dg-foot').innerHTML = `<button type="button" class="btn small" data-x="rules">${t('rules')}</button>${isHost ? ` <button type="button" class="btn small danger" data-x="end">${t('endGame')}</button>` : ''}${v.phase === 'ended' && resultHidden ? ` <button type="button" class="btn small primary" data-x="showResult">🏆</button>` : ''}`;
    el.querySelector('.dg').classList.toggle('drawer', amDrawer());

    if (v.phase === 'ended' && v.result && !resultHidden) openModal(resultHtml(v), 'result');
    else if (modalKind === 'result') closeModal();
    drawClock();
  }

  function drawClock() {
    if (!view) return;
    const v = view;
    const left = Math.max(0, (v.endsAt ?? 0) - Date.now());
    const secs = v.phase === 'ended' ? 0 : Math.ceil(left / 1000);
    const total = v.phase === 'draw' ? v.opts.dgTime * 1000 : v.phase === 'choose' ? 15000 : 6000;
    const clock = q('.dg-clock');
    clock.querySelector('span').textContent = v.phase === 'ended' ? '🏁' : secs;
    clock.style.setProperty('--f', v.phase === 'ended' ? 0 : Math.min(1, left / total));
    clock.classList.toggle('low', v.phase === 'draw' && secs <= 10);
    const cd = q('.dg-cd');
    if (cd) cd.textContent = v.phase === 'reveal' ? t(v.turnNo + 1 >= v.totalTurns ? 'lastTurn' : 'nextTurn', { s: secs }) : `⏱ ${secs}`;
    const tense = v.phase === 'draw' && v.playing && (v.drawer === me || !v.word);
    if (tense && secs <= 5 && secs > 0 && secs !== lastTick) { lastTick = secs; ctx.sfx.tick(); }
  }
  const clockInt = setInterval(() => { if (!el.isConnected) { clearInterval(clockInt); return; } drawClock(); }, 250);

  // ---------- sounds and moments, by comparing with the previous view ----------
  const seenTips = JSON.parse(localStorage.getItem('dg-tips') || '{}');
  function tip(key) {
    if (seenTips[key]) return;
    seenTips[key] = 1;
    localStorage.setItem('dg-tips', JSON.stringify(seenTips));
    ctx.toast(t(key), 'ok');
  }
  function react(v) {
    const p = prev;
    if (!p) { lastChatN = v.chat.at(-1)?.n ?? 0; return; }
    if (v.phase === 'choose' && v.choices && !(p.phase === 'choose' && p.turnId === v.turnId)) { ctx.sfx.turn(); navigator.vibrate?.(60); }
    if (v.phase === 'draw' && p.phase !== 'draw') {
      ctx.sfx.deal(4);
      lastTick = -1;
      if (v.drawer === me) { tip('tipDraw'); color = 0; size = 1; toolsKey = ''; }
      else if (v.playing) { tip('tipGuess'); if (matchMedia('(pointer: fine)').matches) input.focus(); }
    }
    if (v.phase === 'draw' && p.phase === 'draw' && v.mask && p.mask && v.mask.filter(Boolean).length > p.mask.filter(Boolean).length) ctx.sfx.layoff();
    for (const m of v.chat) {
      if (m.n <= (p.chat.at(-1)?.n ?? 0)) continue;
      if (m.k === 'correct') {
        if (m.p === me) { ctx.sfx.bonus(); navigator.vibrate?.(40); confetti(50); }
        else ctx.sfx.join();
      } else if (m.k === 'guess' && m.p === me && m.close) { ctx.sfx.pop(); navigator.vibrate?.([20, 40, 20]); }
    }
    if (v.phase === 'reveal' && p.phase === 'draw') {
      setTimeout(() => (v.turnResult.all ? ctx.sfx.finish() : ctx.sfx.meld()), 150);
      if (v.turnResult.all && v.turnResult.drawer === me) confetti(60);
    }
    if (v.phase === 'ended' && p.phase !== 'ended') {
      resultHidden = false;
      setTimeout(() => ctx.sfx.fanfare(), 300);
      setTimeout(() => confetti(160), 500);
    }
    if (v.phase !== 'ended' && p.phase === 'ended') resultHidden = false;
  }

  // keep phones awake during the game (dropping the connection mid-turn is no fun)
  let lock = null;
  const wake = async () => { try { if (document.visibilityState === 'visible' && el.isConnected) lock = await navigator.wakeLock?.request('screen'); } catch {} };
  wake();
  document.addEventListener('visibilitychange', wake);

  const ro = new ResizeObserver(() => { if (el.isConnected) sizeCanvas(); else ro.disconnect(); });
  ro.observe(q('.dg-board'));

  return {
    refresh() { toolsKey = ''; const o = q('.dg-over'); o.dataset.kind = ''; draw(); },
    live,
    update(v, r, info) {
      roomPlayers = Object.fromEntries(r.players.map((p) => [p.pid, p]));
      me = info.pid; isHost = info.isHost;
      if (!v) return;
      view = v;
      react(v);
      prev = v;
      draw();
    },
  };
}
