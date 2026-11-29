// Networking. The host's browser is the server: players connect to it directly.
// Default transport: WebRTC via PeerJS (free public signalling server, no account).
// Add ?local=1 to the URL to use BroadcastChannel instead (tabs of one browser),
// which is handy for testing without internet.

const PREFIX = 'pgth-partygames-';
const useLocal = new URLSearchParams(location.search).has('local');

// ---------- PeerJS ----------
function peerHost(code, h) {
  return new Promise((resolve, reject) => {
    const peer = new window.Peer(PREFIX + code, { debug: 1 });
    const conns = new Map();
    let opened = false;
    peer.on('open', () => {
      opened = true;
      resolve({
        send: (id, msg) => { const c = conns.get(id); if (c && c.open) c.send(msg); },
        close: () => peer.destroy(),
      });
    });
    peer.on('connection', (conn) => {
      conn.on('open', () => { conns.set(conn.peer, conn); h.onJoin?.(conn.peer); });
      conn.on('data', (msg) => h.onMessage(conn.peer, msg));
      const gone = () => { if (conns.get(conn.peer) === conn) { conns.delete(conn.peer); h.onLeave?.(conn.peer); } };
      conn.on('close', gone);
      conn.on('error', gone);
    });
    peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => peer.reconnect(), 1000); });
    peer.on('error', (e) => {
      if (!opened) { peer.destroy(); reject(e.type === 'unavailable-id' ? new Error('taken') : e); }
      else console.warn('peer error', e.type, e);
    });
  });
}

function peerJoin(code, h) {
  let peer = null;
  let conn = null;
  let stopped = false;
  let retry = null;
  const status = (s) => h.onStatus?.(s);
  const connect = () => {
    if (stopped) return;
    status('connecting');
    if (!peer || peer.destroyed) {
      peer = new window.Peer({ debug: 1 });
      peer.on('open', open);
      peer.on('error', (e) => {
        if (e.type === 'peer-unavailable') status('no-host');
        else console.warn('peer error', e.type);
        schedule();
      });
      peer.on('disconnected', () => { if (!peer.destroyed) peer.reconnect(); });
    } else if (peer.open) open();
  };
  const open = () => {
    conn = peer.connect(PREFIX + code, { reliable: true });
    conn.on('open', () => { status('connected'); h.onOpen?.(); });
    conn.on('data', (msg) => h.onMessage(msg));
    conn.on('close', () => { status('disconnected'); schedule(); });
    conn.on('error', () => schedule());
  };
  const schedule = () => {
    if (stopped || retry) return;
    retry = setTimeout(() => { retry = null; if (!conn || !conn.open) connect(); }, 2500);
  };
  connect();
  return {
    send: (msg) => { if (conn && conn.open) conn.send(msg); },
    close: () => { stopped = true; peer?.destroy(); },
  };
}

// ---------- BroadcastChannel (local testing) ----------
function localHost(code, h) {
  const ch = new BroadcastChannel('pg-' + code);
  const seen = new Set();
  ch.onmessage = ({ data }) => {
    if (data.to !== 'host') return;
    if (data.hello) { seen.add(data.from); h.onJoin?.(data.from); ch.postMessage({ to: data.from, welcome: true }); return; }
    if (data.bye) { seen.delete(data.from); h.onLeave?.(data.from); return; }
    h.onMessage(data.from, data.msg);
  };
  // tell clients that were waiting
  ch.postMessage({ to: '*', hostUp: true });
  return Promise.resolve({
    send: (id, msg) => ch.postMessage({ to: id, msg }),
    close: () => ch.close(),
  });
}

function localJoin(code, h) {
  const ch = new BroadcastChannel('pg-' + code);
  const me = 'c' + Math.random().toString(36).slice(2, 10);
  let connected = false;
  ch.onmessage = ({ data }) => {
    if (data.to === '*' && data.hostUp) { ch.postMessage({ to: 'host', from: me, hello: true }); return; }
    if (data.to !== me) return;
    if (data.welcome) { connected = true; h.onStatus?.('connected'); h.onOpen?.(); return; }
    h.onMessage(data.msg);
  };
  h.onStatus?.('connecting');
  ch.postMessage({ to: 'host', from: me, hello: true });
  addEventListener('pagehide', () => ch.postMessage({ to: 'host', from: me, bye: true }));
  return {
    send: (msg) => { if (connected) ch.postMessage({ to: 'host', from: me, msg }); },
    close: () => ch.close(),
  };
}

export const hostRoom = (code, h) => (useLocal ? localHost(code, h) : peerHost(code, h));
export const joinRoom = (code, h) => (useLocal ? localJoin(code, h) : peerJoin(code, h));
export const isLocal = useLocal;
// Each browser tab is its own player (and only the tab that created a room hosts it),
// so player ids and host state live in sessionStorage, which survives reloads of that tab.
// A player who closes the tab can take their seat back by rejoining with the same name.
export const store = sessionStorage;
