// Cheat game screen. Receives the player's view from the host and sends actions.
import { RANKS, fits, isJoker, sortCards, MAX_PLAY } from './engine.js';
import { RULES } from './text.js';
import { avatar, confetti } from '../../js/fx.js';
import { t as tr, getLang } from '../../js/i18n.js';

const t = (k, v) => tr('ch_' + k, v);
const SUIT_SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
const EMOJI = ['👏', '😂', '😱', '🔥', '😭', '👑', '🙏', '😈'];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// the game's own stylesheet, loaded once
function loadCss() {
  if (document.getElementById('ch-css')) return;
  const l = document.createElement('link');
  l.id = 'ch-css'; l.rel = 'stylesheet'; l.href = new URL('./cheat.css', import.meta.url).href;
  document.head.appendChild(l);
}

function cardHtml(c, { cls = '', attrs = '' } = {}) {
  if (isJoker(c)) return `<div class="card joker ${cls}" ${attrs}><span class="corner"><span class="cr">★</span></span><span class="pip">🃏</span></div>`;
  const r = c.slice(0, -1);
  const s = c.slice(-1);
  const red = s === 'H' || s === 'D';
  return `<div class="card ${red ? 'red' : 'black'} ${cls}" ${attrs}>
    <span class="corner"><span class="cr">${r}</span><span class="cs">${SUIT_SYM[s]}</span></span>
    <span class="pip">${SUIT_SYM[s]}</span></div>`;
}
const backHtml = (cls = '', attrs = '') => `<div class="card back ${cls}" ${attrs}></div>`;

// "Aces", "7s" in English (one: "Ace", "7"); the plain rank in Thai
export function rankName(r, n = 2) {
  const R = RANKS[r];
  const k = (n === 1 ? 'r_' : 'rp_') + R;
  const named = tr('ch_' + k);
  if (named !== 'ch_' + k) return named;
  return n === 1 ? R : t('rpN', { r: R });
}
const claimText = (n, r) => t('claimSay', { n, r: rankName(r, n) });

export function logText(e, names) {
  const p = esc(names[e.p] ?? '?');
  const n = (id) => esc(names[id] ?? '?');
  switch (e.k) {
    case 'played': return t(e.last ? 'l_playedLast' : 'l_played', { p, n: e.n, r: rankName(e.r, e.n) });
    case 'caughtLie': case 'wrongCall': return t('l_' + e.k, { p, by: n(e.by), loser: n(e.loser), n: e.n });
    case 'pileAside': return t('l_pileAside', { p, n: e.n });
    case 'quad': return t('l_quad', { p, r: rankName(e.r) });
    default: return t('l_' + e.k, { ...e, p });
  }
}

export function mount(el, ctx) {
  loadCss();
  let view = null;
  let me = null;
  let isHost = false;
  let roomPlayers = {};
  let sel = new Set();
  let pickRank = null;
  let showLog = false;
  let resultHidden = false;
  let prev = null;
  let anim = { land: false, newHand: new Set() };
  let timerInt = null;
  let lastTick = -1;
  let modalKind = null;
  let shownReveal = 0; // reveal number already drawn
  const timers = [];
  let hintSeen = localStorage.getItem('ch-hint') === '1';

  el.innerHTML = `<div class="sl ch">
    <div class="sl-top"><div class="sl-round"></div><div class="sl-seats"></div></div>
    <div class="sl-table ch-table"><div class="ch-pile"></div><div class="ch-reveal hidden"></div></div>
    <div class="sl-timer"><i></i></div>
    <div class="sl-ticker"></div>
    <div class="sl-prompt"></div>
    <div class="ch-ranks"></div>
    <div class="sl-actions"></div>
    <div class="sl-handbar"><span class="sl-handinfo"></span><span class="sl-tools"></span></div>
    <div class="sl-hand"></div>
    <div class="sl-emotes">${EMOJI.map((e) => `<button class="emo-btn" data-emo="${e}">${e}</button>`).join('')}</div>
    <div class="sl-log hidden"></div>
    <div class="d-modal hidden"></div>
  </div>`;
  const q = (s) => el.querySelector(s);

  const myTurn = () => view && view.phase === 'play' && view.turn === me && view.hand;
  const claimRank = () => (view.allowed.length === 1 ? view.allowed[0] : view.allowed.includes(pickRank) ? pickRank : null);
  const canCall = () => view && view.phase === 'challenge' && view.hand && view.waitingOn.includes(me);

  // ---------- input ----------
  el.addEventListener('click', (e) => {
    const tg = e.target.closest('[data-card],[data-act],[data-x],[data-emo],[data-rank]');
    if (!tg || !view) return;
    if (tg.dataset.emo) { ctx.emote?.(tg.dataset.emo); return; }
    if (tg.dataset.card) {
      if (!myTurn()) return;
      const c = tg.dataset.card;
      if (sel.has(c)) sel.delete(c);
      else if (sel.size < MAX_PLAY) sel.add(c);
      else { ctx.sfx.error(); return; }
      ctx.sfx.click();
      navigator.vibrate?.(8);
      if (!hintSeen) { hintSeen = true; localStorage.setItem('ch-hint', '1'); }
    } else if (tg.dataset.rank != null) {
      pickRank = +tg.dataset.rank;
      ctx.sfx.click();
    } else if (tg.dataset.act) {
      doAct(tg.dataset.act);
      return;
    } else if (tg.dataset.x) {
      const x = tg.dataset.x;
      if (x === 'log') showLog = !showLog;
      if (x === 'rules') { openModal(RULES[getLang()] + `<button class="btn primary" data-x="close">${t('gotIt')}</button>`, 'rules'); return; }
      if (x === 'close') closeModal();
      if (x === 'next') { ctx.host('nextRound'); return; }
      if (x === 'end') { if (confirm(t('endConfirm'))) ctx.host('endGame'); return; }
      if (x === 'hideResult') { resultHidden = true; closeModal(); }
      if (x === 'showResult') resultHidden = false;
    }
    draw();
  });

  function doAct(kind) {
    let a = null;
    if (kind === 'play') a = { type: 'play', cards: [...sel], rank: claimRank() };
    if (kind === 'pass') a = { type: 'pass' };
    if (kind === 'call') { a = { type: 'call' }; ctx.sfx.siren(); navigator.vibrate?.([30, 40, 30]); }
    if (kind === 'believe') a = { type: 'believe' };
    if (!a) return;
    sel.clear();
    q('.sl-actions').innerHTML = ''; // no double taps while the host answers
    draw();
    ctx.act(a);
  }

  let modalHtml = '';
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
    if (!dl || view.phase === 'ended' || view.phase === 'reveal') { bar.classList.add('off'); return; }
    const total = view.deadlineLen || 30000;
    const left = Math.max(0, dl - Date.now());
    bar.classList.remove('off');
    const mine = myTurn() || canCall();
    bar.classList.toggle('mine', !!mine);
    bar.classList.toggle('low', left < (view.phase === 'challenge' ? 2500 : 6000));
    bar.querySelector('i').style.transform = `scaleX(${Math.min(1, left / total)})`;
    const secs = Math.ceil(left / 1000);
    const tag = q('.sl-seat.turn .sl-clock');
    if (tag) tag.textContent = t('timeLeft', { s: secs });
    if (mine && secs <= (view.phase === 'challenge' ? 3 : 5) && secs > 0 && secs !== lastTick) { lastTick = secs; ctx.sfx.tick(); }
  }

  // ---------- render ----------
  function handRows(cards) {
    const box = q('.sl-hand');
    const w = Math.max(240, box.clientWidth - 16);
    const cw = parseFloat(getComputedStyle(box).getPropertyValue('--cw')) || 52;
    let rows = 1;
    const per = () => Math.ceil(cards.length / rows);
    while (per() > 1 && (w - cw) / (per() - 1) < cw * 0.5 && rows < 3) rows++;
    const n = per();
    const step = n > 1 ? Math.min(cw + 6, (w - cw) / (n - 1)) : cw;
    const out = [];
    for (let r = 0; r < rows; r++) out.push(cards.slice(r * n, (r + 1) * n));
    return { out, overlap: cw - step };
  }

  function draw() {
    if (!view) return;
    const v = view;
    const names = Object.fromEntries(v.players.map((p) => [p.id, p.name]));
    const hand = v.hand ?? [];
    sel = new Set([...sel].filter((c) => hand.includes(c)));
    if (!v.allowed.includes(pickRank)) pickRank = null;

    // top bar
    q('.sl-round').innerHTML = `${v.opts.rounds ? t('roundOf', { n: v.round, m: v.opts.rounds }) : t('round', { n: v.round })}`;
    q('.sl-seats').innerHTML = v.players.map((p) => {
      const rp = roomPlayers[p.id] ?? { pid: p.id };
      const claimant = v.phase === 'challenge' && v.claim?.p === p.id;
      let status = '';
      if (p.turn) status = `<span class="sl-clock"></span>${rp.bot ? ` <span class="thinking">${t('thinking')}<span class="dots"><i>.</i><i>.</i><i>.</i></span></span>` : ''}`;
      else if (claimant) status = p.cards === 0 ? `<span class="sl-tag ch-last">${t('tagLast')}</span>` : `<span class="sl-tag ch-sweat">🤞</span>`;
      else if (v.phase === 'challenge' && p.responded) status = `<span class="sl-tag pass">${t('tagBelieve')}</span>`;
      else if (v.phase === 'challenge') status = `<span class="sl-tag ch-think">🤔</span>`;
      const fan = Math.min(p.cards, 8);
      return `<div class="sl-seat ${p.turn || claimant ? 'turn' : ''} ${p.id === me ? 'me' : ''} ${rp.connected === false ? 'offline' : ''}" data-seat-of="${esc(p.id)}">
        ${avatar(rp, 'sm')}
        <div class="sl-seat-txt">
          <div class="n">${esc(p.name)}${p.id === me ? ' ' + tr('you') : ''}</div>
          <div class="s"><b>${p.total}</b> ${t('pts')}</div>
          <div class="s"><span class="mini-fan" style="--n:${fan}">${'<i></i>'.repeat(fan)}</span><b class="ch-count">${p.cards}</b> ${status}</div>
        </div>
      </div>`;
    }).join('');

    // table: the face-down pile + the claim
    const backs = Math.min(v.pileCount, 12);
    const last = v.pile[v.pile.length - 1];
    const lastFrom = v.pileCount - (last?.n ?? 0);
    const stack = Array.from({ length: backs }, (_, i) => {
      const k = v.pileCount - backs + i; // index in the pile
      const fresh = anim.land && k >= lastFrom;
      const rot = ((k * 37) % 21) - 10;
      return backHtml(fresh ? 'land' : '', `style="--r:${rot}deg;--x:${((k * 53) % 13) - 6}px;--y:${-i * 1.5}px;--i:${k - lastFrom}"`);
    }).join('');
    const showClaim = v.claim && v.pile.length && (v.phase === 'challenge' || v.phase === 'play');
    let need = '';
    if (v.phase === 'play') {
      need = v.allowed.length === 1 ? t('nextNeed', { r: rankName(v.allowed[0]) })
        : v.allowed.length === 13 ? t('leadFree') : t('nextNeed', { r: v.allowed.map((r) => RANKS[r]).join(' / ') });
    }
    q('.ch-pile').innerHTML = `
      <div class="ch-stack ${v.pileCount ? '' : 'empty'}">${stack || `<span class="ch-empty">${t('emptyPile')}</span>`}</div>
      <div class="ch-count-big">${v.pileCount ? t('pileN', { n: v.pileCount }) : ''}${v.dead ? ` · <span class="muted">${t('aside', { n: v.dead })}</span>` : ''}</div>
      ${showClaim ? `<div class="ch-claim ${anim.land ? 'pop' : ''} ${v.phase === 'challenge' ? 'live' : ''}">${avatar(roomPlayers[v.claim.p] ?? { pid: v.claim.p }, 'xs')} <b>${esc(names[v.claim.p] ?? '?')}:</b> <span>${claimText(v.claim.n, v.claim.rank)}</span></div>` : ''}
      ${need ? `<div class="ch-need">${need}</div>` : ''}`;
    drawReveal(v, names);

    // prompt + actions + rank picker
    let prompt = '';
    let actions = '';
    let ranks = '';
    if (v.phase === 'ended') prompt = '';
    else if (v.phase === 'reveal') prompt = '';
    else if (v.phase === 'challenge') {
      const c = v.claim;
      if (!v.hand) prompt = t('pCallYou', { p: esc(names[c.p]), n: c.n, r: rankName(c.rank, c.n) });
      else if (c.p === me) {
        prompt = t(v.lastMineTrue ? 'pCallMineTrue' : 'pCallMine');
      } else if (canCall()) {
        prompt = t('pCallYou', { p: esc(names[c.p]), n: c.n, r: rankName(c.rank, c.n) });
        actions = `<button class="btn ch-cheat" data-act="call">${t('bCheat')}</button>
          <button class="btn warn" data-act="believe">${t('bBelieve')}</button>`;
      } else prompt = t('pLetGo');
    } else if (!v.hand) prompt = t('pWatching', { p: esc(names[v.turn]) });
    else if (v.turn !== me) prompt = t('pWaiting', { p: esc(names[v.turn]) });
    else {
      const r = claimRank();
      const truthy = r != null && hand.some((c) => fits(c, r));
      if (v.allowed.length > 1) {
        prompt = v.canPass ? t('pYourFollow', { r: rankName(v.sameRank) }) : t('pYourChoose');
        ranks = `<span class="muted small">${t('claimAs')}</span> ${v.allowed.slice().sort((a, b) => a - b).map((x) => {
          const have = hand.filter((c) => fits(c, x)).length;
          return `<button class="ch-rank ${pickRank === x ? 'on' : ''} ${have ? 'have' : ''}" data-rank="${x}">${RANKS[x]}${have ? `<sup>${have}</sup>` : ''}</button>`;
        }).join('')}`;
      } else {
        prompt = v.canPass ? t('pYourFollow', { r: rankName(r) }) : t('pYour', { r: rankName(r) });
      }
      if (r != null) prompt += `<br><small class="muted">${truthy ? t('pTruthTip') : t('pNoTruth')}</small>`;
      if (!hintSeen) prompt += `<br><small class="ch-hint">${t('hintTap')}</small>`;
      const lie = r != null && [...sel].some((c) => !fits(c, r));
      const ok = sel.size >= 1 && sel.size <= MAX_PLAY && r != null;
      actions = `
        ${v.canPass ? `<button class="btn warn" data-act="pass">${t('bPass')}</button>` : ''}
        <button class="btn primary big-play ${lie ? 'ch-lie' : ''}" data-act="play" ${ok ? '' : 'disabled'}>${lie ? t('bPlayLie') : t('bPlay')}${ok ? ' · ' + claimText(sel.size, r) : ''}</button>`;
    }
    q('.sl-prompt').innerHTML = prompt;
    q('.ch-ranks').innerHTML = ranks;
    q('.sl-actions').innerHTML = actions;
    q('.sl-ticker').innerHTML = v.log.slice(-2).map((e, i, arr) => `<div class="${i === arr.length - 1 ? 'latest' : ''}">${logText(e, names)}</div>`).join('');

    // hand
    q('.sl-handinfo').innerHTML = v.hand ? t('yourHand', { n: hand.length }) : '';
    q('.sl-tools').innerHTML = `<button class="btn small" data-x="rules">${t('rules')}</button> <button class="btn small" data-x="log">${t('log')}</button>${isHost ? ` <button class="btn small danger" data-x="end">${t('endGame')}</button>` : ''}`;
    const r = myTurn() ? claimRank() : null;
    const sorted = sortCards(hand);
    const { out: rows, overlap } = handRows(sorted);
    let k = 0;
    q('.sl-hand').style.setProperty('--ov', overlap + 'px');
    q('.sl-hand').innerHTML = rows.map((row) => `<div class="sl-row">${row.map((c) => {
      const cls = [sel.has(c) ? 'sel' : '', r != null && fits(c, r) ? 'ch-true' : '', anim.newHand.has(c) ? 'deal-in' : '', !myTurn() ? 'idle' : ''].join(' ');
      return cardHtml(c, { cls, attrs: `data-card="${c}" ${anim.newHand.has(c) ? `style="--k:${k++}"` : ''}` });
    }).join('')}</div>`).join('');

    // log
    const log = q('.sl-log');
    log.classList.toggle('hidden', !showLog);
    log.innerHTML = v.log.slice().reverse().map((e) => `<div>${logText(e, names)}</div>`).join('');

    if (v.phase === 'ended' && v.result && !resultHidden) openModal(resultHtml(v, names), 'result');
    else if (v.phase === 'ended' && resultHidden) q('.sl-prompt').innerHTML = `<button class="btn small" data-x="showResult">${t('showScores')}</button>`;
    else if (modalKind === 'result') closeModal();

    anim = { land: false, newHand: new Set() };
    drawTimer();
  }

  // ---------- the reveal: drumroll, flip, verdict, pickup ----------
  function drawReveal(v, names) {
    const box = q('.ch-reveal');
    const rv = v.reveal;
    if (!rv || v.phase !== 'reveal') { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    if (shownReveal === rv.no) return; // already playing: don't restart the animation
    shownReveal = rv.no;
    timers.splice(0).forEach(clearTimeout);
    const roll = reduced() ? 0.2 : 1.1; // seconds of drumroll before the first card turns
    const step = 0.28;
    const verdictAt = roll + rv.cards.length * step + 0.25;
    const by = esc(names[rv.by] ?? '?');
    const caller = esc(names[rv.caller] ?? '?');
    const loser = esc(names[rv.loser] ?? '?');
    box.className = `ch-reveal ${rv.lie ? 'is-lie' : 'is-true'}`;
    box.style.setProperty('--verdict', verdictAt + 's');
    box.innerHTML = `
      <div class="ch-rv-head">${t('rvCalls', { c: caller, p: by })}</div>
      <div class="ch-rv-claim">${t('rvClaim', { p: by, n: rv.n, r: rankName(rv.rank, rv.n) })}</div>
      <div class="ch-rv-cards">${rv.cards.map((c, i) => `
        <div class="ch-flip ${fits(c, rv.rank) ? 'ok' : 'bad'}" style="--d:${roll + i * step}s">
          <div class="ch-face ch-backface">${backHtml()}</div>
          <div class="ch-face ch-front">${cardHtml(c)}</div>
        </div>`).join('')}</div>
      <div class="ch-stamp">${rv.lie ? t('rvLiar') + ' 🤥' : t('rvTruth') + ' 😇'}</div>
      <div class="ch-rv-pick">${rv.winsAfter ? t('rvWins', { p: by }) : t('rvPick', { p: loser, n: rv.pickup })}</div>`;
    // sounds and shakes in time with the CSS
    const at = (s, fn) => timers.push(setTimeout(fn, s * 1000));
    ctx.sfx.siren();
    at(0.35, () => ctx.sfx.drumroll(roll - 0.3));
    rv.cards.forEach((_, i) => at(roll + i * step, () => ctx.sfx.flip()));
    at(verdictAt, () => {
      if (rv.lie) ctx.sfx.liar(); else ctx.sfx.truth();
      if (!reduced()) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
      if (rv.loser === me) navigator.vibrate?.([80, 50, 80]);
      if (rv.lie ? rv.caller === me : rv.by === me) setTimeout(() => confetti(50), 100);
      burst(rv.lie ? ['🤥', '😂', '🚨'] : ['😇', '😱', '😬']);
    });
    at(verdictAt + 0.9, () => ctx.sfx.collect());
  }

  function burst(emojis) {
    if (reduced()) return;
    const tb = q('.ch-table');
    for (let i = 0; i < 10; i++) {
      const s = document.createElement('span');
      s.className = 'ch-burst';
      s.textContent = emojis[i % emojis.length];
      s.style.setProperty('--dx', (Math.random() * 260 - 130) + 'px');
      s.style.setProperty('--dy', (-60 - Math.random() * 120) + 'px');
      s.style.animationDelay = (i * 30) + 'ms';
      tb.appendChild(s);
      setTimeout(() => s.remove(), 1600);
    }
  }

  function resultHtml(v, names) {
    const res = v.result;
    const rows = res.rows;
    const final = res.sessionOver;
    const standings = final ? rows.slice().sort((a, b) => b.grandTotal - a.grandTotal) : null;
    const podium = final ? `<div class="podium">${[1, 0, 2].map((i) => standings[i] ? `
      <div class="pod p${i + 1}" style="--d:${[2, 3, 1][i]}">${avatar(roomPlayers[standings[i].id] ?? { pid: standings[i].id })}
        <b>${esc(standings[i].name)}</b><span>${standings[i].grandTotal} ${t('pts')}</span><div class="step">${i + 1}</div></div>` : '').join('')}</div>` : '';
    const awV = (a) => (a.k === 'aw_pickup' ? t('awCards', { v: a.v }) : a.k === 'aw_honest' ? t('awPct', { v: a.v }) : t('awV', { v: a.v }));
    const awards = final && res.awards?.length ? `<div class="awards">${res.awards.map((a, i) => `<div class="award" style="--d:${i}">${t(a.k)} <b>${esc(names[a.p] ?? '?')}</b> <small>${awV(a)}</small></div>`).join('')}</div>` : '';
    return `
      <div class="trophy">${final ? '🏆' : res.winner === me ? '🥳' : '🤥'}</div>
      <h2 class="center">${final ? t('resFinal') : t('resRound', { n: v.round })}</h2>
      ${final ? podium : `<p class="center sl-news">${t('winner', { p: esc(names[res.winner] ?? '?') })}</p>`}
      <ol class="sl-ranks">
        ${rows.map((r, i) => `<li style="--d:${rows.length - i}" class="${r.id === me ? 'me' : ''}">
          <span class="pl">${r.place + 1}</span> ${avatar(roomPlayers[r.id] ?? { pid: r.id }, 'xs')}
          <span class="nm">${esc(r.name)} <small class="muted">(${t('left', { n: r.left })})</small></span>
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
      anim.newHand = new Set(v.hand ?? []);
      ctx.sfx.deal(8);
      resultHidden = false;
      lastTick = -1;
      return;
    }
    const hand = v.hand ?? [];
    anim.newHand = new Set(hand.filter((c) => !(p.hand ?? []).includes(c)));
    if (v.phase === 'challenge' && p.phase !== 'challenge') {
      anim.land = true;
      ctx.sfx.facedown(v.claim.n);
      if (v.claim.p !== info.pid && v.hand) navigator.vibrate?.(20);
    }
    if (v.log.length && p.log.length && v.log[v.log.length - 1].k === 'pileAside' && p.log[p.log.length - 1].k !== 'pileAside') ctx.sfx.sweep();
    if (v.phase === 'ended' && p.phase !== 'ended') {
      setTimeout(() => (v.result.sessionOver ? ctx.sfx.fanfare() : v.result.winner === info.pid ? ctx.sfx.knock() : ctx.sfx.lose()), 350);
      if (v.result.winner === info.pid || v.result.sessionOver) setTimeout(() => confetti(v.result.sessionOver ? 180 : 100), 600);
    }
    const myTurnNow = v.phase === 'play' && v.turn === info.pid;
    const myTurnBefore = p.phase === 'play' && p.turn === info.pid;
    if (myTurnNow && !myTurnBefore) {
      setTimeout(() => ctx.sfx.turn(), 250);
      navigator.vibrate?.(60);
      lastTick = -1;
    }
    if (v.phase === 'challenge' && p.phase !== 'challenge') lastTick = -1;
  }

  timerInt = setInterval(() => { if (view && el.isConnected) drawTimer(); else if (!el.isConnected) clearInterval(timerInt); }, 250);
  window.addEventListener('resize', () => { if (view && el.isConnected) draw(); });

  // My own last play: was it all true? (known only to me, from my hand before and after)
  let myLastPlay = null;

  return {
    refresh() { draw(); },
    update(v, r, info) {
      roomPlayers = Object.fromEntries(r.players.map((p) => [p.pid, p]));
      me = info.pid; isHost = info.isHost;
      if (!v) return;
      if (prev && v.phase === 'challenge' && v.claim?.p === info.pid && prev.phase === 'play' && prev.hand && v.hand) {
        const played = prev.hand.filter((c) => !v.hand.includes(c));
        myLastPlay = played.every((c) => fits(c, v.claim.rank));
      }
      react(v, info);
      if (prev && (prev.turn !== v.turn || prev.phase !== v.phase)) { sel.clear(); pickRank = null; }
      prev = v;
      view = { ...v, lastMineTrue: myLastPlay };
      draw();
    },
  };
}

