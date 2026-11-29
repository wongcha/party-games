// The room host: runs in the browser of whoever created the room. It keeps the
// full game state and sends every player only their own view.
import { GAMES } from '../games/index.js';
import { store } from './net.js';

const BOT_NAMES = {
  easy: ['Noodle', 'Mochi', 'Bubbles', 'Pudding', 'Kiwi'],
  medium: ['Mango', 'Ziggy', 'Pepper', 'Coco', 'Biscuit'],
  hard: ['Tiger', 'Shadow', 'Blaze', 'Viper', 'Ace'],
};

const SAVE_KEY = (code) => `pg-host-${code}`;
const MAX_AGE = 24 * 3600 * 1000;

export function savedHost(code) {
  try {
    const s = JSON.parse(store.getItem(SAVE_KEY(code)));
    if (s && Date.now() - s.savedAt < MAX_AGE) return s;
  } catch {}
  return null;
}

export class Host {
  constructor(code, hostPid, saved = null) {
    this.code = code;
    this.hostPid = hostPid;
    this.players = saved?.players ?? []; // {pid, name, seated}
    this.gameId = saved?.gameId ?? 'dummy';
    this.status = saved?.status ?? 'lobby';
    this.state = saved?.state ?? null;
    this.conns = new Map(); // connId -> pid
    this.secrets = saved?.secrets ?? {}; // pid -> private secret (never broadcast)
    this.players.forEach((p) => { p.connected = !!p.bot; });
    this.botTimer = null;
    this.transport = null;
    this.localListener = null; // (msg) => void  for the host's own UI
  }

  attach(transport) { this.transport = transport; }

  get game() { return GAMES[this.gameId]; }

  save() {
    try {
      store.setItem(SAVE_KEY(this.code), JSON.stringify({
        savedAt: Date.now(), players: this.players.map(({ pid, name, seated, bot }) => ({ pid, name, seated, bot })),
        gameId: this.gameId, status: this.status, state: this.state, secrets: this.secrets,
      }));
    } catch {}
  }

  publicRoom() {
    return {
      code: this.code,
      hostPid: this.hostPid,
      gameId: this.gameId,
      status: this.status,
      players: this.players.map(({ pid, name, connected, seated, bot }) => ({ pid, name, connected, seated, bot })),
    };
  }

  sendTo(connId, msg) {
    if (connId === 'local') this.localListener?.(msg);
    else this.transport?.send(connId, msg);
  }

  pidConns(pid) {
    const out = [];
    for (const [c, p] of this.conns) if (p === pid) out.push(c);
    return out;
  }

  broadcast() {
    const room = this.publicRoom();
    for (const [connId, pid] of this.conns) {
      const view = this.state ? this.game.engine.view(this.state, pid) : null;
      this.sendTo(connId, { t: 'state', room, view });
    }
    this.save();
    this.tickBots();
  }

  // If it's a bot's turn, make its next move after a short pause so people can follow.
  tickBots() {
    clearTimeout(this.botTimer);
    const game = this.game;
    if (this.status !== 'playing' || !this.state || !game.bot) return;
    const turn = game.engine.currentPlayer(this.state);
    const bot = this.players.find((p) => p.pid === turn && p.bot);
    if (!bot) return;
    const delay = this.state.phase === 'draw' ? 900 : 1100;
    this.botTimer = setTimeout(() => {
      if (game.engine.currentPlayer(this.state) !== bot.pid) return;
      let copy = structuredClone(this.state);
      try {
        game.engine.act(copy, bot.pid, game.bot.botAction(copy, bot.pid, bot.bot));
      } catch (e) {
        if (!e.userError) console.error(e);
        copy = structuredClone(this.state);
        game.engine.act(copy, bot.pid, game.bot.fallbackAction(copy, bot.pid));
      }
      this.state = copy;
      this.broadcast();
    }, delay * (0.8 + Math.random() * 0.5));
  }

  leave(connId) {
    const pid = this.conns.get(connId);
    this.conns.delete(connId);
    const p = this.players.find((x) => x.pid === pid);
    if (p && this.pidConns(pid).length === 0) {
      p.connected = false;
      if (this.status === 'lobby') this.players = this.players.filter((x) => x !== p || x.pid === this.hostPid);
    }
    this.broadcast();
  }

  handle(connId, msg) {
    try {
      this._handle(connId, msg);
    } catch (e) {
      this.sendTo(connId, e.userError ? { t: 'error', key: e.key ?? e.message, args: e.args ?? {}, msg: e.message } : { t: 'error', key: 'somethingWrong', args: { e: e.message } });
      if (!e.userError) console.error(e);
    }
  }

  // "Ann" -> "Ann 2" if someone else in the room already uses that name
  uniqueName(name, pid) {
    const taken = new Set(this.players.filter((x) => x.pid !== pid).map((x) => x.name.toLowerCase()));
    if (!taken.has(name.toLowerCase())) return name;
    for (let i = 2; ; i++) {
      const n = `${name.slice(0, 13)} ${i}`;
      if (!taken.has(n.toLowerCase())) return n;
    }
  }

  _handle(connId, msg) {
    const err = (key, args = {}) => { const e = new Error(key); e.key = key; e.args = args; e.userError = true; throw e; };
    if (msg.t === 'hello') {
      const name = String(msg.name || 'Player').trim().slice(0, 16) || 'Player';
      const sec = String(msg.secret || '');
      if (!msg.pid || sec.length < 16) err('notYou');
      if (msg.pid === this.hostPid && connId !== 'local') err('notYou');
      let p = this.players.find((x) => x.pid === msg.pid);
      if (p && (p.bot || (this.secrets[p.pid] && this.secrets[p.pid] !== sec))) err('notYou');
      if (!p && this.status === 'playing') {
        // someone whose tab lost its saved id: let them take back a disconnected seat by name
        // (never the host's seat or a bot's)
        p = this.players.find((x) => !x.connected && x.seated && !x.bot && x.pid !== this.hostPid && x.name.toLowerCase() === name.toLowerCase());
        if (p) this.sendTo(connId, { t: 'adopt', pid: p.pid });
      }
      if (!p) {
        const seatedCount = this.players.filter((x) => x.seated).length;
        p = { pid: msg.pid, name: this.uniqueName(name, msg.pid), seated: this.status === 'lobby' && seatedCount < this.game.maxPlayers };
        this.players.push(p);
      } else if (!p.seated || this.status === 'lobby') {
        p.name = this.uniqueName(name, p.pid);
      }
      p.connected = true;
      this.secrets[p.pid] = sec;
      this.conns.set(connId, p.pid);
      this.broadcast();
      return;
    }
    const pid = this.conns.get(connId);
    if (!pid) err('notJoined');
    const isHost = pid === this.hostPid;
    switch (msg.t) {
      case 'rename': {
        const p = this.players.find((x) => x.pid === pid);
        if (this.status === 'playing' && p.seated) err('noRenameInGame');
        p.name = this.uniqueName(String(msg.name || '').trim().slice(0, 16) || p.name, p.pid);
        break;
      }
      case 'seat': { // host toggles who plays vs watches (lobby only)
        if (!isHost) err('onlyHost');
        if (this.status !== 'lobby') err('finishFirst');
        const p = this.players.find((x) => x.pid === msg.pid);
        if (!p) err('noSuchPlayer');
        if (!p.seated && this.players.filter((x) => x.seated).length >= this.game.maxPlayers) err('tooMany', { g: this.game.name, n: this.game.maxPlayers });
        p.seated = !p.seated;
        break;
      }
      case 'addBot': {
        if (!isHost) err('onlyHost');
        if (this.status !== 'lobby') err('addBotsBefore');
        if (!this.game.bot) err('noBots', { g: this.game.name });
        const level = this.game.bot.LEVELS[msg.level] ? msg.level : 'medium';
        if (this.players.filter((x) => x.seated).length >= this.game.maxPlayers) err('tooMany', { g: this.game.name, n: this.game.maxPlayers });
        const taken = new Set(this.players.map((p) => p.name));
        const name = BOT_NAMES[level].find((n) => !taken.has(n)) ?? 'Bot ' + (this.players.length + 1);
        this.players.push({ pid: 'bot-' + Math.random().toString(36).slice(2, 9), name, bot: level, seated: true, connected: true });
        break;
      }
      case 'kick': {
        if (!isHost) err('onlyHost');
        if (msg.pid === this.hostPid) err('cantRemoveSelf');
        if (this.status === 'playing' && this.players.find((x) => x.pid === msg.pid)?.seated) err('removeBetween');
        this.players = this.players.filter((x) => x.pid !== msg.pid);
        delete this.secrets[msg.pid];
        for (const c of this.pidConns(msg.pid)) { this.sendTo(c, { t: 'kicked' }); this.conns.delete(c); }
        break;
      }
      case 'game': {
        if (!isHost) err('onlyHost');
        if (this.status !== 'lobby') err('finishFirst');
        if (!GAMES[msg.gameId]) err('unknownGame');
        this.gameId = msg.gameId;
        break;
      }
      case 'start': {
        if (!isHost) err('onlyHost');
        const seated = this.players.filter((x) => x.seated);
        if (seated.length < this.game.minPlayers) err('tooFew', { g: this.game.name, n: this.game.minPlayers });
        if (seated.length > this.game.maxPlayers) err('tooMany', { g: this.game.name, n: this.game.maxPlayers });
        this.state = this.game.engine.setup(seated.map((p) => ({ id: p.pid, name: p.name })), msg.options ?? {});
        this.status = 'playing';
        break;
      }
      case 'nextRound': {
        if (!isHost) err('onlyHost');
        if (!this.state || this.state.phase !== 'ended') err('roundNotOver');
        this.state = this.game.engine.nextRound(this.state);
        break;
      }
      case 'endGame': {
        if (!isHost) err('onlyHost');
        this.status = 'lobby';
        this.state = null;
        this.players = this.players.filter((p) => p.connected || p.bot || p.pid === this.hostPid);
        break;
      }
      case 'action': {
        if (this.status !== 'playing') err('noGame');
        // act on a copy so a rejected move can never leave the game half-changed
        const copy = structuredClone(this.state);
        this.game.engine.act(copy, pid, msg.action);
        this.state = copy;
        break;
      }
      default:
        err('unknown');
    }
    this.broadcast();
  }
}
