// Day & Night game screen. Receives the player's view from the host and sends actions.
import { COLORS, isWild } from './engine.js';
import { RULES } from './text.js';
import { avatar, confetti } from '../../js/fx.js';
import { t as tr, getLang } from '../../js/i18n.js';

const t = (k, v) => tr('dn_' + k, v);
const EMOJI = ['👏', '😂', '😱', '🔥', '😭', '🌞', '🌚', '😈'];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Colour symbols (shape + colour, so the cards also work for colour-blind players). ︎ = text style, not emoji.
export const SYM = { sun: '☀︎', sky: '☁︎', leaf: '♣︎', berry: '♥︎', moon: '☾', star: '✦', ember: '▲', rose: '◆' };
export const GLYPH = { nap: '💤', boom: '⇄', gift: '+1', eclipse: '🌗', rainbow: '🌈', rainbow2: '+2', howl: '🐺', storm: '+5', moonlight: '✨', nova: '💥' };
const label = (f) => (typeof f.v === 'number' ? String(f.v) : GLYPH[f.v]);
export const cardName = (f) => {
  if (f.c == null) return t('v_' + f.v);
  return `${t('c_' + f.c)} ${typeof f.v === 'number' ? f.v : t('v_' + f.v)}`;
};
const colorChip = (c) => (c ? `<span class="dn-dot c-${c}">${SYM[c]}</span>` : '<span class="dn-dot c-wild">✺</span>');

function loadCss() {
  if (document.getElementById('dn-css')) return;
  const l = document.createElement('link');
  l.id = 'dn-css'; l.rel = 'stylesheet'; l.href = new URL('./daynight.css', import.meta.url).href;
  document.head.appendChild(l);
}

export function cardHtml(f, { cls = '', attrs = '' } = {}) {
  const kind = f.c ?? 'wild';
  const lab = label(f);
  const long = lab.length > 1 && typeof f.v === 'number' ? '' : typeof f.v === 'number' ? '' : 'act';
  return `<div class="dn-card c-${kind} ${long} ${cls}" ${attrs}>
    <span class="dn-corner tl">${lab}</span><span class="dn-corner br">${lab}</span>
    <span class="dn-oval"><span class="dn-big">${lab}</span></span>
    ${f.c ? `<span class="dn-sym">${SYM[f.c]}</span>` : ''}</div>`;
}
const chipHtml = (f) => `<i class="dn-chip c-${f.c ?? 'wild'}">${label(f)}</i>`;

export function logText(e, names) {
  const p = esc(names[e.p] ?? '?');
  switch (e.k) {
    case 'played': return e.color ? t('l_playedWild', { p, card: cardName(e.f), col: t('c_' + e.color) }) : t('l_played', { p, card: cardName(e.f) });
    case 'caught': return t('l_caught', { p, t: esc(names[e.t] ?? '?'), n: e.n });
    case 'eclipse': return t('l_eclipse', { p, side: t('side_' + e.side) });
    default: return t('l_' + e.k, { ...e, p });
  }
}

export function mount(el, ctx) {
  loadCss();
  let view = null;
  let me = null;
  let isHost = false;
  let roomPlayers = {};
  let wildPick = null; // id of the wild card waiting for a colour
  let shoutNext = false;
  let showLog = false;
  let resultHidden = false;
  let prev = null;
  let anim = { land: false, newHand: new Set(), flip: false };
  let lastTick = -1;
  let modalKind = null;
  let modalHtml = '';
  let shownFlip = -1;
  const timers = [];
  let hintSeen = localStorage.getItem('dn-hint') === '1';

  el.innerHTML = `<div class="sl dn day">
    <div class="sl-top"><div class="sl-round"></div><div class="sl-seats"></div></div>
    <div class="sl-table dn-table"><div class="dn-board"></div><div class="dn-eclipse hidden"></div></div>
    <div class="sl-timer"><i></i></div>
    <div class="sl-ticker"></div>
    <div class="sl-prompt"></div>
    <div class="sl-actions"></div>
    <div class="sl-handbar"><span class="sl-handinfo"></span><span class="sl-tools"></span></div>
    <div class="sl-hand dn-hand"></div>
    <div class="sl-emotes">${EMOJI.map((e) => `<button class="emo-btn" data-emo="${e}">${e}</button>`).join('')}</div>
    <div class="sl-log hidden"></div>
    <div class="d-modal hidden"></div>
  </div>`;
  const q = (s) => el.querySelector(s);
  const root = q('.dn');

  const myTurn = () => view && view.phase !== 'ended' && view.turn === me && view.hand;

  // ---------- input ----------
  el.addEventListener('click', (e) => {
    const tg = e.target.closest('[data-card],[data-act],[data-x],[data-emo],[data-color]');
    if (!tg || !view) return;
    if (tg.dataset.emo) { ctx.emote?.(tg.dataset.emo); return; }
    if (tg.dataset.card) {
      const id = +tg.dataset.card;
      const c = view.hand?.find((h) => h.id === id);
      if (!c || !myTurn()) return;
      if (!c.ok) {
        ctx.sfx.error();
        if (!reduced()) { tg.classList.remove('nope'); void tg.offsetWidth; tg.classList.add('nope'); }
        ctx.toast?.(t(view.phase === 'drawn' ? 'onlyDrawn' : view.pendingDraw ? 'mustStack' : 'noMatch'));
        return;
      }
      if (!hintSeen) { hintSeen = true; localStorage.setItem('dn-hint', '1'); }
      if (isWild(c)) { wildPick = id; ctx.sfx.click(); draw(); return; }
      play(id);
      return;
    }
    if (tg.dataset.color) { if (wildPick != null) play(wildPick, tg.dataset.color); return; }
    if (tg.dataset.act) { doAct(tg.dataset.act); return; }
    if (tg.dataset.x) {
      const x = tg.dataset.x;
      if (x === 'log') showLog = !showLog;
      if (x === 'rules') { openModal(RULES[getLang()] + `<button class="btn primary" data-x="close">${t('gotIt')}</button>`, 'rules'); return; }
      if (x === 'close') closeModal();
      if (x === 'next') { ctx.host('nextRound'); return; }
      if (x === 'end') { if (confirm(t('endConfirm'))) ctx.host('endGame'); return; }
      if (x === 'hideResult') { resultHidden = true; closeModal(); }
      if (x === 'showResult') resultHidden = false;
      if (x === 'shoutNext') { shoutNext = !shoutNext; ctx.sfx.click(); }
      if (x === 'cancelWild') wildPick = null;
      draw();
    }
  });

  function send(a) {
    q('.sl-actions').innerHTML = ''; // no double taps while the host answers
    ctx.act(a);
  }
  function play(id, color) {
    const a = { type: 'play', id };
    if (color) a.color = color;
    if (shoutNext && view.hand.length === 2) a.shout = true;
    wildPick = null;
    shoutNext = false;
    ctx.sfx.play(1);
    navigator.vibrate?.(10);
    const node = q(`[data-card="${id}"]`);
    if (node && !reduced()) node.classList.add('going');
    send(a);
  }
  function doAct(kind) {
    if (kind === 'draw') { if (!myTurn() || view.phase !== 'play') return; ctx.sfx.draw(); send({ type: 'draw' }); }
    if (kind === 'keep') { ctx.sfx.pass(); send({ type: 'keep' }); }
    if (kind === 'playDrawn') {
      const c = view.hand.find((h) => h.id === view.drawn);
      if (c && isWild(c)) { wildPick = c.id; draw(); return; }
      play(view.drawn);
    }
    if (kind === 'shout') { ctx.sfx.bonus(); navigator.vibrate?.(30); send({ type: 'shout' }); }
    if (kind === 'catch') { ctx.sfx.siren(); navigator.vibrate?.([30, 40, 30]); send({ type: 'catch' }); }
  }

  function openModal(html, kind) {
    const m = q('.d-modal');
    if (kind === modalKind && html === modalHtml && !m.classList.contains('hidden')) return;
    modalHtml = html;
    if (modalKind !== kind || m.classList.contains('hidden')) m.innerHTML = `<div class="d-modal-box sl-box">${html}</div>`;
    else m.querySelector('.d-modal-box').innerHTML = html;
    m.classList.remove('hidden');
    modalKind = kind;
  }
  function closeModal() { q('.d-modal').classList.add('hidden'); modalKind = null; }

  // ---------- timer ----------
  function drawTimer() {
    const bar = q('.sl-timer');
    const dl = view?.deadline;
    if (!dl || view.phase === 'ended') { bar.classList.add('off'); return; }
    const total = view.deadlineLen || 30000;
    const left = Math.max(0, dl - Date.now());
    bar.classList.remove('off');
    const mine = myTurn();
    bar.classList.toggle('mine', !!mine);
    bar.classList.toggle('low', left < 6000);
    bar.querySelector('i').style.transform = `scaleX(${Math.min(1, left / total)})`;
    const secs = Math.ceil(left / 1000);
    const tag = q('.sl-seat.turn .sl-clock');
    if (tag) tag.textContent = t('timeLeft', { s: secs });
    if (mine && secs <= 5 && secs > 0 && secs !== lastTick) { lastTick = secs; ctx.sfx.tick(); }
  }

  // ---------- render ----------
  function handRows(n) {
    const box = q('.sl-hand');
    const w = Math.max(240, box.clientWidth - 16);
    const cw = parseFloat(getComputedStyle(box).getPropertyValue('--cw')) || 52;
    let rows = 1;
    const per = () => Math.ceil(n / rows);
    while (per() > 1 && (w - cw) / (per() - 1) < cw * 0.5 && rows < 3) rows++;
    const k = per();
    const stepX = k > 1 ? Math.min(cw + 6, (w - cw) / (k - 1)) : cw;
    return { rows, per: k, overlap: cw - stepX };
  }

  function draw() {
    if (!view) return;
    const v = view;
    const names = Object.fromEntries(v.players.map((p) => [p.id, p.name]));
    const hand = v.hand ?? [];
    if (wildPick != null && !hand.some((h) => h.id === wildPick && h.ok)) wildPick = null;
    if (hand.length !== 2) shoutNext = false;
    root.classList.toggle('night', v.side === 'night');
    root.classList.toggle('day', v.side === 'day');

    // top bar
    q('.sl-round').innerHTML = `${v.opts.rounds ? t('roundOf', { n: v.round, m: v.opts.rounds }) : t('round', { n: v.round })}
      <span class="dn-sidetag">${v.side === 'day' ? '☀️' : '🌙'} ${t('side_' + v.side)}</span>
      <span class="muted small">${t('lowWins')}</span>`;
    q('.sl-seats').innerHTML = v.players.map((p) => {
      const rp = roomPlayers[p.id] ?? { pid: p.id };
      let status = '';
      if (p.turn) status = `<span class="sl-clock"></span>${rp.bot ? ` <span class="thinking">${t('thinking')}<span class="dots"><i>.</i><i>.</i><i>.</i></span></span>` : ''}`;
      if (p.cards === 1) status += v.unsaid === p.id ? ` <span class="sl-tag dn-unsaid">${t('tagUnsaid')}</span>` : ` <span class="sl-tag dn-one">${t('tagOne')}</span>`;
      const backs = p.backs ? `<div class="dn-backs" title="${esc(t('theirBack'))}">${p.backs.slice(0, 12).map(chipHtml).join('')}${p.backs.length > 12 ? `<i class="dn-more">+${p.backs.length - 12}</i>` : ''}</div>` : '';
      return `<div class="sl-seat ${p.turn ? 'turn' : ''} ${p.id === me ? 'me' : ''} ${rp.connected === false ? 'offline' : ''}" data-seat-of="${esc(p.id)}">
        ${avatar(rp, 'sm')}
        <div class="sl-seat-txt">
          <div class="n">${esc(p.name)}${p.id === me ? ' ' + tr('you') : ''}</div>
          <div class="s"><b class="dn-count">🂠 ${p.cards}</b> · <b>${p.total}</b> ${t('pts')} ${status}</div>
          ${backs}
        </div>
      </div>`;
    }).join('');

    // table: draw pile (its back shows the other side of the top card), pile, colour to match, direction
    const dirCls = v.dir === 1 ? 'cw' : 'ccw';
    const canDraw = myTurn() && v.phase === 'play';
    const lp = v.lastPlay;
    const under = v.under.map((f, i) => cardHtml(f, { cls: 'under', attrs: `style="--r:${((i * 41 + v.discardCount * 13) % 24) - 12}deg"` })).join('');
    q('.dn-board').innerHTML = `
      <div class="dn-dir ${dirCls}" title="${t(v.dir === 1 ? 'dirCw' : 'dirCcw')}">${v.dir === 1 ? '↻' : '↺'}</div>
      <div class="dn-piles">
        <button class="dn-drawpile ${canDraw ? 'can' : ''}" data-act="draw" ${canDraw ? '' : 'tabindex="-1"'}>
          ${v.drawBack ? cardHtml(v.drawBack, { cls: 'back-side' }) : '<div class="dn-card empty"></div>'}
          <span class="dn-pilelabel">${t('drawPile', { n: v.drawCount })}</span>
        </button>
        <div class="dn-discard">
          ${under}
          ${v.top ? cardHtml(v.top, { cls: `topc ${anim.land ? 'land' : ''}`, attrs: `style="--r:${(v.discardCount * 17) % 14 - 7}deg"` }) : ''}
          ${lp && anim.land ? `<span class="dn-by">${avatar(roomPlayers[lp.p] ?? { pid: lp.p }, 'xs')}</span>` : ''}
        </div>
      </div>
      <div class="dn-match">${t('toMatch')}: ${v.color ? `${colorChip(v.color)} <b>${t('c_' + v.color)}</b>` : `${colorChip(null)} <b>${t('anyColor')}</b>`}
        ${v.top && v.color ? ` · <b>${label(v.top)}</b>` : ''}
        ${v.pendingDraw ? ` <span class="dn-pending">+${v.pendingDraw.n}</span>` : ''}</div>`;

    // prompt + actions
    let prompt = '';
    let actions = '';
    const others = v.unsaid && v.unsaid !== me && v.hand;
    if (v.phase === 'ended') prompt = '';
    else if (!v.hand) prompt = t('pWatching', { p: esc(names[v.turn]) });
    else if (v.unsaid === me) {
      prompt = t('pOneLeft');
      actions = `<button class="btn dn-shout" data-act="shout">${t('bShout')}</button>`;
    } else if (wildPick != null && myTurn()) {
      prompt = t('pColor');
      actions = `<div class="dn-colors">${COLORS[v.side].map((c) => `<button class="dn-colorbtn c-${c}" data-color="${c}"><span>${SYM[c]}</span>${t('c_' + c)}</button>`).join('')}</div>
        <button class="btn small" data-x="cancelWild">${t('cancel')}</button>`;
    } else if (myTurn() && v.phase === 'drawn') {
      prompt = t('pDrawn');
      const c = hand.find((h) => h.id === v.drawn);
      actions = `${c ? cardHtml(c, { cls: 'mini' }) : ''}<button class="btn primary" data-act="playDrawn">${t('bPlayIt')}</button>
        <button class="btn warn" data-act="keep">${t('bKeep')}</button>`;
    } else if (myTurn()) {
      const any = hand.some((h) => h.ok);
      prompt = v.pendingDraw ? t('pStack', { n: v.pendingDraw.n }) : any ? t('pYour') : t('pYourNone');
      if (!hintSeen && any) prompt += `<br><small class="dn-hint">${t('hintTap')}</small>`;
      actions = `<button class="btn ${any ? 'warn' : 'primary'} big-play" data-act="draw">${v.pendingDraw ? t('bTake', { n: v.pendingDraw.n }) : t('bDraw')}</button>`;
      if (hand.length === 2 && v.opts.lastStar > 0) actions += `<button class="btn dn-pre ${shoutNext ? 'on' : ''}" data-x="shoutNext">${shoutNext ? t('shoutOn') : t('bShoutPre')}</button>`;
    } else prompt = t('pWaiting', { p: esc(names[v.turn]) });
    if (others && v.phase !== 'ended') {
      prompt = t('pCatch', { p: esc(names[v.unsaid]) }) + (prompt ? `<br><small class="muted">${prompt}</small>` : '');
      actions = `<button class="btn dn-catch" data-act="catch">${t('bCatch', { p: esc(names[v.unsaid]) })}</button>` + actions;
    }
    q('.sl-prompt').innerHTML = prompt;
    q('.sl-actions').innerHTML = actions;
    q('.sl-ticker').innerHTML = v.log.slice(-2).map((e, i, arr) => `<div class="${i === arr.length - 1 ? 'latest' : ''}">${logText(e, names)}</div>`).join('');

    // hand
    q('.sl-handinfo').innerHTML = v.hand ? t('yourHand', { n: hand.length }) : '';
    q('.sl-tools').innerHTML = `<button class="btn small" data-x="rules">${t('rules')}</button> <button class="btn small" data-x="log">${t('log')}</button>${isHost ? ` <button class="btn small danger" data-x="end">${t('endGame')}</button>` : ''}`;
    const { rows, per, overlap } = handRows(hand.length);
    const box = q('.sl-hand');
    box.style.setProperty('--ov', overlap + 'px');
    let k = 0;
    const out = [];
    for (let r = 0; r < rows; r++) out.push(hand.slice(r * per, (r + 1) * per));
    const turnNow = myTurn();
    box.innerHTML = out.map((row) => `<div class="sl-row">${row.map((c) => {
      const cls = [turnNow && c.ok ? 'ok' : '', turnNow && !c.ok ? 'dim' : '', !turnNow ? 'idle' : '', wildPick === c.id ? 'sel' : '', c.id === v.drawn ? 'drawn' : '',
        anim.flip ? 'flipin' : anim.newHand.has(c.id) ? 'deal-in' : ''].join(' ');
      return cardHtml(c, { cls, attrs: `data-card="${c.id}" style="--k:${k++}"` });
    }).join('')}</div>`).join('');

    // log
    const log = q('.sl-log');
    log.classList.toggle('hidden', !showLog);
    log.innerHTML = v.log.slice().reverse().map((e) => `<div>${logText(e, names)}</div>`).join('');

    if (v.phase === 'ended' && v.result && !resultHidden) openModal(resultHtml(v, names), 'result');
    else if (v.phase === 'ended' && resultHidden) q('.sl-prompt').innerHTML = `<button class="btn small" data-x="showResult">${t('showScores')}</button>`;
    else if (modalKind === 'result') closeModal();

    anim = { land: false, newHand: new Set(), flip: false };
    drawTimer();
  }

  // ---------- the Eclipse: the table turns over ----------
  function eclipse(v) {
    const box = q('.dn-eclipse');
    timers.splice(0).forEach(clearTimeout);
    const night = v.side === 'night';
    box.className = `dn-eclipse ${night ? 'to-night' : 'to-day'}`;
    box.innerHTML = `<div class="dn-orb"><span class="sun">☀️</span><span class="moon">🌑</span></div>
      <div class="dn-ec-title">${t('eclipseTitle')}</div>
      <div class="dn-ec-sub">${t(night ? 'toNight' : 'toDay')}</div>`;
    ctx.sfx.revolution();
    for (let i = 0; i < 5; i++) timers.push(setTimeout(() => ctx.sfx.flip(), 500 + i * 90));
    navigator.vibrate?.([40, 60, 40]);
    timers.push(setTimeout(() => box.classList.add('hidden'), reduced() ? 900 : 2000));
  }

  function resultHtml(v, names) {
    const res = v.result;
    const rows = res.rows;
    const final = res.sessionOver;
    const standings = final ? rows.slice().sort((a, b) => a.grandTotal - b.grandTotal) : null;
    const podium = final ? `<div class="podium">${[1, 0, 2].map((i) => standings[i] ? `
      <div class="pod p${i + 1}" style="--d:${[2, 3, 1][i]}">${avatar(roomPlayers[standings[i].id] ?? { pid: standings[i].id })}
        <b>${esc(standings[i].name)}</b><span>${standings[i].grandTotal} ${t('pts')}</span><div class="step">${i + 1}</div></div>` : '').join('')}</div>` : '';
    const awV = (a) => (a.k === 'aw_hoard' || a.k === 'aw_storm' ? t('awCards', { v: a.v }) : t('awV', { v: a.v }));
    const awards = final && res.awards?.length ? `<div class="awards">${res.awards.map((a, i) => `<div class="award" style="--d:${i}">${t(a.k)} <b>${esc(names[a.p] ?? '?')}</b> <small>${awV(a)}</small></div>`).join('')}</div>` : '';
    return `
      <div class="trophy">${final ? '🏆' : res.winner === me ? '🥳' : v.side === 'night' ? '🌙' : '☀️'}</div>
      <h2 class="center">${final ? t('resFinal') : t('resRound', { n: v.round })}</h2>
      ${final ? podium : `<p class="center sl-news">${t('winner', { p: esc(names[res.winner] ?? '?') })}</p>`}
      <p class="center muted small">${t('lowWins')}</p>
      <ol class="sl-ranks">
        ${rows.map((r, i) => `<li style="--d:${rows.length - i}" class="${r.id === me ? 'me' : ''}">
          <span class="pl">${r.place + 1}</span> ${avatar(roomPlayers[r.id] ?? { pid: r.id }, 'xs')}
          <span class="nm">${esc(r.name)} <small class="muted">(${t('left', { n: r.left })})</small>
            <span class="dn-left">${r.hand.slice(0, 10).map(chipHtml).join('')}</span></span>
          <span class="gain">${t('ptsGain', { n: r.points })}</span>
          <b class="tot">${r.grandTotal}</b></li>`).join('')}
      </ol>
      ${awards}
      <div class="row center">
        ${isHost ? `<button class="btn primary" data-x="next">${final ? t('playAgain') : t('nextRound')}</button>${final ? ` <button class="btn" data-x="end">${t('backLobby')}</button>` : ''}` : `<span class="muted">${t('waitNext')}</span>`}
        <button class="btn" data-x="hideResult">${t('seeTable')}</button>
      </div>`;
  }

  // ---------- updates from the host ----------
  function react(v, info) {
    const p = prev;
    if (!p || p.round !== v.round) {
      anim.newHand = new Set((v.hand ?? []).map((h) => h.id));
      ctx.sfx.deal(8);
      resultHidden = false;
      lastTick = -1;
      shownFlip = v.flips;
      return;
    }
    const before = new Set((p.hand ?? []).map((h) => h.id));
    anim.newHand = new Set((v.hand ?? []).filter((h) => !before.has(h.id)).map((h) => h.id));
    if (anim.newHand.size >= 2) ctx.sfx.deal(Math.min(anim.newHand.size, 8));
    else if (anim.newHand.size === 1 && v.lastPlay?.no === p.lastPlay?.no) ctx.sfx.card();
    if (v.lastPlay && v.lastPlay.no !== p.lastPlay?.no) {
      anim.land = true;
      const f = v.lastPlay.face;
      if (v.lastPlay.p !== info.pid) ctx.sfx.play(1);
      if (f.v === 'storm' || f.v === 'nova') setTimeout(() => ctx.sfx.slam(), 120);
      else if (f.v === 'gift' || f.v === 'rainbow2') setTimeout(() => ctx.sfx.pop(), 120);
      else if (f.v === 'nap' || f.v === 'howl') setTimeout(() => ctx.sfx.pass(), 120);
      if (f.v === 'nova' && !reduced()) { root.classList.remove('shake'); void root.offsetWidth; root.classList.add('shake'); }
    }
    if (v.flips !== shownFlip) {
      shownFlip = v.flips;
      anim.flip = true;
      eclipse(v);
    }
    const last = v.log[v.log.length - 1];
    if (last && last !== p.log[p.log.length - 1] && JSON.stringify(last) !== JSON.stringify(p.log[p.log.length - 1])) {
      if (last.k === 'shouted') ctx.sfx.bonus();
      if (last.k === 'caught') { ctx.sfx.siren(); if (last.t === info.pid) navigator.vibrate?.([80, 50, 80]); }
    }
    if (v.unsaid && v.unsaid !== info.pid && p.unsaid !== v.unsaid && v.hand) navigator.vibrate?.(20);
    if (v.phase === 'ended' && p.phase !== 'ended') {
      setTimeout(() => (v.result.sessionOver ? ctx.sfx.fanfare() : v.result.winner === info.pid ? ctx.sfx.knock() : ctx.sfx.lose()), 350);
      if (v.result.winner === info.pid || v.result.sessionOver) setTimeout(() => confetti(v.result.sessionOver ? 180 : 100), 600);
    }
    const myTurnNow = v.phase === 'play' && v.turn === info.pid;
    const myTurnBefore = p.phase !== 'ended' && p.turn === info.pid;
    if (myTurnNow && !myTurnBefore) {
      setTimeout(() => ctx.sfx.turn(), 250);
      navigator.vibrate?.(60);
      lastTick = -1;
    }
  }

  const timerInt = setInterval(() => { if (view && el.isConnected) drawTimer(); else if (!el.isConnected) clearInterval(timerInt); }, 250);
  window.addEventListener('resize', () => { if (view && el.isConnected) draw(); });

  return {
    refresh() { draw(); },
    update(v, r, info) {
      roomPlayers = Object.fromEntries(r.players.map((p) => [p.pid, p]));
      me = info.pid; isHost = info.isHost;
      if (!v) return;
      react(v, info);
      if (prev && (prev.turn !== v.turn || prev.phase !== v.phase)) wildPick = null;
      prev = v;
      view = v;
      draw();
    },
  };
}
