import { hostRoom, joinRoom, isLocal, store } from './net.js';
import { Host, savedHost } from './host.js';
import { GAMES } from '../games/index.js';
import { sfx, getPrefs, setPref, onPrefs } from './sound.js';
import { avatar } from './fx.js';
import { t, getLang, setLang, onLang, card as cardName } from './i18n.js';

const gameDesc = (g) => t(g.id + 'Desc');

const $ = (sel, el = document) => el.querySelector(sel);
const app = $('#app');
const params = new URLSearchParams(location.search);
const code = (params.get('room') || '').replace(/\D/g, '').slice(0, 6) || null;

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function getPid() {
  let pid = store.getItem('pg-pid');
  if (!pid) { pid = 'p' + crypto.getRandomValues(new Uint32Array(2)).join('').slice(0, 14); store.setItem('pg-pid', pid); }
  return pid;
}
let pid = getPid();
// Private per-tab secret: proves to the host that this tab owns `pid`. Never shown to other players.
function getSecret() {
  let sec = store.getItem('pg-secret');
  if (!sec) { sec = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join(''); store.setItem('pg-secret', sec); }
  return sec;
}
const secret = getSecret();
const getName = () => store.getItem('pg-name') || localStorage.getItem('pg-name') || '';
const setName = (n) => { store.setItem('pg-name', n); localStorage.setItem('pg-name', n); };

function roomUrl(c) {
  const u = new URL(location.href);
  u.search = '';
  u.searchParams.set('room', c);
  if (isLocal) u.searchParams.set('local', '1');
  u.hash = '';
  return u.toString();
}

export function toast(msg, kind = 'error') {
  const box = document.createElement('div');
  box.className = 'toast ' + kind;
  box.textContent = msg;
  $('#toasts').appendChild(box);
  if (kind === 'error') sfx.error();
  setTimeout(() => box.remove(), 3500);
}

// ---------------- Home ----------------
function renderHome() {
  app.innerHTML = `
    <section class="home">
      <div class="floaters" aria-hidden="true">${['♠', '♥', '♦', '♣', '🎲', '🃏', '♥', '♠', '🎉', '♦', '♣', '⭐'].map((c, i) => `<span style="--i:${i}">${c}</span>`).join('')}</div>
      <h1 class="logo"><span>Party</span><span>Games</span></h1>
      <p class="sub">${t('tagline')}</p>
      <div class="panel pop">
        <label class="field">${t('yourName')}<input id="name" maxlength="16" placeholder="${t('namePh')}" value="${esc(getName())}"></label>
        <div class="join-row">
          <input id="code" inputmode="numeric" maxlength="6" placeholder="${t('roomCode')}" autocomplete="off">
          <button id="join" class="btn primary">${t('join')}</button>
        </div>
      </div>
      <h2 class="section-title">${t('orHost')}</h2>
      <div class="games">
        ${Object.values(GAMES).map((g, i) => `
          <button class="game-card pop" style="--d:${i}" data-game="${g.id}">
            <span class="game-art">${g.art ?? '🃏'}</span>
            <span class="game-info">
              <strong>${esc(g.name)}</strong>
              <span>${esc(gameDesc(g))}</span>
              <em>${t('playersRange', { a: g.minPlayers, b: g.maxPlayers })}${g.bot ? ' · ' + t('botsAvail') : ''}</em>
            </span>
          </button>`).join('')}
        <div class="game-card soon"><span class="game-art">✨</span><span class="game-info"><strong>${t('soon')}</strong><span>${t('soonSub')}</span></span></div>
      </div>
    </section>`;
  const needName = () => {
    const n = $('#name').value.trim();
    if (!n) { toast(t('typeName')); $('#name').focus(); return null; }
    setName(n);
    return n;
  };
  $('#join').onclick = () => {
    const c = $('#code').value.replace(/\D/g, '');
    if (c.length !== 6) return toast(t('codeDigits'));
    if (!needName()) return;
    location.href = roomUrl(c);
  };
  $('#code').onkeydown = (e) => { if (e.key === 'Enter') $('#join').click(); };
  app.querySelectorAll('.game-card').forEach((b) => {
    b.onclick = () => {
      if (!needName()) return;
      const c = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
      store.setItem('pg-hosting-' + c, JSON.stringify({ gameId: b.dataset.game, at: Date.now() }));
      location.href = roomUrl(c);
    };
  });
}

// ---------------- Name prompt for people arriving by link ----------------
function renderNamePrompt(onDone) {
  app.innerHTML = `
    <section class="home">
      <h1 class="logo small"><span>Party</span><span>Games</span></h1>
      <div class="panel pop">
        <p class="sub">${t('joining')} <b class="hl">${esc(code)}</b></p>
        <label class="field">${t('yourName')}<input id="name" maxlength="16" placeholder="${t('namePh')}" value="${esc(getName())}" autofocus></label>
        <button id="go" class="btn primary big">${t('letsPlay')}</button>
      </div>
      <p><a href="./">${t('home')}</a></p>
    </section>`;
  const go = () => {
    const n = $('#name').value.trim();
    if (!n) return toast(t('typeName'));
    setName(n);
    onDone();
  };
  $('#go').onclick = go;
  $('#name').onkeydown = (e) => { if (e.key === 'Enter') go(); };
}

// ---------------- Room ----------------
let send = () => {};
let lastRoom = null;
let lastView = null;
let gameUi = null; // {gameId, update}
let connStatus = 'connecting';
let isHost = false;

function onServer(msg) {
  if (msg.t === 'state') { lastRoom = msg.room; lastView = msg.view; render(); }
  else if (msg.t === 'error') toast(msg.key ? t(msg.key, Object.fromEntries(Object.entries(msg.args ?? {}).map(([k, v]) => [k, k === 'c' ? cardName(v) : typeof v === 'string' && v[0] === '@' ? t(v.slice(1)) : v]))) : msg.msg);
  else if (msg.t === 'adopt') { pid = msg.pid; store.setItem('pg-pid', pid); }
  else if (msg.t === 'emote') showEmote(msg.pid, msg.e);
  else if (msg.t === 'live') gameUi?.live?.(msg.data);
  else if (msg.t === 'kicked') { connStatus = 'kicked'; render(); }
}

// Floating emoji reaction from any player, over their seat if the game screen marks it.
function showEmote(from, e) {
  const p = lastRoom?.players.find((x) => x.pid === from);
  if (!p) return;
  const seat = document.querySelector(`[data-seat-of="${CSS.escape(from)}"]`);
  const box = document.createElement('div');
  box.className = 'emote';
  box.innerHTML = `<span class="emo">${esc(e)}</span>${seat ? '' : `<small>${esc(p.name)}</small>`}`;
  if (seat) {
    const r = seat.getBoundingClientRect();
    box.style.left = r.left + r.width / 2 + 'px';
    box.style.top = r.top + window.scrollY + 'px';
  } else {
    box.style.left = 20 + Math.random() * 60 + 'vw';
    box.style.top = window.scrollY + window.innerHeight * 0.6 + 'px';
  }
  document.body.appendChild(box);
  sfx.pop?.();
  setTimeout(() => box.remove(), 1800);
}

function statusBar() {
  const key = { connecting: 'connecting', 'no-host': 'noHost', disconnected: 'disconnected', kicked: 'kicked' }[connStatus];
  const text = key && t(key);
  return text ? `<div class="status-bar">${esc(text)}</div>` : '';
}

function render() {
  if (!lastRoom) {
    app.innerHTML = `<section class="home">${statusBar() || `<div class="status-bar">${t('loading')}</div>`}<p><a href="./">${t('home')}</a></p></section>`;
    return;
  }
  document.body.classList.toggle('in-game', lastRoom.status !== 'lobby');
  if (lastRoom.status === 'lobby') { gameUi = null; renderLobby(); return; }
  const game = GAMES[lastRoom.gameId];
  if (!gameUi || gameUi.gameId !== lastRoom.gameId || !app.contains(gameUi.el)) {
    app.innerHTML = '<div id="status"></div><div id="game"></div>';
    const el = $('#game');
    gameUi = { gameId: lastRoom.gameId, el, ...game.ui.mount(el, {
      act: (action) => send({ t: 'action', action }),
      emote: (e) => send({ t: 'emote', e }),
      live: (data) => send({ t: 'live', data }),
      host: (type) => send({ t: type }),
      toast,
      sfx,
    }) };
  }
  $('#status').innerHTML = statusBar();
  gameUi.update(lastView, lastRoom, { pid, isHost: lastRoom.hostPid === pid });
}

// House-rule options from the game's engine.OPTIONS. The host picks; everyone sees them.
const optValue = (o, v) => t(`${o.key}_${v}`) !== `${o.key}_${v}` ? t(`${o.key}_${v}`) : typeof v === 'boolean' ? t(v ? 'optOn' : 'optOff') : String(v);
function optionsPanel(game, values, amHost) {
  const spec = game.engine.OPTIONS;
  if (!spec || !values) return '';
  const changed = spec.filter((o) => values[o.key] !== game.engine.DEFAULT_OPTIONS[o.key]);
  const summary = changed.length ? changed.map((o) => `${t(o.label)}: ${optValue(o, values[o.key])}`).join(' · ') : t('standardRules');
  const rows = spec.map((o) => {
    const v = values[o.key];
    const changed = v !== game.engine.DEFAULT_OPTIONS[o.key];
    return amHost
      ? `<label class="opt ${changed ? 'changed' : ''}"><span>${t(o.label)}</span>
          <select data-opt="${o.key}">${o.choices.map((c, i) => `<option value="${i}" ${c === v ? 'selected' : ''}>${esc(optValue(o, c))}</option>`).join('')}</select></label>`
      : `<div class="opt ${changed ? 'changed' : ''}"><span>${t(o.label)}</span><b>${esc(optValue(o, v))}</b></div>`;
  }).join('');
  return `<details class="panel opts" ${optsOpen ? 'open' : ''}><summary><b>${t('houseRules')}</b> <span class="opt-sum">${esc(summary)}</span></summary><div class="opt-list">${rows}</div></details>`;
}

let optsOpen = false;
let lastLobbyCount = 0;
function renderLobby() {
  const r = lastRoom;
  const amHost = r.hostPid === pid;
  const game = GAMES[r.gameId];
  const seated = r.players.filter((p) => p.seated);
  const link = roomUrl(r.code);
  if (r.players.length > lastLobbyCount && lastLobbyCount) sfx.join();
  lastLobbyCount = r.players.length;
  const full = seated.length >= game.maxPlayers;
  app.innerHTML = `
    ${statusBar()}
    <section class="lobby">
      <div class="code-box pop">
        <div class="label">${t('roomCode')}</div>
        <div class="code">${[...r.code].map((d, i) => `<span style="--i:${i}">${esc(d)}</span>`).join('')}</div>
        <div class="row center">
          <button id="copy" class="btn">${t('copyLink')}</button>
          ${navigator.share ? `<button id="share" class="btn">${t('share')}</button>` : ''}
        </div>
        <div class="link">${esc(link)}</div>
      </div>
      <div class="panel">
        <h2>${t('game')}</h2>
        ${amHost ? `<select id="gamePick">${Object.values(GAMES).map((g) => `<option value="${g.id}" ${g.id === r.gameId ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>` : `<p class="big-name">${esc(game.name)}</p>`}
        <p class="muted">${esc(gameDesc(game))}</p>
      </div>
      <div class="panel">
        <h2>${t('players')} <span class="count">${seated.length}/${game.maxPlayers}</span></h2>
        <ul class="players">
          ${r.players.map((p) => `
            <li class="${p.connected ? '' : 'offline'}">
              ${avatar(p)}
              <span class="pname">${esc(p.name)}${p.pid === r.hostPid ? ' 👑' : ''}${p.pid === pid ? ` <i>${t('you')}</i>` : ''}
                <small>${p.bot ? `${t('bot')} · ${t('lvl_' + p.bot)}` : p.connected ? (p.seated ? t('playing') : t('watching')) : t('offline')}</small></span>
              ${amHost && !p.bot ? `<button class="btn small ghost" data-seat="${p.pid}">${p.seated ? t('watch') : t('play')}</button>` : ''}
              ${amHost && p.pid !== r.hostPid ? `<button class="btn small danger" data-kick="${p.pid}" title="${t('remove')}">✕</button>` : ''}
            </li>`).join('')}
        </ul>
        ${amHost && game.bot ? `
          <div class="bots">
            <span class="muted small">${t('addBot')}</span>
            ${Object.entries(game.bot.LEVELS).map(([k, l]) => `<button class="btn small bot-btn lvl-${k}" data-bot="${k}" ${full ? 'disabled' : ''}>${l.emoji} ${t('lvl_' + k)}</button>`).join('')}
          </div>` : ''}
        <div class="row rename"><input id="rename" maxlength="16" value="${esc(r.players.find((p) => p.pid === pid)?.name ?? getName())}"><button id="renameBtn" class="btn small">${t('rename')}</button></div>
      </div>
      ${optionsPanel(game, r.options, amHost)}
      ${amHost
        ? `<button id="start" class="btn primary big ${seated.length >= game.minPlayers ? 'pulse' : ''}" ${seated.length < game.minPlayers ? 'disabled' : ''}>${t('start', { g: esc(game.name) })}</button>
           ${seated.length < game.minPlayers ? `<p class="muted center">${t('needMore', { n: game.minPlayers })}</p>` : ''}
           <p class="muted center small">${t('keepOpen')}</p>`
        : `<p class="waiting center">${t('waitHost')}<span class="dots"><i>.</i><i>.</i><i>.</i></span></p>`}
    </section>`;
  app.querySelectorAll('[data-bot]').forEach((b) => { b.onclick = () => send({ t: 'addBot', level: b.dataset.bot }); });
  $('#copy').onclick = async () => {
    try { await navigator.clipboard.writeText(link); toast(t('linkCopied'), 'ok'); } catch { prompt(t('copyThis'), link); }
  };
  if ($('#share')) $('#share').onclick = () => navigator.share({ title: t('joinTitle'), text: t('joinText', { c: r.code }), url: link }).catch(() => {});
  const det = app.querySelector('details.opts');
  if (det) det.querySelector('summary').onclick = () => { optsOpen = !det.open; }; // runs before the toggle
  app.querySelectorAll('[data-opt]').forEach((sel) => {
    sel.onchange = () => {
      const spec = game.engine.OPTIONS.find((o) => o.key === sel.dataset.opt);
      send({ t: 'setOption', key: spec.key, value: spec.choices[+sel.value] });
    };
  });
  if ($('#gamePick')) $('#gamePick').onchange = (e) => send({ t: 'game', gameId: e.target.value });
  if ($('#start')) $('#start').onclick = () => send({ t: 'start' });
  app.querySelectorAll('[data-seat]').forEach((b) => { b.onclick = () => send({ t: 'seat', pid: b.dataset.seat }); });
  app.querySelectorAll('[data-kick]').forEach((b) => { b.onclick = () => send({ t: 'kick', pid: b.dataset.kick }); });
  $('#renameBtn').onclick = () => { const n = $('#rename').value.trim(); if (n) { setName(n); send({ t: 'rename', name: n }); } };
}

async function startHost(saved) {
  isHost = true;
  const flag = JSON.parse(store.getItem('pg-hosting-' + code) || 'null');
  const host = new Host(code, pid, saved);
  if (!saved && flag?.gameId && GAMES[flag.gameId]) host.gameId = flag.gameId;
  host.localListener = onServer;
  send = (m) => host.handle('local', m);
  host.handle('local', { t: 'hello', pid, secret, name: getName() });
  let transport = null;
  for (let attempt = 0; attempt < 8 && !transport; attempt++) {
    try {
      transport = await hostRoom(code, {
        onMessage: (c, m) => host.handle(c, m),
        onLeave: (c) => host.leave(c),
      });
    } catch (e) {
      // after a reload the old connection can hold the room id for a few seconds
      if (e.message === 'taken' && saved) { connStatus = 'connecting'; await new Promise((r) => setTimeout(r, 3000)); continue; }
      if (e.message === 'taken') {
        store.removeItem('pg-hosting-' + code);
        toast(t('codeTaken'));
        setTimeout(() => { location.href = './'; }, 1500);
        return;
      }
      console.error(e);
      connStatus = 'disconnected';
      toast(t('cantOpen', { e: e.type || e.message }));
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  if (!transport) { toast(t('cantOpen2')); return; }
  host.attach(transport);
  connStatus = 'connected';
  render();
}

function startClient() {
  const conn = joinRoom(code, {
    onOpen: () => conn.send({ t: 'hello', pid, secret, name: getName() }),
    onMessage: onServer,
    onStatus: (s) => { if (connStatus !== 'kicked') { connStatus = s; render(); } },
  });
  send = (m) => conn.send(m);
  render();
}

function enterRoom() {
  const saved = savedHost(code);
  if (saved || store.getItem('pg-hosting-' + code)) startHost(saved);
  else startClient();
}

function soundControls() {
  const box = document.createElement('div');
  box.className = 'sound-ctl';
  const draw = (p) => {
    box.innerHTML = `
      <button data-k="lang" class="on lang" title="${t('language')}">${getLang() === 'th' ? 'EN' : 'ไทย'}</button>
      <button data-k="music" class="${p.music ? 'on' : ''}" title="${t('music')}">🎵<b>${p.music ? '' : '╱'}</b></button>
      <button data-k="sfx" class="${p.sfx ? 'on' : ''}" title="${t('sfx')}">${p.sfx ? '🔊' : '🔇'}</button>`;
  };
  box.onclick = (e) => {
    const b = e.target.closest('[data-k]');
    if (!b) return;
    const k = b.dataset.k;
    if (k === 'lang') { setLang(getLang() === 'th' ? 'en' : 'th'); return; }
    setPref(k, !getPrefs()[k]);
    if (k === 'sfx') sfx.click();
  };
  onPrefs(draw);
  onLang(() => {
    draw(getPrefs());
    if (!code) renderHome();
    else if (!lastRoom && document.getElementById('go')) renderNamePrompt(enterRoom);
    else if (lastRoom) { if (gameUi?.refresh && lastRoom.status !== 'lobby') { gameUi.refresh(); } else render(); }
    else render();
  });
  draw(getPrefs());
  document.body.appendChild(box);
}
soundControls();
document.addEventListener('click', (e) => { if (e.target.closest('button.btn, .game-card')) sfx.click(); }, true);

if (!code) renderHome();
else if (!getName()) renderNamePrompt(enterRoom);
else enterRoom();
