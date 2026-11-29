// Dummy game screen. Receives the player's view from the host and sends actions.
import { classifyMeld, cardValue, rankNum, SPETO } from './engine.js';
import { avatar, confetti } from '../../js/fx.js';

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
const pretty = (c) => c.slice(0, -1) + SUIT_SYM[c.slice(-1)];
const prettyLog = (line) => line.replace(/\b(10|[2-9AJQK])([SHDC])\b/g, (_, r, s) => r + SUIT_SYM[s]);

const RULES = `
<h2>How to play Dummy (ดัมมี่)</h2>
<p><b>Goal:</b> score points by putting cards on the table in melds, and get rid of all your cards to knock.</p>
<p><b>Deal:</b> 2 players get 11 cards, 3 players get 9, 4 players get 7. One card starts the discard pile: that's the <b>head card (หัว)</b>.</p>
<p><b>Melds:</b> 3–4 cards of the same rank, or 3+ cards in a row of the same suit (A is low: A-2-3).</p>
<p><b>Your turn:</b></p>
<ol>
<li><b>Draw (จั่ว)</b> one card from the stock, <b>or collect (เก็บ)</b> any card from the discard pile. Collecting takes that card and every card on top of it, and the card you picked must go on the table straight away: tap it, then pick 2+ cards from your hand to meld with it (or tap a meld on the table to lay it off there).</li>
<li>Optionally <b>meld (ลง)</b> more cards and <b>lay off (ฝาก)</b> single cards onto any meld on the table, yours or anyone's.</li>
<li><b>Discard (ทิ้ง)</b> one card. If it's your last card you <b>knock (น็อค)</b> and the round ends.</li>
</ol>
<p><b>Card points:</b> A = 15, 2–9 = 5, 10/J/Q/K = 10, and the <b>speto (สเปโต)</b> cards Q♠ and 2♣ = 50.</p>
<p><b>Scoring at the end of a round:</b> cards you put on the table count plus, cards still in your hand count minus.</p>
<ul>
<li>Collecting the head card: +50</li>
<li>Knock: +50. Dark knock (น็อคมืด, every card went down in your knocking turn): +100</li>
<li>Discarding a card that fits a meld on the table and the next player collects it (ทิ้งโง่): −50</li>
<li>Discarding a speto card that the next player collects: −50</li>
</ul>
<p>If the stock runs out, the next player can still collect; otherwise the round ends with no knock.</p>
<p class="muted">House rules differ around Thailand. Tell us which variants your group uses and we can add them as options.</p>
`;

export function mount(el, ctx) {
  let view = null;
  let room = null;
  let me = null;
  let isHost = false;
  let sel = new Set(); // selected hand cards
  let selDiscard = null; // index
  let selMeld = null; // id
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
    <div class="d-prompt"></div>
    <div class="d-actions"></div>
    <div class="d-handbar">
      <span class="d-handinfo"></span>
      <span><button class="btn small" data-x="sort">Sort</button> <button class="btn small" data-x="rules">Rules</button> <button class="btn small" data-x="log">Log</button>
      <span class="d-hostmenu"></span></span>
    </div>
    <div class="d-hand"></div>
    <div class="d-log hidden"></div>
    <div class="d-modal hidden"></div>
  </div>`;
  const q = (s) => el.querySelector(s);

  el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-hand],[data-discard],[data-meld],[data-act],[data-x]');
    if (!t || !view) return;
    if (t.dataset.hand) {
      const c = t.dataset.hand;
      sel.has(c) ? sel.delete(c) : sel.add(c);
    } else if (t.dataset.discard != null) {
      const i = +t.dataset.discard;
      selDiscard = selDiscard === i ? null : i;
    } else if (t.dataset.meld) {
      const id = +t.dataset.meld;
      selMeld = selMeld === id ? null : id;
    } else if (t.dataset.act) {
      doAct(t.dataset.act);
      return;
    } else if (t.dataset.x) {
      const x = t.dataset.x;
      if (x === 'sort') { sortMode = sortMode === 'suit' ? 'rank' : 'suit'; localStorage.setItem('dummy-sort', sortMode); }
      if (x === 'log') showLog = !showLog;
      if (x === 'rules') { openModal(RULES + '<button class="btn primary" data-x="close">Got it</button>'); return; }
      if (x === 'close') { q('.d-modal').classList.add('hidden'); return; }
      if (x === 'next') { ctx.host('nextRound'); return; }
      if (x === 'end') { if (confirm('End the game and go back to the lobby? Scores will be reset.')) ctx.host('endGame'); return; }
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
    if (kind === 'collect') a = selMeld != null && cards.length === 0 ? { type: 'collect', index: selDiscard, meldId: selMeld } : { type: 'collect', index: selDiscard, cards };
    if (kind === 'meld') a = { type: 'meld', cards };
    if (kind === 'layoff') a = { type: 'layoff', card: cards[0], meldId: selMeld };
    if (kind === 'discard') a = { type: 'discard', card: cards[0] };
    if (!a) return;
    sel.clear(); selDiscard = null; selMeld = null;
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
    if (selMeld != null && !v.melds.some((m) => m.id === selMeld)) selMeld = null;

    // top: players and scores
    q('.d-top').innerHTML = `
      <div class="d-round">Round ${v.round} · Stock <b>${v.stock}</b></div>
      <div class="d-players">${v.players.map((p) => {
        const rp = roomPlayers[p.id] ?? { pid: p.id };
        const turn = p.turn && v.phase !== 'ended';
        return `
        <div class="d-pl ${turn ? 'turn' : ''} ${p.id === me ? 'me' : ''} ${rp.connected === false ? 'offline' : ''}">
          ${avatar(rp, 'sm')}
          <div class="d-pl-txt">
            <div class="n">${esc(p.name)}${p.id === me ? ' (you)' : ''}</div>
            <div class="s"><b>${p.total}</b> pts · ${p.cards}🂠${turn && rp.bot ? ' <span class="thinking">thinking<span class="dots"><i>.</i><i>.</i><i>.</i></span></span>' : ''}</div>
          </div>
        </div>`;
      }).join('')}</div>`;

    // table: melds by owner, then discard pile
    const byOwner = v.players.map((p) => ({ p, melds: v.melds.filter((m) => m.owner === p.id) }));
    const canPickMeld = myTurn() && (v.phase === 'play' || selDiscard != null);
    q('.d-table').innerHTML = `
      <div class="d-melds">
        ${v.melds.length === 0 ? '<span class="muted small">No melds on the table yet</span>' : byOwner.filter(({ melds }) => melds.length).map(({ p, melds }) => `
          <div class="d-owner"><span class="d-owner-n">${esc(p.name)}</span>
            ${melds.length ? melds.map((m) => `
              <div class="meld ${selMeld === m.id ? 'sel' : ''} ${canPickMeld ? 'pickable' : ''} ${animate.melds.has(m.id) ? 'pop-in' : ''}" data-meld="${m.id}">
                ${m.cards.map((x) => cardHtml(x.c, { cls: 'sm' + (x.by !== m.owner ? ' laid' : ''), attrs: x.by !== m.owner ? `title="laid off by ${esc(names[x.by] ?? '')}"` : '' })).join('')}
              </div>`).join('') : ''}
          </div>`).join('')}
      </div>
      <div class="d-piles">
        <div class="stock">${v.stock ? '<div class="card back"></div>' : '<div class="card empty"></div>'}<div class="small">${v.stock} left</div></div>
        <div class="discard">
          ${v.discard.length ? v.discard.map((c, i) => {
            let cls = 'sm';
            if (selDiscard != null && i >= selDiscard) cls += i === selDiscard ? ' sel' : ' taken';
            if (myTurn() && v.phase === 'draw') cls += ' pickable';
            if (animate.discardTop && i === v.discard.length - 1) cls += ' fly-in';
            return cardHtml(c, { cls, attrs: `data-discard="${i}"`, badge: c === v.head ? '<span class="head">หัว</span>' : '' });
          }).join('') : '<span class="muted small">discard pile is empty</span>'}
        </div>
      </div>`;

    // prompt + actions
    let prompt = '';
    let actions = '';
    const n = sel.size;
    const first = [...sel][0];
    if (v.phase === 'ended') {
      prompt = 'Round over.';
    } else if (!v.hand) {
      prompt = `You're watching. It's ${esc(names[v.turn])}'s turn.`;
    } else if (v.turn !== me) {
      prompt = `Waiting for ${esc(names[v.turn])}…`;
    } else if (v.phase === 'draw') {
      if (selDiscard == null) prompt = '<b>Your turn.</b> Draw from the stock, or tap a discard card to collect it.';
      else {
        const target = v.discard[selDiscard];
        const extra = v.discard.length - 1 - selDiscard;
        prompt = `Collect <b>${pretty(target)}</b>${extra ? ` (and the ${extra} card${extra > 1 ? 's' : ''} above it)` : ''}: pick 2+ cards from your hand to meld with it, or tap a meld to lay it off.`;
      }
      const canCollect = selDiscard != null && ((n >= 2 && classifyMeld([v.discard[selDiscard], ...sel], v.opts)) || (n === 0 && selMeld != null));
      actions = `
        <button class="btn primary" data-act="draw">${v.stock ? 'Draw · จั่ว' : 'End round (stock empty)'}</button>
        <button class="btn primary" data-act="collect" ${canCollect ? '' : 'disabled'}>Collect · เก็บ</button>`;
    } else {
      const validMeld = n >= 3 && classifyMeld([...sel], v.opts);
      prompt = '<b>Your turn.</b> Meld or lay off if you can, then discard one card.';
      if (n >= 3 && !validMeld) prompt = 'Those cards are not a meld (need 3+ of a rank, or 3+ in a row of one suit).';
      const lastCard = hand.length === 1;
      actions = `
        <button class="btn primary" data-act="meld" ${validMeld ? '' : 'disabled'}>Meld · ลง</button>
        <button class="btn primary" data-act="layoff" ${n === 1 && selMeld != null ? '' : 'disabled'}>Lay off · ฝาก</button>
        <button class="btn ${lastCard ? 'gold' : 'warn'}" data-act="discard" ${n === 1 ? '' : 'disabled'}>${lastCard ? 'Knock! · น็อค' : 'Discard · ทิ้ง'}${n === 1 ? ' ' + pretty(first) : ''}</button>`;
    }
    q('.d-prompt').innerHTML = prompt;
    q('.d-actions').innerHTML = actions;

    // hand
    q('.d-handinfo').innerHTML = v.hand ? `Your hand (${hand.length}) · ${hand.reduce((t, c) => t + cardValue(c, v.opts), 0)} pts at risk` : '';
    let k = 0;
    q('.d-hand').innerHTML = sortHand(hand).map((c) => {
      const isNew = animate.hand.has(c);
      return cardHtml(c, { cls: (sel.has(c) ? 'sel' : '') + (isNew ? ' deal-in' : ''), attrs: `data-hand="${c}"${isNew ? ` style="--k:${k++}"` : ''}` });
    }).join('');
    animate = { hand: new Set(), discardTop: false, melds: new Set() };
    q('.d-hostmenu').innerHTML = isHost ? '<button class="btn small danger" data-x="end">End game</button>' : '';

    // log
    const log = q('.d-log');
    log.classList.toggle('hidden', !showLog);
    log.innerHTML = v.log.slice().reverse().map((l) => `<div>${esc(prettyLog(l))}</div>`).join('');

    // round result
    const m = q('.d-modal');
    if (v.result && !resultHidden) {
      const rows = v.result.rows.slice().sort((a, b) => b.grandTotal - a.grandTotal);
      openModal(`
        <div class="trophy">${v.result.knocker === me ? '🏆' : v.result.knocker ? '💥' : '🃏'}</div>
        <h2 class="center">${v.result.knocker ? `${esc(names[v.result.knocker])} knocked!` : 'Round over'}</h2>
        <table class="score">
          <tr><th>Player</th><th>Table</th><th>Hand</th><th>Bonus</th><th>Round</th><th>Total</th></tr>
          ${rows.map((r, i) => `<tr class="${i === 0 ? 'lead' : ''}"><td>${i === 0 ? '👑 ' : ''}${esc(r.name)}</td><td>+${r.melded}</td><td>${r.inHand}</td><td>${r.bonus >= 0 ? '+' : ''}${r.bonus}</td><td><b>${r.total}</b></td><td><b>${r.grandTotal}</b></td></tr>
            ${r.bonuses.length ? `<tr class="b"><td colspan="6">${r.bonuses.map((b) => `${esc(prettyLog(b.label))} ${b.points > 0 ? '+' : ''}${b.points}`).join(' · ')}</td></tr>` : ''}
            ${r.hand.length ? `<tr class="b"><td colspan="6">Left in hand: ${r.hand.map(pretty).join(' ')}</td></tr>` : ''}`).join('')}
        </table>
        <div class="row center">
          ${isHost ? '<button class="btn primary" data-x="next">Next round</button>' : '<span class="muted">Waiting for the host to start the next round…</span>'}
          <button class="btn" data-x="hideResult">See table</button>
        </div>`);
    } else if (v.result && resultHidden) {
      m.classList.add('hidden');
      q('.d-prompt').innerHTML = 'Round over. <button class="btn small" data-x="showResult">Show scores</button>';
    } else if (m.querySelector('.score')) {
      m.classList.add('hidden');
    }
  }

  return {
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
        const prevCards = prev.melds.reduce((t, m) => t + m.cards.length, 0);
        const nowCards = v.melds.reduce((t, m) => t + m.cards.length, 0);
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
        selDiscard = null; selMeld = null;
        lastTurnKey = turnKey;
      }
      view = v; room = r; me = info.pid; isHost = info.isHost;
      draw();
    },
  };
}
