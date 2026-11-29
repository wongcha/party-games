// Slave game screen. Receives the player's view from the host and sends actions.
import { classify, beats, allPlays, sortCards, rankIdx, rankOf, cardKey, titlesFor } from './engine.js';
import { RULES } from './text.js';
import { avatar, confetti } from '../../js/fx.js';
import { t as tr, card as pretty, getLang } from '../../js/i18n.js';

const t = (k, v) => tr('sl_' + k, v);
const SUIT_SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
const TITLE_EMOJI = { king: '👑', queen: '👸', commoner: '🙂', viceSlave: '😓', slave: '⛓️' };
const EMOJI = ['👏', '😂', '😱', '🔥', '😭', '👑', '🙏', '😈'];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function cardHtml(c, { cls = '', attrs = '' } = {}) {
  const r = rankOf(c);
  const s = c.slice(-1);
  const red = s === 'H' || s === 'D';
  return `<div class="card ${red ? 'red' : 'black'} ${r === '2' ? 'two' : ''} ${cls}" ${attrs}>
    <span class="corner"><span class="cr">${r}</span><span class="cs">${SUIT_SYM[s]}</span></span>
    <span class="pip">${SUIT_SYM[s]}</span></div>`;
}

const comboName = (type) => t('c_' + type);
const titleBadge = (title) => (title ? `<span class="sl-title t-${title}">${TITLE_EMOJI[title]} ${t('t_' + title)}</span>` : '');

export function logText(e, names) {
  const p = esc(names[e.p] ?? '?');
  const n = (id) => esc(names[id] ?? '?');
  switch (e.k) {
    case 'played': return t('l_played', { p, cards: e.cards.map(pretty).join(' ') });
    case 'tribute': case 'gaveBack': return t('l_' + e.k, { p, to: n(e.to), n: e.n });
    case 'cut': return t('l_cut', { p, t: comboName(e.t) });
    case 'trickWon': return t('l_trickWon', { p, lead: n(e.lead) });
    case 'roundOver': return t('l_roundOver', { p });
    default: return t('l_' + e.k, { ...e, p });
  }
}

export function mount(el, ctx) {
  let view = null;
  let me = null;
  let isHost = false;
  let roomPlayers = {};
  let sel = new Set();
  let showLog = false;
  let resultHidden = false;
  let prev = null;
  let anim = { pile: false, sweep: false, newHand: new Set(), slam: false };
  let timerInt = null;
  let lastTick = -1;
  let modalKind = null;
  const dismissed = new Set(); // exchange cards already seen

  el.innerHTML = `<div class="sl">
    <div class="sl-top"><div class="sl-round"></div><div class="sl-seats"></div></div>
    <div class="sl-table"><div class="sl-pile"></div><div class="sl-trick"></div></div>
    <div class="sl-timer"><i></i></div>
    <div class="sl-ticker"></div>
    <div class="sl-prompt"></div>
    <div class="sl-actions"></div>
    <div class="sl-handbar"><span class="sl-handinfo"></span><span class="sl-tools"></span></div>
    <div class="sl-hand"></div>
    <div class="sl-emotes">${EMOJI.map((e) => `<button class="emo-btn" data-emo="${e}">${e}</button>`).join('')}</div>
    <div class="sl-log hidden"></div>
    <div class="d-modal hidden"></div>
  </div>`;
  const q = (s) => el.querySelector(s);

  // ---------- what can I play? ----------
  const topCombo = () => (view.top ? classify(view.top.cards, view.opts) : null);
  function myTurn() { return view && view.phase === 'play' && view.turn === me && view.hand; }
  function legal() {
    if (!myTurn()) return [];
    const top = topCombo();
    return allPlays(view.hand, view.opts).filter((cards) => {
      if (view.mustPlay3C && !cards.includes('3C')) return false;
      const c = classify(cards, view.opts);
      return c && beats(c, top, view.opts, view.revolution);
    });
  }
  // Simple helper suggestion: keep groups whole, spend the weakest cards.
  function hint() {
    const plays = legal();
    if (!plays.length) return null;
    const count = {};
    for (const c of view.hand) count[rankIdx(c)] = (count[rankIdx(c)] ?? 0) + 1;
    const score = (p) => {
      const c = classify(p, view.opts);
      const r = view.revolution ? 12 - c.rank : c.rank;
      const breaks = c.type !== 'straight' && count[c.rank] > p.length;
      let v = r * 10 + (breaks ? 60 : 0) + p.reduce((s, x) => s + (cardKey(x) % 4), 0) * 0.5;
      if (!view.top) v -= p.length * 8 + (breaks ? 0 : 25);
      return v;
    };
    return plays.sort((a, b) => score(a) - score(b))[0];
  }

  // ---------- input ----------
  el.addEventListener('click', (e) => {
    const tg = e.target.closest('[data-card],[data-act],[data-x],[data-emo]');
    if (!tg || !view) return;
    if (tg.dataset.emo) { ctx.emote?.(tg.dataset.emo); return; }
    if (tg.dataset.card) {
      const c = tg.dataset.card;
      if (sel.has(c)) sel.delete(c);
      else {
        // following a pair/triple/four: tapping one card picks the whole matching set
        const need = view.top?.size ?? 0;
        if (myTurn() && sel.size === 0 && need >= 2 && view.top.type !== 'straight') {
          const same = view.hand.filter((x) => rankIdx(x) === rankIdx(c));
          const pick = legal().find((p) => p.length === need && p.includes(c) && p.every((x) => same.includes(x)));
          if (pick) pick.forEach((x) => sel.add(x)); else sel.add(c);
        } else sel.add(c);
      }
      navigator.vibrate?.(8);
    } else if (tg.dataset.act) {
      doAct(tg.dataset.act);
      return;
    } else if (tg.dataset.x) {
      const x = tg.dataset.x;
      if (x === 'log') showLog = !showLog;
      if (x === 'rules') { openModal(RULES[getLang()] + `<button class="btn primary" data-x="close">${t('gotIt')}</button>`, 'rules'); return; }
      if (x === 'close') { if (modalKind === 'exchange') dismissed.add(exchangeKey(view)); closeModal(); }
      if (x === 'hint') { const h = hint(); sel = new Set(h ?? []); }
      if (x === 'next') { ctx.host('nextRound'); return; }
      if (x === 'end') { if (confirm(t('endConfirm'))) ctx.host('endGame'); return; }
      if (x === 'hideResult') { resultHidden = true; closeModal(); }
      if (x === 'showResult') { resultHidden = false; }
    }
    draw();
  });

  function doAct(kind) {
    const cards = [...sel];
    let a = null;
    if (kind === 'play') a = { type: 'play', cards };
    if (kind === 'pass') a = { type: 'pass' };
    if (kind === 'give') a = { type: 'giveBack', cards };
    if (!a) return;
    // clear the selection on screen at once, so a rejected move never leaves cards looking selected
    sel.clear();
    draw();
    ctx.act(a);
  }

  let modalHtml = '';
  function openModal(html, kind) {
    const m = q('.d-modal');
    if (kind === modalKind && html === modalHtml && !m.classList.contains('hidden')) return; // unchanged: don't replay animations
    modalHtml = html;
    if (modalKind !== kind || m.classList.contains('hidden')) {
      m.innerHTML = `<div class="d-modal-box sl-box">${html}</div>`;
    } else {
      m.querySelector('.d-modal-box').innerHTML = html; // update in place: no pop-in replay
    }
    m.classList.remove('hidden');
    modalKind = kind;
  }
  function closeModal() { q('.d-modal').classList.add('hidden'); modalKind = null; }

  // ---------- timer ----------
  function drawTimer() {
    const bar = q('.sl-timer');
    const dl = view?.deadline;
    if (!dl || view.phase === 'ended') { bar.classList.add('off'); return; }
    const total = view.phase === 'exchange' ? 40000 : (view.opts.turnTimer || 30) * 1000;
    const left = Math.max(0, dl - Date.now());
    bar.classList.remove('off');
    const mine = myTurn() || view.exchange?.mustGive;
    bar.classList.toggle('mine', !!mine);
    bar.classList.toggle('low', left < 6000);
    bar.querySelector('i').style.transform = `scaleX(${Math.min(1, left / total)})`;
    const secs = Math.ceil(left / 1000);
    const tag = q('.sl-seat.turn .sl-clock');
    if (tag) tag.textContent = t('timeLeft', { s: secs });
    if (mine && secs <= 5 && secs > 0 && secs !== lastTick) { lastTick = secs; ctx.sfx.tick(); }
  }

  // ---------- render ----------
  function handRows(cards) {
    const box = q('.sl-hand');
    const w = Math.max(240, box.clientWidth - 16);
    const cw = parseFloat(getComputedStyle(box).getPropertyValue('--cw')) || 52;
    const minShow = cw * 0.5;
    let rows = 1;
    const per = () => Math.ceil(cards.length / rows);
    while (per() > 1 && (w - cw) / (per() - 1) < minShow && rows < 3) rows++;
    const n = per();
    const step = n > 1 ? Math.min(cw + 6, (w - cw) / (n - 1)) : cw;
    const out = [];
    for (let r = 0; r < rows; r++) out.push(cards.slice(r * n, (r + 1) * n));
    return { out, overlap: cw - step };
  }

  function draw() {
    if (!view) return;
    const v = view;
    const names = Object.fromEntries(v.players.map((p) => [p.id, p.name]))
    const hand = v.hand ?? [];
    sel = new Set([...sel].filter((c) => hand.includes(c)));
    const n = v.players.length;
    const mePl = v.players.find((p) => p.id === me);

    // top bar
    q('.sl-round').innerHTML = `${v.opts.rounds ? t('roundOf', { n: v.round, m: v.opts.rounds }) : t('round', { n: v.round })}${v.revolution ? ` <span class="sl-rev">${t('revolutionOn')}</span>` : ''}`;
    q('.sl-seats').innerHTML = v.players.map((p) => {
      const rp = roomPlayers[p.id] ?? { pid: p.id };
      const status = p.place ? `<span class="sl-tag place">${TITLE_EMOJI[titlesFor(n)[p.place - 1]]} ${t('outTag', { n: p.place })}</span>`
        : p.out ? `<span class="sl-tag out">⛓️</span>`
        : p.passed ? `<span class="sl-tag pass">${t('passedTag')}</span>`
        : p.turn ? `<span class="sl-clock"></span>${rp.bot ? ` <span class="thinking">${t('thinking')}<span class="dots"><i>.</i><i>.</i><i>.</i></span></span>` : ''}`
        : p.giving ? `<span class="sl-tag give">🎁</span>` : '';
      const fan = Math.min(p.cards, 8);
      return `<div class="sl-seat ${p.turn ? 'turn' : ''} ${p.id === me ? 'me' : ''} ${p.passed ? 'passed' : ''} ${p.place || p.out ? 'done' : ''} ${rp.connected === false ? 'offline' : ''}" data-seat-of="${esc(p.id)}">
        ${avatar(rp, 'sm')}
        <div class="sl-seat-txt">
          <div class="n">${esc(p.name)}${p.id === me ? ' ' + tr('you') : ''}</div>
          <div class="s">${titleBadge(p.title)} <b>${p.total}</b> ${t('pts')}</div>
          <div class="s"><span class="mini-fan" style="--n:${fan}">${'<i></i>'.repeat(fan)}</span><b>${p.cards}</b> ${status}</div>
        </div>
      </div>`;
    }).join('');

    // table
    const pile = v.pile;
    const topP = pile[pile.length - 1];
    q('.sl-pile').innerHTML = topP
      ? `<div class="sl-play ${anim.pile ? (anim.slam ? 'slam' : 'land') : ''}">${topP.cards.map((c, i) => cardHtml(c, { attrs: `style="--i:${i}"` })).join('')}</div>
         <div class="sl-by">${avatar(roomPlayers[topP.p] ?? { pid: topP.p }, 'xs')} ${esc(t('playedBy', { p: names[topP.p] ?? '?', t: comboName(topP.type) }))}</div>`
      : `<div class="sl-empty ${anim.sweep ? 'swept' : ''}">${v.phase === 'play' ? t('leadAnything') : v.phase === 'exchange' ? '🎁' : ''}</div>`;
    q('.sl-trick').innerHTML = pile.length > 1 ? pile.slice(-6, -1).map((x) => `<span class="sl-old">${x.cards.map((c) => cardHtml(c, { cls: 'sm' })).join('')}</span>`).join('') : '';

    // prompt + actions
    let prompt = '';
    let actions = '';
    const plays = legal();
    const playable = new Set(plays.flat());
    if (v.phase === 'ended') prompt = '';
    else if (v.phase === 'exchange') {
      const list = v.exchange.pending.map((x) => `${esc(names[x.p])}`).join(', ');
      prompt = v.exchange.mustGive ? t('exGive', { n: v.exchange.mustGive.n, p: esc(names[v.exchange.mustGive.to]) }) : t('exWatch', { list });
      if (v.exchange.mustGive) actions = `<button class="btn primary" data-act="give" ${sel.size === v.exchange.mustGive.n ? '' : 'disabled'}>${t('bGive')}${sel.size ? ' ' + [...sel].map(pretty).join(' ') : ''}</button>`;
    } else if (!v.hand) prompt = t('pWatching', { p: esc(names[v.turn]) });
    else if (mePl.out) prompt = mePl.place ? '' : (v.log.some((e) => e.k === 'kingFell' && e.p === me) ? t('pKingFell') : t('pFouled'));
    else if (mePl.place) prompt = t('pOut', { n: mePl.place, e: TITLE_EMOJI[titlesFor(n)[mePl.place - 1]] });
    else if (v.turn !== me) prompt = t('pWaiting', { p: esc(names[v.turn]) });
    else {
      if (!v.top) prompt = v.mustPlay3C ? t('pLead3C') : v.opts.straights ? t('pLeadRuns') : t('pLead');
      else prompt = plays.length ? t('pFollow', { t: comboName(v.top.type) }) + (v.opts.bombs && v.top.type === 'single' ? t('cutSingle') : v.opts.bombs && v.top.type === 'pair' ? t('cutPair') : '') : t('pCantBeat');
      const c = sel.size ? classify([...sel], v.opts) : null;
      const ok = c && beats(c, topCombo(), v.opts, v.revolution) && (!v.mustPlay3C || sel.has('3C'));
      actions = `
        ${v.top ? `<button class="btn warn ${plays.length ? '' : 'pulse'}" data-act="pass">${t('bPass')}</button>` : ''}
        <button class="btn primary big-play" data-act="play" ${ok ? '' : 'disabled'}>${t('bPlay')}${sel.size ? ' ' + sortCards([...sel]).map(pretty).join(' ') : ''}</button>
        ${plays.length ? `<button class="btn small ghost" data-x="hint">${t('bHint')}</button>` : ''}`;
    }
    q('.sl-prompt').innerHTML = prompt;
    q('.sl-actions').innerHTML = actions;
    q('.sl-ticker').innerHTML = v.log.slice(-2).map((e, i, arr) => `<div class="${i === arr.length - 1 ? 'latest' : ''}">${logText(e, names)}</div>`).join('');

    // hand
    const giving = !!v.exchange?.mustGive && v.phase === 'exchange';
    const got = new Set(v.exchange?.mine?.got ?? []);
    q('.sl-handinfo').innerHTML = v.hand ? t('yourHand', { n: hand.length }) : '';
    q('.sl-tools').innerHTML = `<button class="btn small" data-x="rules">${t('rules')}</button> <button class="btn small" data-x="log">${t('log')}</button>${isHost ? ` <button class="btn small danger" data-x="end">${t('endGame')}</button>` : ''}`;
    const following = myTurn();
    const { out: rows, overlap } = handRows(sortCards(hand));
    let k = 0;
    q('.sl-hand').style.setProperty('--ov', overlap + 'px');
    q('.sl-hand').innerHTML = rows.map((row) => `<div class="sl-row">${row.map((c) => {
      const cls = [sel.has(c) ? 'sel' : '', following && !playable.has(c) ? 'dim' : '', anim.newHand.has(c) ? 'deal-in' : '', got.has(c) && v.phase === 'exchange' ? 'got' : ''].join(' ');
      return cardHtml(c, { cls, attrs: `data-card="${c}" ${anim.newHand.has(c) ? `style="--k:${k++}"` : ''}` });
    }).join('')}</div>`).join('');

    // log
    const log = q('.sl-log');
    log.classList.toggle('hidden', !showLog);
    log.innerHTML = v.log.slice().reverse().map((e) => `<div>${logText(e, names)}</div>`).join('');

    // modals: exchange info, round result
    if (v.phase === 'ended' && v.result && !resultHidden) openModal(resultHtml(v, names), 'result');
    else if (v.phase === 'ended' && resultHidden) {
      q('.sl-prompt').innerHTML = `<button class="btn small" data-x="showResult">${t('showScores')}</button>`;
    } else if (exchangeKey(v) && !dismissed.has(exchangeKey(v))) openModal(exchangeHtml(v, names, giving), 'exchange');
    else if (modalKind === 'result' || modalKind === 'exchange') closeModal();

    anim = { pile: false, sweep: false, newHand: new Set(), slam: false };
    drawTimer();
  }

  // When to show the exchange card: givers once at the start; tribute payers at the start
  // and again when their cards come back.
  function exchangeKey(v) {
    const m = v.exchange?.mine;
    if (!m || v.phase === 'ended') return null;
    if (m.side === 'receive') return v.phase === 'exchange' && v.exchange.mustGive ? `${v.round}:r` : null;
    if (v.phase === 'exchange') return `${v.round}:t0`;
    return v.trickNo === 1 && v.pile.length === 0 ? `${v.round}:t1` : null;
  }

  function exchangeHtml(v, names, giving) {
    const m = v.exchange.mine;
    const other = esc(names[m.with] ?? '?');
    const oTitle = t('t_' + (v.players.find((p) => p.id === m.with)?.title ?? 'king'));
    const cards = (cs) => `<div class="row center sl-exc">${cs.map((c) => cardHtml(c)).join('')}</div>`;
    let body = '';
    if (m.side === 'receive') {
      body = `<p>${t('exGot', { p: other, t: oTitle })}</p>${cards(m.got)}
        <p><b>${t('exGive', { n: v.exchange.mustGive?.n ?? 0, p: other })}</b></p>
        <div class="row center"><button class="btn primary" data-x="close">OK</button></div>`;
    } else {
      body = `<p>${t('exGave', { p: other, t: oTitle })}</p>${cards(m.gave)}
        ${m.got.length ? `<p>${t('exGotBack', { p: other })}</p>${cards(m.got)}` : `<p class="muted">${t('exWaiting', { list: other })}<span class="dots"><i>.</i><i>.</i><i>.</i></span></p>`}
        <div class="row center"><button class="btn primary" data-x="close">OK</button></div>`;
    }
    return `<div class="trophy">🎁</div><h2 class="center">${t('exTitle')}</h2>${body}`;
  }

  function resultHtml(v, names) {
    const res = v.result;
    const rows = res.rows;
    const final = res.sessionOver;
    const king = rows[0];
    const slave = rows[rows.length - 1];
    const standings = final ? rows.slice().sort((a, b) => b.grandTotal - a.grandTotal) : null;
    const podium = final ? `<div class="podium">${[1, 0, 2].map((i) => standings[i] ? `
      <div class="pod p${i + 1}" style="--d:${[2, 3, 1][i]}">${avatar(roomPlayers[standings[i].id] ?? { pid: standings[i].id })}
        <b>${esc(standings[i].name)}</b><span>${standings[i].grandTotal} ${t('pts')}</span><div class="step">${i + 1}</div></div>` : '').join('')}</div>` : '';
    const awards = final && res.awards?.length ? `<div class="awards">${res.awards.map((a, i) => `<div class="award" style="--d:${i}">${t(a.k)} <b>${esc(names[a.p] ?? '?')}</b> <small>${a.k === 'aw_climb' ? t('awClimb', { v: a.v }) : t('awV', { v: a.v })}</small></div>`).join('')}</div>` : '';
    return `
      <div class="trophy">${final ? '🏆' : king.id === me ? '👑' : slave.id === me ? '⛓️' : '🃏'}</div>
      <h2 class="center">${final ? t('resFinal') : t('resRound', { n: v.round })}</h2>
      ${final ? podium : `<p class="center sl-news">${t('newKing', { p: esc(king.name) })}<br><small>${t('newSlave', { p: esc(slave.name) })}</small></p>`}
      <ol class="sl-ranks">
        ${rows.map((r, i) => `<li style="--d:${rows.length - i}" class="${r.id === me ? 'me' : ''}">
          <span class="pl">${i + 1}</span> ${avatar(roomPlayers[r.id] ?? { pid: r.id }, 'xs')}
          <span class="nm">${esc(r.name)}${r.hand.length ? ` <small class="muted">(${t('leftWith', { n: r.hand.length })})</small>` : ''}</span>
          ${titleBadge(r.title)}
          <span class="gain">${t('ptsGain', { n: r.points })}</span>
          <b class="tot">${r.grandTotal}</b></li>`).join('')}
      </ol>
      ${awards}
      ${!final && v.opts.exchange ? `<p class="muted small center">${t('nextEx')}</p>` : ''}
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
    if (v.pile.length > p.pile.length) {
      const top = v.pile[v.pile.length - 1];
      anim.pile = true;
      const prevTop = p.pile[p.pile.length - 1];
      const big = top.cards.some((c) => rankOf(c) === '2') || top.type === 'quad' || (prevTop && prevTop.type !== top.type);
      anim.slam = big;
      big ? ctx.sfx.slam() : ctx.sfx.play(top.cards.length);
      if (big && !reduced()) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
    } else if (v.trickNo > p.trickNo) {
      anim.sweep = true;
      ctx.sfx.sweep();
    } else if (v.players.some((x, i) => x.passed && !p.players[i]?.passed)) ctx.sfx.pass();
    if (v.revolution !== p.revolution) { ctx.sfx.revolution(); el.classList.toggle('flipped', v.revolution); }
    v.players.forEach((x, i) => {
      if (x.place && !p.players[i]?.place) {
        ctx.sfx.finish();
        if (x.id === info.pid && x.place === 1) setTimeout(() => confetti(), 150);
      }
    });
    if (v.phase === 'ended' && p.phase !== 'ended') {
      setTimeout(() => (v.result.sessionOver ? ctx.sfx.fanfare() : v.result.rows[0].id === info.pid ? ctx.sfx.knock() : ctx.sfx.lose()), 350);
      if (v.result.sessionOver) setTimeout(() => confetti(180), 600);
    }
    const myTurnNow = v.phase === 'play' && v.turn === info.pid;
    const myTurnBefore = p.phase === 'play' && p.turn === info.pid;
    if (myTurnNow && !myTurnBefore) {
      setTimeout(() => ctx.sfx.turn(), 250);
      navigator.vibrate?.(60);
      lastTick = -1;
    }
    if (v.phase === 'exchange' && v.exchange?.mustGive && !p.exchange?.mustGive) { ctx.sfx.collect(); navigator.vibrate?.(60); }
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
      // a new turn or trick: forget a stale selection
      if (prev && (prev.turn !== v.turn || prev.phase !== v.phase || prev.trickNo !== v.trickNo)) sel.clear();
      if (v.revolution) el.classList.add('flipped'); else el.classList.remove('flipped');
      prev = v;
      view = v;
      draw();
    },
  };
}
