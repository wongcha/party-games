// Pok Deng game screen. Receives the player's view from the host and sends actions.
import { BETS } from './engine.js';
import { RULES } from './text.js';
import { avatar, confetti } from '../../js/fx.js';
import { t as tr, card as pretty, getLang } from '../../js/i18n.js';

const t = (k, v) => tr('pd_' + k, v);
const SUIT_SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
const EMOJI = ['👏', '😂', '😱', '🔥', '😭', '👑', '🙏', '😈'];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const signed = (n) => (n > 0 ? '+' + n : String(n));

// Game styles live next to the game so they never clash with other games' CSS.
function ensureCss() {
  if (document.getElementById('pd-css')) return;
  const l = document.createElement('link');
  l.id = 'pd-css';
  l.rel = 'stylesheet';
  l.href = new URL('./style.css', import.meta.url).href;
  document.head.appendChild(l);
}

function cardHtml(c, { cls = '', attrs = '' } = {}) {
  const r = c.slice(0, -1);
  const s = c.slice(-1);
  const red = s === 'H' || s === 'D';
  return `<div class="card ${red ? 'red' : 'black'} ${cls}" ${attrs}>
    <span class="corner"><span class="cr">${r}</span><span class="cs">${SUIT_SYM[s]}</span></span>
    <span class="pip">${SUIT_SYM[s]}</span></div>`;
}
const backHtml = (cls = '', attrs = '') => `<div class="card back ${cls}" ${attrs}></div>`;

export function handLabel(e) {
  if (!e) return '';
  const name = e.kind === 'points' ? t(e.points === 1 ? 'k_point1' : 'k_points', { n: e.points }) : t('k_' + e.kind);
  const big = e.kind !== 'points';
  return `<span class="pd-hl ${big ? 'big' : ''} k-${e.kind}">${name}${e.deng > 1 ? ` <b class="pd-deng">${t('deng', { n: e.deng })}</b>` : ''}</span>`;
}

export function logText(e, names) {
  const p = esc(names[e.p] ?? '?');
  const d = e.deng > 1 ? ' ' + t('deng', { n: e.deng }) : '';
  switch (e.k) {
    case 'pok': return t('l_pok', { p, pts: e.pts, d, won: e.won });
    case 'dealerPok': return t('l_dealerPok', { p, pts: e.pts, d });
    case 'roundOver': return t('l_roundOver', { p, gain: signed(e.gain) });
    default: return t('l_' + e.k, { ...e, p });
  }
}

export function mount(el, ctx) {
  ensureCss();
  let view = null;
  let me = null;
  let isHost = false;
  let roomPlayers = {};
  let prev = null;
  let showLog = false;
  let resultHidden = false;
  let modalKind = null;
  let modalHtml = '';
  let revealUntil = 0;      // the staggered end-of-round reveal is playing until this time
  let revealTimer = null;
  let timerInt = null;
  let lastTick = -1;
  let sent = false;         // an action is on its way: block double taps until the view changes
  const flipped = new Set(); // `${round}:${card}` the player has squeezed open
  let anim = { deal: false, newCards: new Set(), reveal: false };

  el.innerHTML = `<div class="pd">
    <div class="pd-top"><div class="pd-round"></div><div class="pd-dealer-tag"></div></div>
    <div class="pd-seats"></div>
    <div class="pd-table"><div class="pd-dealer"></div></div>
    <div class="pd-timer"><i></i></div>
    <div class="pd-ticker"></div>
    <div class="pd-prompt"></div>
    <div class="pd-actions"></div>
    <div class="pd-me"></div>
    <div class="pd-bar"><span class="pd-mine"></span><span class="pd-tools"></span></div>
    <div class="pd-emotes">${EMOJI.map((e) => `<button class="emo-btn" data-emo="${e}">${e}</button>`).join('')}</div>
    <div class="pd-log hidden"></div>
    <div class="d-modal hidden"></div>
  </div>`;
  const q = (s) => el.querySelector(s);

  const fkey = (c) => `${view.round}:${c}`;
  const mePl = () => view.players.find((p) => p.id === me);
  const amPending = () => !!mePl()?.waiting;
  const allFlipped = () => (view.hand ?? []).every((c) => flipped.has(fkey(c)));

  // ---------- input ----------
  el.addEventListener('click', (e) => {
    const tg = e.target.closest('[data-flip],[data-act],[data-bet],[data-x],[data-emo]');
    if (!tg || !view) return;
    if (tg.dataset.emo) { ctx.emote?.(tg.dataset.emo); return; }
    if (tg.dataset.flip) {
      const k = fkey(tg.dataset.flip);
      if (!flipped.has(k)) { flipped.add(k); ctx.sfx.card(); navigator.vibrate?.(8); anim.flip = tg.dataset.flip; }
    } else if (tg.dataset.bet) {
      if (sent) return;
      sent = true;
      ctx.sfx.discard();
      ctx.act({ type: 'bet', amount: +tg.dataset.bet });
    } else if (tg.dataset.act) {
      if (sent) return;
      sent = true;
      ctx.act({ type: tg.dataset.act });
      setTimeout(() => { sent = false; }, 1500);
      return;
    } else if (tg.dataset.x) {
      const x = tg.dataset.x;
      if (x === 'flipAll') { (view.hand ?? []).forEach((c) => flipped.add(fkey(c))); ctx.sfx.deal(2); }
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

  function openModal(html, kind) {
    const m = q('.d-modal');
    if (kind === modalKind && html === modalHtml && !m.classList.contains('hidden')) return;
    modalHtml = html;
    if (modalKind !== kind || m.classList.contains('hidden')) m.innerHTML = `<div class="d-modal-box pd-box">${html}</div>`;
    else m.querySelector('.d-modal-box').innerHTML = html;
    m.classList.remove('hidden');
    modalKind = kind;
  }
  function closeModal() { q('.d-modal').classList.add('hidden'); modalKind = null; }

  // ---------- timer ----------
  function drawTimer() {
    const bar = q('.pd-timer');
    const dl = view?.deadline;
    if (!dl || view.phase === 'ended') { bar.classList.add('off'); return; }
    const secs0 = view.opts.pdTimer || 20;
    const total = (view.phase === 'bet' ? Math.max(10, secs0) : secs0) * 1000;
    const left = Math.max(0, dl - Date.now());
    const mine = amPending();
    bar.classList.remove('off');
    bar.classList.toggle('mine', mine);
    bar.classList.toggle('low', left < 5000);
    bar.querySelector('i').style.transform = `scaleX(${Math.min(1, left / total)})`;
    const secs = Math.ceil(left / 1000);
    el.querySelectorAll('.pd-clock').forEach((x) => { x.textContent = t('timeLeft', { s: secs }); });
    if (mine && secs <= 5 && secs > 0 && secs !== lastTick) { lastTick = secs; ctx.sfx.tick(); }
  }

  // ---------- render ----------
  function statusTag(p) {
    const rp = roomPlayers[p.id] ?? {};
    if (view.phase === 'ended') return '';
    if (p.choice === 'pok') return `<span class="pd-tag pok">${t('tPok')}</span>`;
    if (p.waiting) return `<span class="pd-clock"></span>${rp.bot ? ` <span class="thinking">${t('thinking')}<span class="dots"><i>.</i><i>.</i><i>.</i></span></span>` : ''}`;
    if (p.choice === 'draw') return `<span class="pd-tag drew">${t('tDrew')}</span>`;
    if (p.choice === 'stand') return `<span class="pd-tag stood">${t('tStood')}</span>`;
    return '';
  }

  // Small cards for another player's seat: faces once shown, backs otherwise.
  function seatCards(p, i) {
    if (!p.cards) return '';
    const reveal = view.phase === 'ended' && anim.reveal;
    if (p.shown) {
      return `<span class="pd-mini ${reveal ? 'reveal' : ''}" style="--d:${i}">${p.shown.map((c) => cardHtml(c, { cls: 'sm' })).join('')}</span>`;
    }
    return `<span class="pd-mini">${Array.from({ length: p.cards }, (_, k) => backHtml('sm', k === 2 && anim.newCards.has(p.id) ? 'data-new="1"' : '')).join('')}</span>`;
  }

  function resultBadge(p, i) {
    if (p.settled === null && !(view.phase === 'ended' && p.dealer)) return '';
    const res = view.result?.rows.find((r) => r.id === p.id);
    const n = p.dealer ? res?.gain ?? 0 : p.settled;
    const cls = n > 0 ? 'win' : n < 0 ? 'lose' : 'push';
    return `<span class="pd-delta ${cls}" style="--d:${i}">${n === 0 ? t('push') : signed(n)}</span>`;
  }

  function draw() {
    if (!view) return;
    const v = view;
    const names = Object.fromEntries(v.players.map((p) => [p.id, p.name]));
    const n = v.players.length;
    const mine = mePl();
    const iDeal = v.dealer === me;
    const dealer = v.players.find((p) => p.dealer);
    const revealing = v.phase === 'ended' && Date.now() < revealUntil;

    q('.pd-round').innerHTML = v.opts.pdRounds ? t('roundOf', { n: v.round, m: v.opts.pdRounds }) : t('round', { n: v.round });
    q('.pd-dealer-tag').innerHTML = t('dealerIs', { p: esc(iDeal ? t('you') : dealer.name) });

    // seats: everyone except me and the dealer (the dealer sits in the middle)
    const seatOrder = v.players.filter((p) => p.id !== me && !p.dealer);
    q('.pd-seats').innerHTML = seatOrder.map((p, i) => {
      const rp = roomPlayers[p.id] ?? { pid: p.id };
      return `<div class="pd-seat ${p.waiting ? 'turn' : ''} ${p.choice === 'pok' ? 'pok' : ''} ${rp.connected === false ? 'offline' : ''}" data-seat-of="${esc(p.id)}">
        ${avatar(rp, 'sm')}
        <div class="pd-seat-txt">
          <div class="n">${esc(p.name)}</div>
          <div class="s"><span class="pd-chips">🪙 ${p.chips}</span>${p.bet !== null ? ` <span class="pd-bet">${t('tBet', { n: p.bet })}</span>` : ''}</div>
          <div class="s">${seatCards(p, i + 1)} ${statusTag(p)} ${p.eval ? handLabel(p.eval) : ''}</div>
        </div>
        ${resultBadge(p, i + 1)}
      </div>`;
    }).join('');

    // dealer spot
    const drp = roomPlayers[dealer.id] ?? { pid: dealer.id };
    const dCards = iDeal ? '' : dealer.shown
      ? `<div class="pd-dcards ${v.phase === 'ended' && anim.reveal ? 'reveal' : ''}" style="--d:0">${dealer.shown.map((c) => cardHtml(c)).join('')}</div>`
      : `<div class="pd-dcards">${Array.from({ length: dealer.cards }, () => backHtml()).join('') || '<div class="card empty"></div><div class="card empty"></div>'}</div>`;
    const pot = v.players.reduce((s, p) => s + (p.bet ?? 0), 0);
    q('.pd-dealer').innerHTML = `
      <div class="pd-dhead" data-seat-of="${esc(dealer.id)}">${avatar(drp, 'sm')} <b>🎩 ${esc(iDeal ? t('you') : dealer.name)}</b> <span class="pd-chips">🪙 ${dealer.chips}</span> ${dealer.waiting ? '<span class="pd-clock"></span>' + (drp.bot ? ` <span class="thinking">${t('thinking')}<span class="dots"><i>.</i><i>.</i><i>.</i></span></span>` : '') : ''}</div>
      ${dCards}
      <div class="pd-dfoot">${dealer.eval && !iDeal ? handLabel(dealer.eval) : ''} ${pot ? `<span class="pd-pot">🪙 ${pot}</span>` : ''} ${v.phase === 'ended' ? resultBadge(dealer, 0) : ''}</div>`;

    // prompt + actions
    let prompt = '';
    let actions = '';
    const waitList = (ids) => ids.map((id) => esc(names[id])).join(', ');
    const pendingIds = v.players.filter((p) => p.waiting).map((p) => p.id);
    if (!mine) {
      prompt = t('pWatching');
    } else if (v.phase === 'bet') {
      if (iDeal) prompt = t('pDealerBet');
      else if (v.myBet === null) {
        prompt = t('pBet');
        actions = BETS.map((b) => `<button class="pd-chip c${b} ${b === v.lastBet ? 'last' : ''}" data-bet="${b}" ${sent ? 'disabled' : ''}><span>${b}</span></button>`).join('');
      } else prompt = t('pBetWait', { list: waitList(pendingIds) });
    } else if (v.phase === 'draw' || v.phase === 'dealer') {
      const pok = mine.choice === 'pok';
      if (pok) prompt = t('pPok', { n: v.handEval.points });
      else if (!allFlipped()) prompt = t('pSqueeze');
      else if (v.phase === 'draw' && iDeal) prompt = t('pDealerWait');
      else if (v.phase === 'draw' && amPending()) prompt = t('pDraw');
      else if (v.phase === 'draw') prompt = t('pDrawWait', { list: waitList(pendingIds) });
      else if (iDeal) prompt = t('pDealerTurn');
      else prompt = t('pDealerThink', { p: esc(dealer.name) });
      if (amPending()) {
        actions = `<button class="btn warn" data-act="stand">✋ ${t('bStand')}</button>
          <button class="btn primary" data-act="draw">🃏 ${t('bDraw')}</button>`;
      }
      if (!allFlipped()) actions += ` <button class="btn small ghost" data-x="flipAll">👀 ${t('bFlip')}</button>`;
    }
    q('.pd-prompt').innerHTML = v.phase === 'ended' && resultHidden && !revealing ? `<button class="btn small" data-x="showResult">${t('showScores')}</button>` : prompt;
    q('.pd-actions').innerHTML = v.phase === 'ended' ? '' : actions;
    q('.pd-ticker').innerHTML = v.log.slice(-2).map((e, i, arr) => `<div class="${i === arr.length - 1 ? 'latest' : ''}">${logText(e, names)}</div>`).join('');

    // my cards
    const hand = v.hand ?? [];
    if (v.phase === 'ended' || mine?.choice === 'pok') hand.forEach((c) => flipped.add(fkey(c)));
    const me2 = q('.pd-me');
    if (mine && hand.length) {
      me2.innerHTML = `<div class="pd-hand ${anim.deal ? 'deal' : ''}">${hand.map((c, i) => {
        const open = flipped.has(fkey(c));
        const isNew = anim.newCards.has('me') && i === 2;
        return open
          ? cardHtml(c, { cls: `big ${anim.flip === c ? 'flip' : ''} ${isNew ? 'new' : ''}`, attrs: `style="--i:${i}"` })
          : backHtml(`big squeeze ${isNew ? 'new' : ''}`, `data-flip="${c}" style="--i:${i}"`);
      }).join('')}</div>
      <div class="pd-mylabel">${allFlipped() ? handLabel(v.handEval) : '&nbsp;'} ${mine.settled !== null || (iDeal && v.phase === 'ended') ? resultBadge(mine, 0) : ''}</div>`;
    } else if (mine && v.phase === 'bet') {
      me2.innerHTML = `<div class="pd-hand"><div class="card big empty"></div><div class="card big empty"></div></div><div class="pd-mylabel">&nbsp;</div>`;
    } else me2.innerHTML = '';
    q('.pd-mine').innerHTML = mine ? `${avatar(roomPlayers[me] ?? { pid: me }, 'xs')} <b>🪙 ${mine.chips}</b>${mine.bet !== null ? ` · ${t('tBet', { n: mine.bet })}` : ''}${iDeal ? ' · 🎩' : ''}` : '';
    q('.pd-tools').innerHTML = `<button class="btn small" data-x="rules">${t('bRules')}</button> <button class="btn small" data-x="log">${t('bLog')}</button>${isHost ? ` <button class="btn small danger" data-x="end">${t('endGame')}</button>` : ''}`;

    const log = q('.pd-log');
    log.classList.toggle('hidden', !showLog);
    log.innerHTML = v.log.slice().reverse().map((e) => `<div>${logText(e, names)}</div>`).join('');

    if (v.phase === 'ended' && v.result && !resultHidden && !revealing) openModal(resultHtml(v, names), 'result');
    else if (modalKind === 'result' && v.phase !== 'ended') closeModal();

    anim = { deal: false, newCards: new Set(), reveal: false, flip: null };
    drawTimer();
  }

  function resultHtml(v, names) {
    const res = v.result;
    const final = res.sessionOver;
    const rows = res.rows.slice().sort((a, b) => (final ? b.chips - a.chips : (b.dealer - a.dealer) || (b.gain - a.gain)));
    const mineRow = res.rows.find((r) => r.id === me);
    const podium = final ? `<div class="podium">${[1, 0, 2].map((i) => rows[i] ? `
      <div class="pod p${i + 1}" style="--d:${[2, 3, 1][i]}">${avatar(roomPlayers[rows[i].id] ?? { pid: rows[i].id })}
        <b>${esc(rows[i].name)}</b><span>🪙 ${rows[i].chips}</span><div class="step">${i + 1}</div></div>` : '').join('')}</div>` : '';
    const awards = final && res.awards?.length ? `<div class="awards">${res.awards.map((a, i) => `<div class="award" style="--d:${i}">${t(a.k)} <b>${esc(names[a.p] ?? '?')}</b> <small>${['aw_bigWin', 'aw_dealer', 'aw_unlucky'].includes(a.k) ? t('awChips', { v: a.v }) : t('awV', { v: a.v })}</small></div>`).join('')}</div>` : '';
    const nextDealerId = !final ? v.players[nextDealerSeat(v)]?.id : null;
    const icon = final ? '🏆' : !mineRow ? '🎴' : mineRow.gain > 0 ? '🤑' : mineRow.gain < 0 ? '😭' : '😐';
    return `
      <div class="trophy">${icon}</div>
      <h2 class="center">${final ? t('resFinal') : t('resRound', { n: v.round })}</h2>
      ${podium}
      <ol class="pd-res">
        ${rows.map((r, i) => `<li style="--d:${i}" class="${r.id === me ? 'me' : ''} ${r.dealer ? 'dealer' : ''}">
          ${avatar(roomPlayers[r.id] ?? { pid: r.id }, 'xs')}
          <span class="nm">${r.dealer ? '🎩 ' : ''}${esc(r.name)}</span>
          <span class="pd-rc">${r.cards.map((c) => cardHtml(c, { cls: 'sm' })).join('')}</span>
          ${handLabel(r)}
          <span class="pd-delta ${r.gain > 0 ? 'win' : r.gain < 0 ? 'lose' : 'push'}">${r.gain === 0 ? t('push') : signed(r.gain)}</span>
          <b class="tot">🪙 ${r.chips}</b></li>`).join('')}
      </ol>
      ${awards}
      ${nextDealerId ? `<p class="muted small center">${t('nextDealer', { p: esc(names[nextDealerId]) })}</p>` : ''}
      <div class="row center">
        ${isHost ? `<button class="btn primary" data-x="next">${final ? t('playAgain') : t('nextRound')}</button>${final ? ` <button class="btn" data-x="end">${t('backLobby')}</button>` : ''}` : `<span class="muted">${t('waitNext')}</span>`}
        <button class="btn" data-x="hideResult">${t('seeTable')}</button>
      </div>`;
  }

  function nextDealerSeat(v) {
    const n = v.players.length;
    const r = v.round + 1;
    if (v.opts.pdDealer === 'host') return 0;
    const every = v.opts.pdDealer === 'rotate3' ? 3 : 1;
    return Math.floor((r - 1) / every) % n;
  }

  // ---------- updates from the host ----------
  function react(v, info) {
    const p = prev;
    if (!p || p.round !== v.round) {
      resultHidden = false;
      lastTick = -1;
      revealUntil = 0;
      if (!p && v.phase === 'ended') return; // reconnecting into a finished round: no replay
    }
    const before = p && p.round === v.round ? p : null;
    // cards were dealt (after the bets, or straight away with fixed bets)
    const dealtNow = v.players.some((x) => x.cards) && (!p || (before ? !before.players.some((x) => x.cards) : true));
    if (dealtNow && p) { anim.deal = true; ctx.sfx.deal(Math.min(12, v.players.length * 2)); }
    // someone drew a third card
    if (before) {
      v.players.forEach((x, i) => { if (x.cards === 3 && before.players[i]?.cards === 2) { anim.newCards.add(x.id === info.pid ? 'me' : x.id); ctx.sfx.draw(); } });
      // poks revealed
      v.players.forEach((x, i) => {
        if (x.choice === 'pok' && before.players[i]?.choice !== 'pok') {
          if (x.id === info.pid) { setTimeout(() => ctx.sfx.knock(), 200); setTimeout(() => confetti(60), 250); } else ctx.sfx.bonus();
        }
      });
      if (v.players.some((x, i) => x.bet !== null && before.players[i]?.bet === null && x.id !== info.pid)) ctx.sfx.discard();
    }
    if (v.phase === 'ended' && (!before || before.phase !== 'ended')) {
      anim.reveal = true;
      const dealerPok = v.log.some((e) => e.k === 'dealerPok');
      if (dealerPok) { ctx.sfx.slam(); if (!reduced()) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); } }
      const n = v.players.length;
      const stagger = reduced() ? 0 : 260;
      for (let i = 0; i < n; i++) setTimeout(() => ctx.sfx.card(), 150 + i * stagger);
      revealUntil = Date.now() + 500 + n * stagger + 700;
      clearTimeout(revealTimer);
      revealTimer = setTimeout(() => { if (el.isConnected) draw(); }, revealUntil - Date.now() + 20);
      const mine = v.result.rows.find((r) => r.id === info.pid);
      setTimeout(() => {
        if (v.result.sessionOver) { ctx.sfx.fanfare(); confetti(180); return; }
        if (!mine) return;
        if (mine.gain >= 100) { ctx.sfx.knock(); confetti(80); } else if (mine.gain > 0) ctx.sfx.finish(); else if (mine.gain < 0) ctx.sfx.lose(); else ctx.sfx.pop();
      }, revealUntil - Date.now() - 300);
    }
    const pendNow = !!v.players.find((x) => x.id === info.pid)?.waiting;
    const pendBefore = !!before?.players.find((x) => x.id === info.pid)?.waiting;
    if (pendNow && !pendBefore && (v.phase !== 'bet' || before)) {
      setTimeout(() => ctx.sfx.turn(), 250);
      navigator.vibrate?.(60);
      lastTick = -1;
    }
  }

  timerInt = setInterval(() => { if (view && el.isConnected) drawTimer(); else if (!el.isConnected) clearInterval(timerInt); }, 250);
  window.addEventListener('resize', () => { if (view && el.isConnected) draw(); });

  return {
    refresh() { draw(); },
    update(v, r, info) {
      roomPlayers = Object.fromEntries(r.players.map((p) => [p.pid, p]));
      me = info.pid; isHost = info.isHost;
      if (!v) return;
      react(v, info);
      sent = false;
      prev = v;
      view = v;
      draw();
    },
  };
}
