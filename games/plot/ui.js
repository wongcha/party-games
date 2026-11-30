// Palace Plot game screen. Receives the player's view from the host and sends actions.
import { ACTIONS, ACTION_ORDER, MUST_REVOLT } from './engine.js';
import { RULES } from './text.js';
import { avatar, confetti } from '../../js/fx.js';
import { t as tr, getLang } from '../../js/i18n.js';

const t = (k, v) => tr('pp_' + k, v);
const EMOJI = ['👏', '😂', '😱', '🔥', '😭', '👑', '🙏', '😈'];
export const ROLE_ICON = { merchant: '🧺', guard: '🛡️', bandit: '🗡️', shaman: '🔮', monk: '🙏' };
export const ACT_ICON = { farm: '🌾', trade: '🧺', alms: '🙏', patrol: '🛡️', rob: '🗡️', curse: '🔮', pray: '🛕', revolt: '🔥' };
const NAMES = { merchant: ['Merchant', 'พ่อค้า'], guard: ['Guard', 'ทหาร'], bandit: ['Bandit', 'โจร'], shaman: ['Shaman', 'หมอผี'], monk: ['Monk', 'หลวงพี่'] };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const roleName = (r) => t('r_' + r);
const actName = (a) => t('a_' + a);

function loadCss() {
  if (document.getElementById('pp-css')) return;
  const l = document.createElement('link');
  l.id = 'pp-css'; l.rel = 'stylesheet'; l.href = new URL('./plot.css', import.meta.url).href;
  document.head.appendChild(l);
}

// A big role card (CSS-drawn): icon, name in both languages, ability.
export function roleCard(role, { cls = '', attrs = '' } = {}) {
  if (!role) return `<div class="pp-card back ${cls}" ${attrs}><span class="pp-crest">👑</span></div>`;
  const [en, th] = NAMES[role];
  const [main, sub] = getLang() === 'th' ? [th, en] : [en, th];
  return `<div class="pp-card r-${role} ${cls}" ${attrs}>
    <span class="pp-art">${ROLE_ICON[role]}</span>
    <span class="pp-name">${main}<small>${sub}</small></span>
    <span class="pp-ab">${t('ab_' + role)}</span></div>`;
}
const mini = (a, mine) => (a.up ? `<i class="pp-mini up r-${a.role}" title="${roleName(a.role)}">${ROLE_ICON[a.role]}</i>`
  : mine && a.role ? `<i class="pp-mini own r-${a.role}">${ROLE_ICON[a.role]}</i>` : '<i class="pp-mini back"></i>');

export function logText(e, names) {
  const p = esc(names[e.p] ?? '?');
  const n = (id) => esc(names[id] ?? '?');
  switch (e.k) {
    case 'act': return t('l_act', { p, a: `${ACT_ICON[e.a]} ${actName(e.a)}`, t: e.t ? t('l_actT', { t: n(e.t) }) : '' });
    case 'hit': return t('l_hit', { p, a: actName(e.a), t: n(e.t) });
    case 'robbed': return t('l_robbed', { p, t: n(e.t), n: e.n });
    case 'chWin': case 'chFail': return t('l_' + e.k, { p, c: n(e.c), r: roleName(e.r) });
    case 'block': return t('l_block', { p, r: roleName(e.r) });
    case 'lost': return t('l_lost', { p, r: `${ROLE_ICON[e.r]} ${roleName(e.r)}` });
    default: return t('l_' + e.k, { ...e, p });
  }
}

export function mount(el, ctx) {
  loadCss();
  let view = null;
  let me = null;
  let isHost = false;
  let roomPlayers = {};
  let pick = null; // action waiting for a target or a card
  let showLog = false;
  let resultHidden = false;
  let prev = null;
  let modalKind = null;
  let shownReveal = 0;
  let lastTick = -1;
  let flipNow = new Set(); // "pid:i" allies that just turned face up
  const timers = [];
  let hintSeen = localStorage.getItem('pp-hint') === '1';

  el.innerHTML = `<div class="sl pp">
    <div class="sl-top"><div class="sl-round"></div><div class="sl-seats pp-seats"></div></div>
    <div class="sl-table pp-table"><div class="pp-court"></div><div class="pp-reveal hidden"></div></div>
    <div class="sl-timer"><i></i></div>
    <div class="sl-ticker"></div>
    <div class="sl-prompt"></div>
    <div class="pp-actions"></div>
    <div class="sl-handbar"><span class="sl-handinfo"></span><span class="sl-tools"></span></div>
    <div class="pp-mine"></div>
    <div class="pp-peeks"></div>
    <div class="sl-emotes">${EMOJI.map((e) => `<button class="emo-btn" data-emo="${e}">${e}</button>`).join('')}</div>
    <div class="sl-log hidden"></div>
    <div class="d-modal hidden"></div>
  </div>`;
  const q = (s) => el.querySelector(s);

  const meP = () => view?.players.find((p) => p.id === me);
  const amAlive = () => !!(view?.playing && meP()?.alive);
  const myTurn = () => view && view.phase === 'action' && view.turn === me && amAlive();
  const waiting = () => view && view.waitingOn.includes(me) && amAlive();

  // ---------- input ----------
  el.addEventListener('click', (e) => {
    const tg = e.target.closest('[data-a],[data-target],[data-mine],[data-r],[data-bet],[data-x],[data-emo]');
    if (!tg || !view) return;
    if (tg.dataset.emo) { ctx.emote?.(tg.dataset.emo); return; }
    if (tg.dataset.a) {
      if (!myTurn() || tg.disabled) return;
      const a = tg.dataset.a;
      const spec = ACTIONS[a];
      if (!hintSeen) { hintSeen = true; localStorage.setItem('pp-hint', '1'); }
      if (spec.target || a === 'pray') { pick = a; ctx.sfx.click(); draw(); return; }
      send({ type: a });
      return;
    }
    if (tg.dataset.target) {
      if (!myTurn() || !pick || !ACTIONS[pick].target) return;
      send({ type: pick, target: tg.dataset.target });
      return;
    }
    if (tg.dataset.mine != null) {
      const i = +tg.dataset.mine;
      if (myTurn() && pick === 'pray') { send({ type: 'pray', i }); return; }
      if (view.phase === 'lose' && view.lose?.p === me) { send({ type: 'lose', i }); navigator.vibrate?.([40, 30, 40]); return; }
      return;
    }
    if (tg.dataset.r) {
      const r = tg.dataset.r;
      if (r === 'cancel') { pick = null; draw(); return; }
      if (r === 'challenge') { ctx.sfx.siren(); navigator.vibrate?.([30, 40, 30]); }
      send({ type: r });
      return;
    }
    if (tg.dataset.bet) { send({ type: 'bet', on: tg.dataset.bet }); return; }
    if (tg.dataset.x) {
      const x = tg.dataset.x;
      if (x === 'log') showLog = !showLog;
      if (x === 'rules') { openModal(RULES[getLang()] + `<button class="btn primary" data-x="close">${t('gotIt')}</button>`, 'rules'); return; }
      if (x === 'close') closeModal();
      if (x === 'next') { ctx.host('nextRound'); return; }
      if (x === 'end') { if (confirm(t('endConfirm'))) ctx.host('endGame'); return; }
      if (x === 'hideResult') { resultHidden = true; closeModal(); }
      if (x === 'showResult') resultHidden = false;
      draw();
    }
  });

  function send(a) {
    pick = null;
    q('.pp-actions').innerHTML = ''; // no double taps while the host answers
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
    const mine = waiting();
    const quick = view.phase === 'respond' || view.phase === 'blockRespond';
    bar.classList.toggle('mine', !!mine);
    bar.classList.toggle('low', left < (quick ? 2500 : 6000));
    bar.querySelector('i').style.transform = `scaleX(${Math.min(1, left / total)})`;
    const secs = Math.ceil(left / 1000);
    const tag = q('.sl-seat.turn .sl-clock');
    if (tag) tag.textContent = t('timeLeft', { s: secs });
    if (mine && secs <= (quick ? 3 : 5) && secs > 0 && secs !== lastTick) { lastTick = secs; ctx.sfx.tick(); }
  }

  // ---------- render ----------
  function draw() {
    if (!view) return;
    const v = view;
    const names = Object.fromEntries(v.players.map((p) => [p.id, p.name]));
    const nm = (id) => esc(names[id] ?? '?');
    const you = meP();
    if (!myTurn()) pick = null;
    const targeting = myTurn() && pick && ACTIONS[pick].target;

    q('.sl-round').innerHTML = `${v.opts.rounds ? t('roundOf', { n: v.round, m: v.opts.rounds }) : t('round', { n: v.round })} · <span>${t('deck', { n: v.deck })}</span>`;

    // seats
    q('.sl-seats').innerHTML = v.players.map((p) => {
      const rp = roomPlayers[p.id] ?? { pid: p.id };
      const pend = v.waitingOn.includes(p.id);
      let status = '';
      if (!p.alive) status = `<span class="sl-tag out">${t('ghost')}</span>`;
      else if (p.turn) status = `<span class="sl-clock"></span>${rp.bot ? ` <span class="thinking">${t('thinking')}<span class="dots"><i>.</i><i>.</i><i>.</i></span></span>` : ''}`;
      else if ((v.phase === 'respond' || v.phase === 'blockRespond') && pend) status = `<span class="sl-tag pp-think">${t('tagThink')}</span>`;
      else if ((v.phase === 'respond' || v.phase === 'blockRespond') && p.responded) status = `<span class="sl-tag pass">${t('tagOk')}</span>`;
      else if (v.phase === 'lose' && v.lose?.p === p.id) status = '<span class="sl-tag pp-sweat">😰</span>';
      const isTarget = v.act?.target === p.id && (v.phase === 'respond' || v.phase === 'blockRespond');
      const canT = targeting && p.alive && p.id !== me;
      const claims = p.alive && p.claims.length ? `<div class="s pp-claims" title="${t('claimed')}">${p.claims.map((r) => `<i class="r-${r}">${ROLE_ICON[r]}</i>`).join('')}</div>` : '';
      const minis = p.allies.map((a, i) => mini(a, p.id === me).replace('<i class="pp-mini', `<i data-ai="${i}" class="pp-mini${flipNow.has(p.id + ':' + i) ? ' flip-now' : ''}`)).join('');
      return `<div class="sl-seat pp-seat ${p.turn || (v.phase === 'lose' && v.lose?.p === p.id) ? 'turn' : ''} ${p.id === me ? 'me' : ''} ${p.alive ? '' : 'dead'} ${rp.connected === false ? 'offline' : ''} ${canT ? 'targetable' : ''} ${isTarget ? 'targeted' : ''}" data-seat-of="${esc(p.id)}" ${canT ? `data-target="${esc(p.id)}"` : ''}>
        ${avatar(rp, 'sm')}
        <div class="sl-seat-txt">
          <div class="n">${esc(p.name)}${p.id === me ? ' ' + tr('you') : ''} <small class="pp-pts">${p.total} ${t('pts')}</small></div>
          <div class="s"><span class="pp-shells">🐚<b>${p.shells}</b></span><span class="pp-minis">${minis}</span> ${status}</div>
          ${claims}
        </div>
      </div>`;
    }).join('');

    // the court: what is happening now
    q('.pp-court').innerHTML = courtHtml(v, nm);
    drawReveal(v, names);

    // prompt + controls
    let prompt = '';
    let actions = '';
    const holds = (r) => you?.allies.some((a) => !a.up && a.role === r);
    if (v.phase === 'ended') prompt = '';
    else if (!v.playing) prompt = t('pWatching', { p: nm(v.turn) });
    else if (!you.alive) {
      if (v.opts.ppBets && !v.myBet && v.phase !== 'reveal') {
        prompt = t('pGhost');
        actions = v.players.filter((p) => p.alive).map((p) => `<button class="btn pp-bet" data-bet="${esc(p.id)}">${avatar(roomPlayers[p.id] ?? { pid: p.id }, 'xs')} ${esc(p.name)}</button>`).join('');
      } else prompt = v.myBet ? t('pBetDone', { p: nm(v.myBet) }) : t('pWatching', { p: nm(v.turn) });
    } else if (v.phase === 'action') {
      if (v.turn !== me) prompt = t('pWaiting', { p: nm(v.turn) });
      else if (pick === 'pray') {
        prompt = t('pPray');
        actions = `<button class="btn warn" data-r="cancel">${t('bCancel')}</button>`;
      } else if (targeting) {
        prompt = `${ACT_ICON[pick]} <b>${actName(pick)}</b>: ${t('pTarget')}`;
        actions = v.players.filter((p) => p.alive && p.id !== me).map((p) => `<button class="btn pp-tbtn" data-target="${esc(p.id)}">${avatar(roomPlayers[p.id] ?? { pid: p.id }, 'xs')} ${esc(p.name)} <small>🐚${p.shells} · ${'🂠'.repeat(p.allies.filter((a) => !a.up).length)}</small></button>`).join('')
          + `<button class="btn warn" data-r="cancel">${t('bCancel')}</button>`;
      } else {
        const must = you.shells >= MUST_REVOLT;
        prompt = must ? t('pMustRevolt') : t('pYour');
        if (!hintSeen) prompt += `<br><small class="pp-hint">${t('hintAct')}</small>`;
        actions = `<div class="pp-grid">${ACTION_ORDER.map((a) => {
          const spec = ACTIONS[a];
          const off = (must && a !== 'revolt') || you.shells < spec.cost;
          const tag = spec.role ? (holds(spec.role) ? `<span class="tg have">${t('tagHave')}</span>` : `<span class="tg bluff">${t('tagBluff')}</span>`) : '';
          const who = spec.role ? `<span class="who">${roleName(spec.role)}</span>` : '';
          return `<button class="pp-act ${spec.role ? 'r-' + spec.role : 'gen'} ${spec.role && holds(spec.role) ? 'have' : ''} ${a === 'revolt' && must ? 'must' : ''}" data-a="${a}" ${off ? 'disabled' : ''}>
            <span class="ic">${ACT_ICON[a]}</span><span class="nm">${actName(a)} ${who}</span><span class="ef">${t('e_' + a)}</span>${tag}</button>`;
        }).join('')}</div>`;
      }
    } else if (v.phase === 'respond' || v.phase === 'blockRespond') {
      const a = v.act;
      if (v.phase === 'blockRespond') {
        const b = v.block;
        if (b.p === me) prompt = t('pBlockMine');
        else if (waiting()) prompt = t('pBlocked', { p: nm(b.p), r: roleName(b.role) }) + ' ' + t('pBlockAsk');
        else prompt = t('pLetGo');
      } else if (a.p === me) prompt = t('pMineWait');
      else if (waiting()) {
        if (v.blockOnly) prompt = t('pAfterTrue', { p: nm(a.p) });
        else prompt = t('pClaim', { p: nm(a.p), r: roleName(a.role ?? 'merchant'), a: actName(a.type), t: a.target ? (a.target === me ? t('pClaimYou') : t('pClaimT', { t: nm(a.target) })) : '' })
          + ' ' + (v.canBlock ? t('pBlockMe') : t('pBlockAsk'));
      } else prompt = t('pLetGo');
      if (waiting()) {
        const blk = ACTIONS[a.type].blockBy;
        actions = `${v.canChallenge ? `<button class="btn pp-chal" data-r="challenge">${t('bChallenge')}</button>` : ''}
          ${v.canBlock ? `<button class="btn pp-block r-${blk} ${holds(blk) ? 'have' : ''}" data-r="block">${ROLE_ICON[blk]} ${t('bBlock', { r: roleName(blk) })}${holds(blk) ? '' : ' 🤥'}</button>` : ''}
          <button class="btn warn" data-r="allow">${t('bAllow')}</button>`;
      }
    } else if (v.phase === 'lose') {
      prompt = v.lose.p === me ? t('pLoseMe') : t('pLoseWait', { p: nm(v.lose.p) });
    }
    q('.sl-prompt').innerHTML = prompt;
    q('.pp-actions').innerHTML = actions;
    q('.pp-actions').classList.toggle('grid', actions.includes('pp-grid'));
    q('.sl-ticker').innerHTML = v.log.slice(-2).map((e, i, arr) => `<div class="${i === arr.length - 1 ? 'latest' : ''}">${logText(e, names)}</div>`).join('');

    // my allies
    q('.sl-handinfo').innerHTML = v.playing ? `${t('yourAllies')} · 🐚 <b>${you.shells}</b>` : '';
    q('.sl-tools').innerHTML = `<button class="btn small" data-x="rules">${t('rules')}</button> <button class="btn small" data-x="log">${t('log')}</button>${isHost ? ` <button class="btn small danger" data-x="end">${t('endGame')}</button>` : ''}`;
    const choosing = (myTurn() && pick === 'pray') || (v.phase === 'lose' && v.lose?.p === me);
    q('.pp-mine').innerHTML = v.playing ? you.allies.map((a, i) => {
      const can = choosing && !a.up;
      const cls = [a.up ? 'up' : '', can ? 'pickable' : '', flipNow.has(me + ':' + i) ? 'flip-now' : '', v.phase === 'lose' && can ? 'losing' : ''].join(' ');
      return `<div class="pp-slot">${roleCard(a.role, { cls, attrs: can ? `data-mine="${i}"` : '' })}${can ? `<span class="pp-pickhint">${v.phase === 'lose' ? t('bLose') : '🛕'}</span>` : ''}</div>`;
    }).join('') : '';

    // what my Guard saw (only fresh peeks: the card is still face down)
    const peeks = (v.peeks ?? []).filter((x) => { const p = v.players.find((y) => y.id === x.p); return p?.alive && !p.allies[x.i]?.up; });
    q('.pp-peeks').innerHTML = peeks.length ? `<span class="muted">${t('peekTitle')}:</span> ${peeks.map((x) => `<span class="pp-peek r-${x.role}">${nm(x.p)} ${ROLE_ICON[x.role]}</span>`).join(' ')}` : '';

    const log = q('.sl-log');
    log.classList.toggle('hidden', !showLog);
    log.innerHTML = v.log.slice().reverse().map((e) => `<div>${logText(e, names)}</div>`).join('');

    if (v.phase === 'ended' && v.result && !resultHidden) openModal(resultHtml(v, names), 'result');
    else if (v.phase === 'ended' && resultHidden) q('.sl-prompt').innerHTML = `<button class="btn small" data-x="showResult">${t('showScores')}</button>`;
    else if (modalKind === 'result') closeModal();

    flipNow = new Set();
    drawTimer();
  }

  function courtHtml(v, nm) {
    const av = (id, size = 'sm') => avatar(roomPlayers[id] ?? { pid: id }, size);
    if (v.phase === 'ended') return `<div class="pp-crown">👑</div><div class="pp-court-line">${t('winner', { p: nm(v.result.winner) })}</div>`;
    const a = v.act;
    if (a && (v.phase === 'respond' || v.phase === 'blockRespond' || v.phase === 'reveal' || v.phase === 'lose')) {
      const claim = a.role ? roleCard(a.role, { cls: 'sm claim' }) : `<div class="pp-genic">${ACT_ICON[a.type]}</div>`;
      const target = a.target ? `<span class="pp-arrow">➜</span><span class="pp-who">${av(a.target)}<b>${nm(a.target)}</b></span>` : '';
      const block = v.block ? `<div class="pp-blockline ${v.phase === 'blockRespond' ? 'live' : ''}"><span class="pp-who">${av(v.block.p, 'xs')}<b>${nm(v.block.p)}</b></span> ${roleCard(v.block.role, { cls: 'xs' })} <span>${t('blk_' + a.type)} 🛑</span></div>` : '';
      return `<div class="pp-claimline ${v.phase === 'respond' ? 'live' : ''}">
          <span class="pp-who">${av(a.p)}<b>${nm(a.p)}</b></span>${claim}${target}</div>
        <div class="pp-court-line"><b>${ACT_ICON[a.type]} ${actName(a.type)}</b> · ${t('e_' + a.type)}</div>${block}`;
    }
    if (v.phase === 'lose') return `<div class="pp-court-line">${t('pLoseWait', { p: nm(v.lose.p) })}</div>`;
    return `<div class="pp-turn">${av(v.turn, '')}<div class="pp-court-line">${v.turn === me ? t('pYour').split('</b>')[0] + '</b>' : t('pWaiting', { p: nm(v.turn) })}</div></div>`;
  }

  // ---------- the reveal: drumroll, flip, verdict ----------
  function drawReveal(v, names) {
    const box = q('.pp-reveal');
    const rv = v.reveal;
    if (!rv || v.phase !== 'reveal') { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    if (shownReveal === rv.no) return;
    shownReveal = rv.no;
    timers.splice(0).forEach(clearTimeout);
    const roll = reduced() ? 0.2 : 1.1;
    const verdictAt = roll + 0.55;
    const c = esc(names[rv.claimant] ?? '?');
    const ch = esc(names[rv.challenger] ?? '?');
    const loser = esc(names[rv.loser] ?? '?');
    box.className = `pp-reveal ${rv.truth ? 'is-true' : 'is-lie'}`;
    box.style.setProperty('--verdict', verdictAt + 's');
    box.innerHTML = `
      <div class="pp-rv-head">${t('rvHead', { c: ch, p: c })}</div>
      <div class="pp-rv-claim">${c}: ${t('rvClaim', { r: roleName(rv.role) })}</div>
      <div class="pp-rv-mid">
        <div class="pp-flip" style="--d:${roll}s">
          <div class="pp-face pp-backface">${roleCard(null)}</div>
          <div class="pp-face pp-front">${rv.truth ? roleCard(rv.role) : `<div class="pp-card nope"><span class="pp-art">✖</span><span class="pp-name">${roleName(rv.role)}</span></div>`}</div>
        </div>
        <div class="pp-stamp">${rv.truth ? t('rvTrue') + ' 😇' : t('rvLie') + ' 🤥'}</div>
      </div>
      <div class="pp-rv-pick">${rv.truth ? t('rvShows', { p: c, r: roleName(rv.role) }) : t('rvNo', { p: c, r: roleName(rv.role) })} ${t('rvLoses', { p: loser })}</div>`;
    const at = (s, fn) => timers.push(setTimeout(fn, s * 1000));
    ctx.sfx.siren();
    at(0.35, () => ctx.sfx.drumroll(roll - 0.3));
    at(roll, () => ctx.sfx.flip());
    at(verdictAt, () => {
      if (rv.truth) ctx.sfx.truth(); else ctx.sfx.liar();
      if (!reduced()) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
      if (rv.loser === me) navigator.vibrate?.([80, 50, 80]);
      if (rv.loser !== me && (rv.challenger === me || rv.claimant === me)) setTimeout(() => confetti(50), 100);
      burst(rv.truth ? ['😇', '😱', '😬'] : ['🤥', '😂', '🚨']);
    });
  }

  function burst(emojis, n = 10) {
    if (reduced()) return;
    const tb = q('.pp-table');
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span');
      s.className = 'pp-burst';
      s.textContent = emojis[i % emojis.length];
      s.style.setProperty('--dx', (Math.random() * 260 - 130) + 'px');
      s.style.setProperty('--dy', (-60 - Math.random() * 120) + 'px');
      s.style.animationDelay = (i * 30) + 'ms';
      tb.appendChild(s);
      setTimeout(() => s.remove(), 1600);
    }
  }

  // floating "+3 🐚" over a seat
  function floatAt(pid, text, cls) {
    const seat = el.querySelector(`.pp-seat[data-seat-of="${CSS.escape(pid)}"]`);
    if (!seat) return;
    const f = document.createElement('span');
    f.className = 'pp-float ' + cls;
    f.textContent = text;
    seat.appendChild(f);
    setTimeout(() => f.remove(), 1300);
  }

  function resultHtml(v, names) {
    const res = v.result;
    const rows = res.rows;
    const final = res.sessionOver;
    const standings = final ? rows.slice().sort((a, b) => b.grandTotal - a.grandTotal) : null;
    const podium = final ? `<div class="podium">${[1, 0, 2].map((i) => standings[i] ? `
      <div class="pod p${i + 1}" style="--d:${[2, 3, 1][i]}">${avatar(roomPlayers[standings[i].id] ?? { pid: standings[i].id })}
        <b>${esc(standings[i].name)}</b><span>${standings[i].grandTotal} ${t('pts')}</span><div class="step">${i + 1}</div></div>` : '').join('')}</div>` : '';
    const awV = (a) => (a.k === 'aw_bandit' ? t('awShells', { v: a.v }) : a.k === 'aw_honest' ? t('awPct', { v: a.v }) : t('awV', { v: a.v }));
    const awards = final && res.awards?.length ? `<div class="awards">${res.awards.map((a, i) => `<div class="award" style="--d:${i}">${t(a.k)} <b>${esc(names[a.p] ?? '?')}</b> <small>${awV(a)}</small></div>`).join('')}</div>` : '';
    const lost = (id) => v.players.find((p) => p.id === id)?.allies.map((a) => (a.role ? ROLE_ICON[a.role] : '')).join('') ?? '';
    return `
      <div class="trophy">${final ? '🏆' : res.winner === me ? '👑' : '🎭'}</div>
      <h2 class="center">${final ? t('resFinal') : t('resRound', { n: v.round })}</h2>
      ${final ? podium : `<p class="center sl-news">${t('winner', { p: esc(names[res.winner] ?? '?') })}</p>`}
      <ol class="sl-ranks">
        ${rows.map((r, i) => `<li style="--d:${rows.length - i}" class="${r.id === me ? 'me' : ''}">
          <span class="pl">${r.place + 1}</span> ${avatar(roomPlayers[r.id] ?? { pid: r.id }, 'xs')}
          <span class="nm">${esc(r.name)} <small class="muted">${lost(r.id)}</small>${r.bet ? ` <small class="pp-betwon">${t('betWon')}</small>` : ''}</span>
          <span class="gain">${t('ptsGain', { n: r.points })}</span>
          <b class="tot">${r.grandTotal}</b></li>`).join('')}
      </ol>
      ${awards}
      <div class="row center">
        ${isHost ? `<button class="btn primary" data-x="next">${final ? t('playAgain') : t('nextRound')}</button>${final ? ` <button class="btn" data-x="end">${t('backLobby')}</button>` : ''}` : `<span class="muted">${t('waitNext')}</span>`}
        <button class="btn" data-x="hideResult">${t('seeTable')}</button>
      </div>`;
  }

  // ---------- updates from the host: sounds and animations from the difference ----------
  function react(v) {
    const p = prev;
    if (!p || p.round !== v.round) {
      ctx.sfx.deal(4);
      resultHidden = false;
      lastTick = -1;
      return;
    }
    const before = Object.fromEntries(p.players.map((x) => [x.id, x]));
    let gained = 0;
    for (const x of v.players) {
      const b = before[x.id];
      if (!b) continue;
      const d = x.shells - b.shells;
      if (d && x.alive) setTimeout(() => floatAt(x.id, `${d > 0 ? '+' : ''}${d} 🐚`, d > 0 ? 'up' : 'down'), 60);
      if (d > 0) gained = Math.max(gained, d);
      x.allies.forEach((a, i) => { if (a.up && !b.allies[i]?.up) flipNow.add(x.id + ':' + i); });
      if (b.alive && !x.alive) {
        setTimeout(() => { ctx.sfx.exile(); burst(['👻', '💨', '😵'], 8); }, 300);
        if (x.id === me) navigator.vibrate?.([120, 60, 120]);
      }
    }
    if (flipNow.size) { ctx.sfx.flip(); if ([...flipNow].some((k) => k.startsWith(me + ':'))) { navigator.vibrate?.([60, 40, 60]); if (!reduced()) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); } } }
    if (gained) setTimeout(() => ctx.sfx.coins(gained), 120);
    // a new claim
    if (v.phase === 'respond' && !v.blockOnly && (p.phase !== 'respond' || p.act?.p !== v.act?.p || p.act?.type !== v.act?.type)) {
      if (v.act.type === 'curse') ctx.sfx.curse(); else ctx.sfx.pop();
      if (v.act.target === me) navigator.vibrate?.([40, 30, 40]);
    }
    const lastLog = v.log[v.log.length - 1];
    if (lastLog && lastLog !== p.log[p.log.length - 1] && lastLog.k === 'act' && lastLog.a === 'revolt') ctx.sfx.slam();
    if (v.phase === 'blockRespond' && p.phase !== 'blockRespond') ctx.sfx.shield();
    if (v.phase === 'ended' && p.phase !== 'ended') {
      setTimeout(() => (v.result.sessionOver ? ctx.sfx.fanfare() : v.result.winner === me ? ctx.sfx.knock() : ctx.sfx.lose()), 350);
      if (v.result.winner === me || v.result.sessionOver) setTimeout(() => confetti(v.result.sessionOver ? 180 : 100), 600);
    }
    const nowMine = v.waitingOn.includes(me) && v.phase !== 'reveal';
    const wasMine = p.waitingOn.includes(me) && p.phase === v.phase;
    if (nowMine && !wasMine) {
      if (v.phase === 'action') { setTimeout(() => ctx.sfx.turn(), 250); navigator.vibrate?.(60); }
      lastTick = -1;
    }
    // a fresh peek of mine
    if ((v.peeks?.length ?? 0) && JSON.stringify(v.peeks.at(-1)) !== JSON.stringify(p.peeks?.at(-1))) {
      const x = v.peeks.at(-1);
      ctx.toast?.(t('peekSaw', { p: v.players.find((y) => y.id === x.p)?.name ?? '?', r: `${ROLE_ICON[x.role]} ${roleName(x.role)}` }).replace(/<\/?b>/g, ''), 'ok');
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
      view = v; // react() reads the new view through meP()
      react(v);
      if (prev && (prev.turn !== v.turn || prev.phase !== v.phase)) pick = null;
      prev = v;
      draw();
    },
  };
}
