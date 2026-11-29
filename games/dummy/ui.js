// Dummy game screen. Receives the player's view from the host and sends actions.
import { classifyMeld, cardValue, rankNum, SPETO } from './engine.js';
import { avatar, confetti } from '../../js/fx.js';
import { t, card as pretty, rules } from '../../js/i18n.js';

const SUIT_SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
const SUIT_ORDER = { S: 0, H: 1, C: 2, D: 3 };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function cardHtml(c, { cls = '', attrs = '', badge = '' } = {}) {
  const r = c.slice(0, -1);
  const s = c.slice(-1);
  const red = s === 'H' || s === 'D';
  return `<div class="card ${red ? 'red' : 'black'} ${SPETO.includes(c) ? 'speto' : ''} ${cls}" ${attrs}>
    <span class="corner"><span class="cr">${r}</span><span class="cs">${SUIT_SYM[s]}</span></span>
    <span class="pip">${SUIT_SYM[s]}</span>${SPETO.includes(c) ? '<span class="star">★</span>' : ''}${badge}</div>`;
}
const signed = (n) => (n > 0 ? '+' : '') + n;

export function bonusText(b) {
  return t('b_' + b.k, { c: pretty(b.c) });
}

export function logText(e, names) {
  const p = esc(names[e.p] ?? '?');
  switch (e.k) {
    case 'collected': return t('l_collected', { p, c: pretty(e.c), more: e.n ? t('l_more', { n: e.n }) : '' });
    case 'melded': return t('l_melded', { p, cards: e.cards.map(pretty).join(' ') });
    case 'laidOff': return t('l_laidOff', { p, c: pretty(e.c), owner: esc(names[e.owner] ?? '?') });
    case 'bonus': return t('l_bonus', { p, label: bonusText({ k: e.b, c: e.c }), pts: signed(e.points) });
    default: return t('l_' + e.k, { ...e, p, c: pretty(e.c) });
  }
}

export function mount(el, ctx) {
  let view = null;
  let room = null;
  let me = null;
  let isHost = false;
  let sel = new Set(); // selected hand cards
  let selDiscard = null; // index
  let selMeld = null; // id
  let selPile = new Set(); // cards above the collected one, chosen to meld with it
  let sortMode = localStorage.getItem('dummy-sort') || 'suit';
  let lastTurnKey = '';
  let showLog = false;
  let resultHidden = false;
  let prevHand = null; // cards in hand last render, to animate new ones
  let prevDiscardLen = 0;
  let prevMeldIds = new Set();
  let animate = { hand: new Set(), discardTop: false, melds: new Set() };
  let roomPlayers = {};

  el.innerHTML = `<div class="dummy">
    <div class="d-top"></div>
    <div class="d-table"></div>
    <div class="d-ticker"></div>
    <div class="d-prompt"></div>
    <div class="d-actions"></div>
    <div class="d-handbar">
      <span class="d-handinfo"></span>
      <span class="d-tools"></span>
    </div>
    <div class="d-hand"></div>
    <div class="d-log hidden"></div>
    <div class="d-modal hidden"></div>
  </div>`;
  const q = (s) => el.querySelector(s);

  el.addEventListener('click', (e) => {
    const tg = e.target.closest('[data-hand],[data-discard],[data-meld],[data-act],[data-x]');
    if (!tg || !view) return;
    if (tg.dataset.hand) {
      const c = tg.dataset.hand;
      sel.has(c) ? sel.delete(c) : sel.add(c);
    } else if (tg.dataset.discard != null) {
      const i = +tg.dataset.discard;
      if (selDiscard != null && i > selDiscard) {
        // a card that comes along with the collected one: use it in the meld
        const c = view.discard[i];
        selPile.has(c) ? selPile.delete(c) : selPile.add(c);
      } else {
        selDiscard = selDiscard === i ? null : i;
        selPile.clear();
      }
    } else if (tg.dataset.meld) {
      const id = +tg.dataset.meld;
      selMeld = selMeld === id ? null : id;
    } else if (tg.dataset.act) {
      doAct(tg.dataset.act);
      return;
    } else if (tg.dataset.x) {
      const x = tg.dataset.x;
      if (x === 'sort') { sortMode = sortMode === 'suit' ? 'rank' : 'suit'; localStorage.setItem('dummy-sort', sortMode); }
      if (x === 'log') showLog = !showLog;
      if (x === 'rules') { openModal(rules() + `<button class="btn primary" data-x="close">${t('gotIt')}</button>`); return; }
      if (x === 'close') { q('.d-modal').classList.add('hidden'); return; }
      if (x === 'next') { ctx.host('nextRound'); return; }
      if (x === 'end') { if (confirm(t('endConfirm'))) ctx.host('endGame'); return; }
      if (x === 'hideResult') { resultHidden = true; }
      if (x === 'showResult') { resultHidden = false; }
    }
    draw();
  });

  function openModal(html) {
    const m = q('.d-modal');
    m.innerHTML = `<div class="d-modal-box">${html}</div>`;
    m.classList.remove('hidden');
  }

  function myTurn() { return view && view.turn === me && view.phase !== 'ended' && view.hand; }

  function doAct(kind) {
    const cards = [...sel];
    let a;
    if (kind === 'draw') a = { type: 'draw' };
    if (kind === 'collect') a = selMeld != null && cards.length === 0 && selPile.size === 0 ? { type: 'collect', index: selDiscard, meldId: selMeld } : { type: 'collect', index: selDiscard, cards: [...selPile, ...cards] };
    if (kind === 'meld') a = { type: 'meld', cards };
    if (kind === 'layoff') a = { type: 'layoff', card: cards[0], meldId: selMeld };
    if (kind === 'discard') a = { type: 'discard', card: cards[0] };
    if (!a) return;
    // clear the selection on screen straight away, so a rejected move never
    // leaves cards looking selected
    sel.clear(); selDiscard = null; selMeld = null; selPile.clear();
    draw();
    ctx.act(a);
  }

  function sortHand(h) {
    const key = sortMode === 'suit'
      ? (c) => SUIT_ORDER[c.slice(-1)] * 100 + rankNum(c)
      : (c) => rankNum(c) * 10 + SUIT_ORDER[c.slice(-1)];
    return h.slice().sort((a, b) => key(a) - key(b));
  }

  function draw() {
    if (!view) return;
    const v = view;
    const names = Object.fromEntries(v.players.map((p) => [p.id, p.name]));
    // drop selections that no longer make sense
    const hand = v.hand ?? [];
    sel = new Set([...sel].filter((c) => hand.includes(c)));
    if (selDiscard != null && selDiscard >= v.discard.length) selDiscard = null;
    if (selDiscard == null) selPile.clear();
    selPile = new Set([...selPile].filter((c) => v.discard.indexOf(c) > selDiscard));
    if (selMeld != null && !v.melds.some((m) => m.id === selMeld)) selMeld = null;

    // top: players and scores
    q('.d-top').innerHTML = `
      <div class="d-round">${t('round', { n: v.round })} · ${t('stock')} <b>${v.stock}</b></div>
      <div class="d-players">${v.players.map((p) => {
        const rp = roomPlayers[p.id] ?? { pid: p.id };
        const turn = p.turn && v.phase !== 'ended';
        return `
        <div class="d-pl ${turn ? 'turn' : ''} ${p.id === me ? 'me' : ''} ${rp.connected === false ? 'offline' : ''}">
          ${avatar(rp, 'sm')}
          <div class="d-pl-txt">
            <div class="n">${esc(p.name)}${p.id === me ? ' ' + t('you') : ''}</div>
            <div class="s"><b>${p.total}</b> ${t('pts')} · ${p.cards}🂠${turn && rp.bot ? ` <span class="thinking">${t('thinking')}<span class="dots"><i>.</i><i>.</i><i>.</i></span></span>` : ''}</div>
          </div>
        </div>`;
      }).join('')}</div>`;

    // table: one zone per player. Each zone shows the melds they own and the cards
    // they laid off (ฝาก) on other people's melds, so the bright cards in a zone are
    // exactly the cards that score for that player.
    const canPickMeld = myTurn() && (v.phase === 'play' || selDiscard != null);
    const zones = v.players.map((p) => {
      const own = v.melds.filter((m) => m.owner === p.id);
      const lays = v.melds.filter((m) => m.owner !== p.id).flatMap((m) => m.cards.filter((x) => x.by === p.id).map((x) => ({ c: x.c, m })));
      const pts = v.melds.flatMap((m) => m.cards).filter((x) => x.by === p.id).reduce((tt, x) => tt + cardValue(x.c, v.opts), 0);
      return { p, own, lays, pts };
    }).filter((z) => z.own.length || z.lays.length);
    const meldHtml = (m) => `
      <div class="meld ${selMeld === m.id ? 'sel' : ''} ${canPickMeld ? 'pickable' : ''} ${animate.melds.has(m.id) ? 'pop-in' : ''}" data-meld="${m.id}">
        ${m.cards.map((x) => x.by === m.owner
          ? cardHtml(x.c, { cls: 'sm' })
          : cardHtml(x.c, { cls: 'sm ghost', attrs: `title="${esc(t('laidBy', { p: names[x.by] ?? '' }))}"`, badge: `<span class="by">${avatar(roomPlayers[x.by] ?? { pid: x.by }, 'xs')}</span>` })).join('')}
      </div>`;
    q('.d-table').innerHTML = `
      <div class="d-melds">
        ${zones.length === 0 ? `<span class="muted small">${t('noMelds')}</span>` : zones.map(({ p, own, lays, pts }) => `
          <div class="d-zone ${p.id === me ? 'mine' : ''}">
            <div class="d-zone-h">${avatar(roomPlayers[p.id] ?? { pid: p.id }, 'xs')} <b>${esc(p.name)}</b> <span class="zone-pts">${t('onTable', { n: pts })}</span></div>
            <div class="d-zone-cards">
              ${own.map(meldHtml).join('')}
              ${lays.length ? `<div class="layoffs"><span class="lay-tag">${t('layoffs')}</span>${lays.map(({ c, m }) => `<span class="lay" data-meld="${m.id}" title="${esc(t('layoffOn', { p: names[m.owner] ?? '' }))}">${cardHtml(c, { cls: 'sm' })}<small>${esc(t('layoffOn', { p: names[m.owner] ?? '' }))}</small></span>`).join('')}</div>` : ''}
            </div>
          </div>`).join('')}
      </div>
      <div class="d-piles">
        <div class="stock">${v.stock ? '<div class="card back"></div>' : '<div class="card empty"></div>'}<div class="small">${t('left', { n: v.stock })}</div></div>
        <div class="discard">
          ${v.discard.length ? v.discard.map((c, i) => {
            let cls = 'sm';
            if (selDiscard != null && i >= selDiscard) cls += i === selDiscard ? ' sel' : selPile.has(c) ? ' sel pile-pick' : ' taken';
            if (myTurn() && v.phase === 'draw') cls += ' pickable';
            if (animate.discardTop && i === v.discard.length - 1) cls += ' fly-in';
            return cardHtml(c, { cls, attrs: `data-discard="${i}"`, badge: c === v.head ? '<span class="head">หัว</span>' : '' });
          }).join('') : `<span class="muted small">${t('emptyPile')}</span>`}
        </div>
      </div>`;

    // prompt + actions
    let prompt = '';
    let actions = '';
    const n = sel.size;
    const first = [...sel][0];
    const born = v.players.find((p) => p.id === me)?.born;
    if (v.phase === 'ended') {
      prompt = t('pRoundOver');
    } else if (!v.hand) {
      prompt = t('pWatching', { p: esc(names[v.turn]) });
    } else if (v.turn !== me) {
      prompt = t('pWaiting', { p: esc(names[v.turn]) });
    } else if (v.phase === 'draw') {
      if (selDiscard == null) prompt = t('pDraw');
      else {
        const target = v.discard[selDiscard];
        const extra = v.discard.length - 1 - selDiscard;
        prompt = t('pCollect', { c: pretty(target), extra: extra ? t('pCollectExtra', { n: extra }) : '', orLay: born ? t('pOrLay') : '' });
      }
      const withCards = [...selPile, ...sel];
      const canCollect = selDiscard != null && ((withCards.length >= 2 && classifyMeld([v.discard[selDiscard], ...withCards], v.opts)) || (withCards.length === 0 && selMeld != null && born));
      actions = `
        <button class="btn primary" data-act="draw">${v.stock ? t('bDraw') : t('bEnd')}</button>
        <button class="btn primary" data-act="collect" ${canCollect ? '' : 'disabled'}>${t('bCollect')}</button>`;
    } else {
      const validMeld = n >= 3 && classifyMeld([...sel], v.opts);
      prompt = born ? t('pPlay') : t('pPlayNotBorn');
      if (n >= 3 && !validMeld) prompt = t('pNotMeld');
      const lastCard = hand.length === 1;
      actions = `
        <button class="btn primary" data-act="meld" ${validMeld ? '' : 'disabled'}>${t('bMeld')}</button>
        <button class="btn primary" data-act="layoff" ${n === 1 && selMeld != null && born ? '' : 'disabled'}>${t('bLay')}</button>
        <button class="btn ${lastCard ? 'gold' : 'warn'}" data-act="discard" ${n === 1 ? '' : 'disabled'}>${lastCard ? t('bKnock') : t('bDiscard')}${n === 1 ? ' ' + pretty(first) : ''}</button>`;
    }
    q('.d-ticker').innerHTML = v.log.slice(-3).filter((e) => e.k !== 'roundStart' || v.log.length < 3).map((e, i, arr) => `<div class="${i === arr.length - 1 ? 'latest' : ''}">${logText(e, names)}</div>`).join('');
    q('.d-prompt').innerHTML = prompt;
    q('.d-actions').innerHTML = actions;

    // hand
    q('.d-handinfo').innerHTML = v.hand ? t('yourHand', { n: hand.length, p: hand.reduce((tt, c) => tt + cardValue(c, v.opts), 0) }) : '';
    q('.d-tools').innerHTML = `<button class="btn small" data-x="sort">${t('sort')}</button> <button class="btn small" data-x="rules">${t('rules')}</button> <button class="btn small" data-x="log">${t('log')}</button>${isHost ? ` <button class="btn small danger" data-x="end">${t('endGame')}</button>` : ''}`;
    let k = 0;
    q('.d-hand').innerHTML = sortHand(hand).map((c) => {
      const isNew = animate.hand.has(c);
      return cardHtml(c, { cls: (sel.has(c) ? 'sel' : '') + (isNew ? ' deal-in' : ''), attrs: `data-hand="${c}"${isNew ? ` style="--k:${k++}"` : ''}` });
    }).join('');
    animate = { hand: new Set(), discardTop: false, melds: new Set() };

    // log
    const log = q('.d-log');
    log.classList.toggle('hidden', !showLog);
    log.innerHTML = v.log.slice().reverse().map((e) => `<div>${logText(e, names)}</div>`).join('');

    // round result
    const m = q('.d-modal');
    if (v.result && !resultHidden) {
      const rows = v.result.rows.slice().sort((a, b) => b.grandTotal - a.grandTotal);
      const res = v.result;
      openModal(`
        <div class="trophy">${res.knocker === me ? '🏆' : res.knocker ? '💥' : '🃏'}</div>
        <h2 class="center">${res.knocker ? t('knockedTitle', { p: esc(names[res.knocker]) }) : t('roundOverTitle')}</h2>
        ${res.kinds?.length ? `<p class="center mult">${t('multNote', { k: res.kinds.map((k) => t('k_' + k)).join(' + '), m: res.multiplier })}</p>` : ''}
        <table class="score">
          <tr><th>${t('thPlayer')}</th><th>${t('thTable')}</th><th>${t('thHand')}</th><th>${t('thBonus')}</th><th>${t('thRound')}</th><th>${t('thTotal')}</th></tr>
          ${rows.map((r, i) => `<tr class="${i === 0 ? 'lead' : ''}"><td>${i === 0 ? '👑 ' : ''}${esc(r.name)}</td><td>+${r.melded}</td><td>${r.inHand}</td><td>${signed(r.bonus)}</td><td><b>${r.total}</b>${r.multiplier > 1 ? ` <small>x${r.multiplier}</small>` : ''}</td><td><b>${r.grandTotal}</b></td></tr>
            ${r.bonuses.length ? `<tr class="b"><td colspan="6">${r.bonuses.map((b) => `${esc(bonusText(b))} ${signed(b.points)}`).join(' · ')}</td></tr>` : ''}
            ${r.notBorn ? `<tr class="b"><td colspan="6">${t('notBornNote')}</td></tr>` : ''}
            ${r.hand.length ? `<tr class="b"><td colspan="6">${t('leftInHand', { c: r.hand.map(pretty).join(' ') })}</td></tr>` : ''}`).join('')}
        </table>
        <div class="row center">
          ${isHost ? `<button class="btn primary" data-x="next">${t('nextRound')}</button>` : `<span class="muted">${t('waitNext')}</span>`}
          <button class="btn" data-x="hideResult">${t('seeTable')}</button>
        </div>`);
    } else if (v.result && resultHidden) {
      m.classList.add('hidden');
      q('.d-prompt').innerHTML = `${t('pRoundOver')} <button class="btn small" data-x="showResult">${t('showScores')}</button>`;
    } else if (m.querySelector('.score')) {
      m.classList.add('hidden');
    }
  }

  return {
    refresh() { draw(); },
    update(v, r, info) {
      roomPlayers = Object.fromEntries(r.players.map((p) => [p.pid, p]));
      const prev = view;
      const sameRound = prev && prev.round === v.round;
      const hand = v.hand ?? [];
      if (!sameRound) {
        animate.hand = new Set(hand);
        ctx.sfx.deal(8);
      } else {
        animate.hand = new Set(hand.filter((c) => !prevHand?.includes(c)));
        const prevCards = prev.melds.reduce((acc, m) => acc + m.cards.length, 0);
        const nowCards = v.melds.reduce((acc, m) => acc + m.cards.length, 0);
        const newMelds = v.melds.filter((m) => !prevMeldIds.has(m.id));
        newMelds.forEach((m) => animate.melds.add(m.id));
        if (v.discard.length < prev.discard.length) ctx.sfx.collect();
        else if (newMelds.length) ctx.sfx.meld();
        else if (nowCards > prevCards) ctx.sfx.layoff();
        else if (v.discard.length > prev.discard.length) { ctx.sfx.discard(); animate.discardTop = true; }
        else if (v.stock < prev.stock) ctx.sfx.draw();
        if (!prev.result && v.result) {
          const top = v.result.rows.slice().sort((a, b) => b.total - a.total)[0];
          if (v.result.knocker) ctx.sfx.knock(); else ctx.sfx.lose();
          if (v.result.knocker === info.pid || top.id === info.pid) setTimeout(() => confetti(), 150);
        }
        if (v.turn === info.pid && v.phase === 'draw' && (prev.turn !== info.pid || prev.phase !== 'draw') && !v.result) setTimeout(() => ctx.sfx.turn(), 250);
      }
      prevHand = hand.slice();
      prevMeldIds = new Set(v.melds.map((m) => m.id));
      const turnKey = `${v.round}:${v.turn}:${v.phase}`;
      if (turnKey !== lastTurnKey) {
        if (!v.result) resultHidden = false;
        if (lastTurnKey && v.turn === info.pid && v.phase === 'draw' && navigator.vibrate) navigator.vibrate(80);
        selDiscard = null; selMeld = null; selPile.clear();
        lastTurnKey = turnKey;
      }
      view = v; room = r; me = info.pid; isHost = info.isHost;
      draw();
    },
  };
}
