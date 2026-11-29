import { hostRoom, joinRoom, isLocal, store } from './net.js';
import { Host, savedHost } from './host.js';
import { GAMES } from '../games/index.js';
import { sfx, getPrefs, setPref, onPrefs } from './sound.js';
import { avatar } from './fx.js';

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
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.textContent = msg;
  $('#toasts').appendChild(t);
  if (kind === 'error') sfx.error();
  setTimeout(() => t.remove(), 3500);
}

// ---------------- Home ----------------
function renderHome() {
  app.innerHTML = `
    <section class="home">
      <div class="floaters" aria-hidden="true">${['♠', '♥', '♦', '♣', '🎲', '🃏', '♥', '♠', '🎉', '♦', '♣', '⭐'].map((c, i) => `<span style="--i:${i}">${c}</span>`).join('')}</div>
      <h1 class="logo"><span>Party</span><span>Games</span></h1>
      <p class="sub">Make a room, share the code, play with friends. No sign-up! 🎉</p>
      <div class="panel pop">
        <label class="field">Your name<input id="name" maxlength="16" placeholder="e.g. Ploy" value="${esc(getName())}"></label>
        <div class="join-row">
          <input id="code" inputmode="numeric" maxlength="6" placeholder="Room code" autocomplete="off">
          <button id="join" class="btn primary">Join ➜</button>
        </div>
      </div>
      <h2 class="section-title">…or host a new game</h2>
      <div class="games">
        ${Object.values(GAMES).map((g, i) => `
          <button class="game-card pop" style="--d:${i}" data-game="${g.id}">
            <span class="game-art">🃏</span>
            <span class="game-info">
              <strong>${esc(g.name)}</strong>
              <span>${esc(g.description)}</span>
              <em>${g.minPlayers}–${g.maxPlayers} players${g.bot ? ' · bots available 🤖' : ''}</em>
            </span>
          </button>`).join('')}
        <div class="game-card soon"><span class="game-art">✨</span><span class="game-info"><strong>More games soon</strong><span>Tell us what to add next!</span></span></div>
      </div>
    </section>`;
  const needName = () => {
    const n = $('#name').value.trim();
    if (!n) { toast('Type your name first'); $('#name').focus(); return null; }
    setName(n);
    return n;
  };
  $('#join').onclick = () => {
    const c = $('#code').value.replace(/\D/g, '');
    if (c.length !== 6) return toast('Room codes have 6 digits');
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
        <p class="sub">You're joining room <b class="hl">${esc(code)}</b></p>
        <label class="field">Your name<input id="name" maxlength="16" placeholder="e.g. Ploy" autofocus></label>
        <button id="go" class="btn primary big">Let's play! ➜</button>
      </div>
      <p><a href="./">← Home</a></p>
    </section>`;
  const go = () => {
    const n = $('#name').value.trim();
    if (!n) return toast('Type your name first');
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
  else if (msg.t === 'error') toast(msg.msg);
  else if (msg.t === 'adopt') { pid = msg.pid; store.setItem('pg-pid', pid); }
  else if (msg.t === 'kicked') { connStatus = 'kicked'; render(); }
}

function statusBar() {
  const text = {
    connecting: 'Connecting to the room…',
    'no-host': "Can't find this room. Check the code, or the host may have closed their tab.",
    disconnected: 'Connection lost. Reconnecting…',
    kicked: 'The host removed you from this room.',
  }[connStatus];
  return text ? `<div class="status-bar">${esc(text)}</div>` : '';
}

function render() {
  if (!lastRoom) {
    app.innerHTML = `<section class="home">${statusBar() || '<div class="status-bar">Loading…</div>'}<p><a href="./">← Home</a></p></section>`;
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
      host: (t) => send({ t }),
      toast,
      sfx,
    }) };
  }
  $('#status').innerHTML = statusBar();
  gameUi.update(lastView, lastRoom, { pid, isHost: lastRoom.hostPid === pid });
}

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
        <div class="label">Room code</div>
        <div class="code">${[...r.code].map((d, i) => `<span style="--i:${i}">${esc(d)}</span>`).join('')}</div>
        <div class="row center">
          <button id="copy" class="btn">📋 Copy link</button>
          ${navigator.share ? '<button id="share" class="btn">📤 Share</button>' : ''}
        </div>
        <div class="link">${esc(link)}</div>
      </div>
      <div class="panel">
        <h2>🎮 Game</h2>
        ${amHost ? `<select id="gamePick">${Object.values(GAMES).map((g) => `<option value="${g.id}" ${g.id === r.gameId ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>` : `<p class="big-name">${esc(game.name)}</p>`}
        <p class="muted">${esc(game.description)}</p>
      </div>
      <div class="panel">
        <h2>👥 Players <span class="count">${seated.length}/${game.maxPlayers}</span></h2>
        <ul class="players">
          ${r.players.map((p) => `
            <li class="${p.connected ? '' : 'offline'}">
              ${avatar(p)}
              <span class="pname">${esc(p.name)}${p.pid === r.hostPid ? ' 👑' : ''}${p.pid === pid ? ' <i>(you)</i>' : ''}
                <small>${p.bot ? `Bot · ${esc(game.bot.LEVELS[p.bot]?.label ?? p.bot)}` : p.connected ? (p.seated ? 'playing' : 'watching') : 'offline'}</small></span>
              ${amHost && !p.bot ? `<button class="btn small ghost" data-seat="${p.pid}">${p.seated ? 'Watch' : 'Play'}</button>` : ''}
              ${amHost && p.pid !== r.hostPid ? `<button class="btn small danger" data-kick="${p.pid}" title="Remove">✕</button>` : ''}
            </li>`).join('')}
        </ul>
        ${amHost && game.bot ? `
          <div class="bots">
            <span class="muted small">Add a bot:</span>
            ${Object.entries(game.bot.LEVELS).map(([k, l]) => `<button class="btn small bot-btn lvl-${k}" data-bot="${k}" ${full ? 'disabled' : ''}>${l.emoji} ${esc(l.label)}</button>`).join('')}
          </div>` : ''}
        <div class="row rename"><input id="rename" maxlength="16" value="${esc(r.players.find((p) => p.pid === pid)?.name ?? getName())}"><button id="renameBtn" class="btn small">Rename</button></div>
      </div>
      ${amHost
        ? `<button id="start" class="btn primary big ${seated.length >= game.minPlayers ? 'pulse' : ''}" ${seated.length < game.minPlayers ? 'disabled' : ''}>▶ Start ${esc(game.name)}</button>
           ${seated.length < game.minPlayers ? `<p class="muted center">Invite friends or add a bot to start (min ${game.minPlayers} players).</p>` : ''}
           <p class="muted center small">Keep this tab open: your browser is running the room.</p>`
        : '<p class="waiting center">Waiting for the host to start<span class="dots"><i>.</i><i>.</i><i>.</i></span></p>'}
    </section>`;
  app.querySelectorAll('[data-bot]').forEach((b) => { b.onclick = () => send({ t: 'addBot', level: b.dataset.bot }); });
  $('#copy').onclick = async () => {
    try { await navigator.clipboard.writeText(link); toast('Link copied', 'ok'); } catch { prompt('Copy this link', link); }
  };
  if ($('#share')) $('#share').onclick = () => navigator.share({ title: 'Join my game', text: `Room code ${r.code}`, url: link }).catch(() => {});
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
  host.handle('local', { t: 'hello', pid, name: getName() });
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
        toast('That code was taken, making a new room…');
        setTimeout(() => { location.href = './'; }, 1500);
        return;
      }
      console.error(e);
      connStatus = 'disconnected';
      toast('Could not open the room online: ' + (e.type || e.message));
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  if (!transport) { toast('Could not open the room. Check your internet and reload.'); return; }
  host.attach(transport);
  connStatus = 'connected';
  render();
}

function startClient() {
  const conn = joinRoom(code, {
    onOpen: () => conn.send({ t: 'hello', pid, name: getName() }),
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
      <button data-k="music" class="${p.music ? 'on' : ''}" title="Music">${p.music ? '🎵' : '🎵'}<b>${p.music ? '' : '╱'}</b></button>
      <button data-k="sfx" class="${p.sfx ? 'on' : ''}" title="Sound effects">${p.sfx ? '🔊' : '🔇'}</button>`;
  };
  box.onclick = (e) => {
    const b = e.target.closest('[data-k]');
    if (!b) return;
    const k = b.dataset.k;
    setPref(k, !getPrefs()[k]);
    if (k === 'sfx') sfx.click();
  };
  onPrefs(draw);
  draw(getPrefs());
  document.body.appendChild(box);
}
soundControls();
document.addEventListener('click', (e) => { if (e.target.closest('button.btn, .game-card')) sfx.click(); }, true);

if (!code) renderHome();
else if (!getName()) renderNamePrompt(enterRoom);
else enterRoom();
