// Thai / English text. t('key', {vars}) returns the string in the current language.
const SAVED = localStorage.getItem('pg-lang');
let lang = SAVED || ((navigator.language || '').toLowerCase().startsWith('th') ? 'th' : 'en');
const listeners = new Set();

export const getLang = () => lang;
export function setLang(l) {
  lang = l;
  localStorage.setItem('pg-lang', l);
  document.documentElement.lang = l;
  listeners.forEach((fn) => fn(l));
}
export const onLang = (fn) => listeners.add(fn);
document.documentElement.lang = lang;

const SUIT_SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
export const card = (c) => (c ? c.slice(0, -1) + SUIT_SYM[c.slice(-1)] : '');

const D = {
  en: {
    // platform
    tagline: 'Make a room, share the code, play with friends. No sign-up! 🎉',
    yourName: 'Your name', namePh: 'e.g. Ploy', roomCode: 'Room code', join: 'Join ➜',
    orHost: '…or host a new game', playersRange: '{a}–{b} players', botsAvail: 'bots available 🤖',
    soon: 'More games soon', soonSub: 'Tell us what to add next!',
    typeName: 'Type your name first', codeDigits: 'Room codes have 6 digits',
    joining: "You're joining room", letsPlay: "Let's play! ➜", home: '← Home',
    connecting: 'Connecting to the room…', noHost: "Can't find this room. Check the code, or the host may have closed their tab.",
    disconnected: 'Connection lost. Reconnecting…', kicked: 'The host removed you from this room.', loading: 'Loading…',
    copyLink: '📋 Copy link', share: '📤 Share', linkCopied: 'Link copied', copyThis: 'Copy this link',
    game: '🎮 Game', players: '👥 Players', you: '(you)', bot: 'Bot', playing: 'playing', watching: 'watching', offline: 'offline',
    watch: 'Watch', play: 'Play', remove: 'Remove', addBot: 'Add a bot:', rename: 'Rename',
    start: '▶ Start {g}', needMore: 'Invite friends or add a bot to start (min {n} players).',
    keepOpen: 'Keep this tab open: your browser is running the room.', waitHost: 'Waiting for the host to start',
    codeTaken: 'That code was taken, making a new room…', cantOpen: 'Could not open the room online: {e}', cantOpen2: 'Could not open the room. Check your internet and reload.',
    joinText: 'Room code {c}', joinTitle: 'Join my game', music: 'Music', sfx: 'Sound effects', language: 'ภาษาไทย',
    lvl_easy: 'Easy', lvl_medium: 'Medium', lvl_hard: 'Hard',
    houseRules: '⚙️ House rules', optOn: 'On', optOff: 'Off', standardRules: 'standard rules (tap to see)',
    dummyDesc: 'Thai rummy for 2–4 players, ดัมมี่ทุย rules. Collect, meld, lay off and knock.',
    // host errors
    onlyHost: 'Only the host can do that', finishFirst: 'Finish the game first', notJoined: 'Not joined yet',
    noRenameInGame: "You can't rename during a game", tooMany: '{g} is for at most {n} players', tooFew: '{g} needs at least {n} players',
    noSuchPlayer: 'No such player', cantRemoveSelf: "You can't remove yourself", removeBetween: 'Players in the game can only be removed between games',
    unknownGame: 'Unknown game', noGame: 'No game running', roundNotOver: 'The round is not over yet', addBotsBefore: 'Add bots before starting',
    noBots: '{g} has no bots yet', notYou: 'This seat belongs to someone else. Reload the page to join as yourself.', somethingWrong: 'Something went wrong: {e}',
    // dummy errors
    needPlayers: 'Dummy needs 2–4 players', roundOver: 'The round is over', notYourTurn: "It's not your turn",
    alreadyDrew: 'You already drew this turn', collectInsteadOfDraw: 'You can only collect instead of drawing',
    pickDiscard: 'Pick a card from the discard pile', dontHave: "You don't have {c}", noSuchMeld: 'That meld does not exist',
    mustBeBorn: 'You must meld (เกิด) before you can lay off (ฝาก)', doesNotFit: '{c} does not fit that meld',
    collectNeedsTwo: 'Choose at least 2 cards to meld with the collected card', notAMeld: 'Those cards do not make a valid meld',
    keepOne: 'You must keep at least one card to discard', drawFirst: 'Draw or collect first', pickMeld: 'Pick a meld on the table', unknown: 'Unknown action',
    // dummy screen
    round: 'Round {n}', stock: 'Stock', pts: 'pts', thinking: 'thinking', left: '{n} left', noMelds: 'No melds on the table yet',
    emptyPile: 'discard pile is empty', head: 'หัว', onTable: '{n} pts on table', notBornYet: 'not melded yet',
    layoffs: 'ฝาก', layoffOn: 'on {p}', laidBy: 'laid off by {p}',
    pRoundOver: 'Round over.', pWatching: "You're watching. It's {p}'s turn.", pWaiting: 'Waiting for {p}…',
    pDraw: '<b>Your turn.</b> Draw from the stock, or tap a discard card to collect it.',
    pCollect: 'Collect <b>{c}</b>{extra}: pick 2+ cards to meld with it, from your hand or from the cards above it in the pile{orLay}.',
    pCollectExtra: ' (and the {n} card(s) above it)', pOrLay: ', or tap a meld to lay it off',
    pPlay: '<b>Your turn.</b> Meld or lay off if you can, then discard one card.',
    pPlayNotBorn: '<b>Your turn.</b> Meld if you can (you need a meld before you can lay off), then discard one card.',
    pNotMeld: 'Those cards are not a meld (3–4 of a rank, or 3+ in a row of one suit; A only goes Q-K-A).',
    bDraw: 'Draw', bEnd: 'End round (stock empty)', bCollect: 'Collect', bMeld: 'Meld', bLay: 'Lay off',
    bDiscard: 'Discard', bKnock: 'Knock!', sort: 'Sort', rules: 'Rules', log: 'Log', endGame: 'End game',
    endConfirm: 'End the game and go back to the lobby? Scores will be reset.',
    yourHand: 'Your hand ({n}) · {p} pts at risk', gotIt: 'Got it',
    knockedTitle: '{p} knocked!', roundOverTitle: 'Round over', thPlayer: 'Player', thTable: 'Table', thHand: 'Hand', thBonus: 'Bonus',
    thRound: 'Round', thTotal: 'Total', leftInHand: 'Left in hand: {c}', notBornNote: 'never melded: hand counts double (ลบมืด)',
    multNote: '{k}: round score x{m}', nextRound: 'Next round', waitNext: 'Waiting for the host to start the next round…',
    seeTable: 'See table', showScores: 'Show scores',
    k_dark: 'Dark knock (น็อคมืด)', k_color: 'Colour knock (น็อคสี)',
    // log
    l_roundStart: 'Round {round} started. {p} goes first.', l_drew: '{p} drew from the stock.',
    l_collected: '{p} collected {c}{more} from the discard pile.', l_more: ' (+{n} more)',
    l_melded: '{p} melded {cards}.', l_laidOff: "{p} laid off {c} on {owner}'s meld.", l_discarded: '{p} discarded {c}.',
    l_knocked: '{p} knocked with {c}! (น็อค)', l_stockEmpty: 'The stock is empty: collect from the discard pile or end the round.',
    l_stockOut: 'The stock ran out. Round over.', l_bonus: '{p}: {label} {pts}',
    // bonuses
    b_head: 'Melded the head card (เกิดหัว)', b_knock: 'Knock (น็อค)', b_spetoKnock: 'Knocked with a speto {c}',
    b_feedLayoff: 'Discarded {c} that fit a table meld (ทิ้งมี่)', b_feedHead: 'Fed a card for the head meld (ทิ้งปี้หัว)',
    b_fullDiscard: 'Discarded {c} that made a meld on the pile (ทิ้งเต็ม)',
  },
  th: {
    tagline: 'สร้างห้อง แชร์รหัส แล้วเล่นกับเพื่อนได้เลย ไม่ต้องสมัคร! 🎉',
    yourName: 'ชื่อของคุณ', namePh: 'เช่น พลอย', roomCode: 'รหัสห้อง', join: 'เข้าห้อง ➜',
    orHost: '…หรือสร้างห้องใหม่', playersRange: '{a}–{b} คน', botsAvail: 'มีบอท 🤖',
    soon: 'เกมใหม่เร็ว ๆ นี้', soonSub: 'อยากเล่นเกมอะไร บอกเราได้!',
    typeName: 'ใส่ชื่อก่อนนะ', codeDigits: 'รหัสห้องมี 6 หลัก',
    joining: 'กำลังเข้าห้อง', letsPlay: 'ไปเล่นกัน! ➜', home: '← หน้าแรก',
    connecting: 'กำลังเชื่อมต่อห้อง…', noHost: 'ไม่พบห้องนี้ ตรวจรหัสอีกครั้ง หรือเจ้าของห้องอาจปิดหน้าไปแล้ว',
    disconnected: 'การเชื่อมต่อหลุด กำลังเชื่อมต่อใหม่…', kicked: 'เจ้าของห้องนำคุณออกจากห้องแล้ว', loading: 'กำลังโหลด…',
    copyLink: '📋 คัดลอกลิงก์', share: '📤 แชร์', linkCopied: 'คัดลอกลิงก์แล้ว', copyThis: 'คัดลอกลิงก์นี้',
    game: '🎮 เกม', players: '👥 ผู้เล่น', you: '(คุณ)', bot: 'บอท', playing: 'เล่น', watching: 'ดู', offline: 'ออฟไลน์',
    watch: 'ให้ดู', play: 'ให้เล่น', remove: 'นำออก', addBot: 'เพิ่มบอท:', rename: 'เปลี่ยนชื่อ',
    start: '▶ เริ่ม {g}', needMore: 'ชวนเพื่อนหรือเพิ่มบอทเพื่อเริ่ม (อย่างน้อย {n} คน)',
    keepOpen: 'เปิดหน้านี้ค้างไว้นะ เบราว์เซอร์ของคุณเป็นผู้ดูแลห้อง', waitHost: 'รอเจ้าของห้องเริ่มเกม',
    codeTaken: 'รหัสนี้ถูกใช้แล้ว กำลังสร้างห้องใหม่…', cantOpen: 'เปิดห้องออนไลน์ไม่ได้: {e}', cantOpen2: 'เปิดห้องไม่ได้ ตรวจอินเทอร์เน็ตแล้วโหลดใหม่',
    joinText: 'รหัสห้อง {c}', joinTitle: 'มาเล่นด้วยกัน', music: 'เพลง', sfx: 'เสียงเอฟเฟกต์', language: 'English',
    lvl_easy: 'ง่าย', lvl_medium: 'กลาง', lvl_hard: 'ยาก',
    houseRules: '⚙️ กติกาบ้าน', optOn: 'เปิด', optOff: 'ปิด', standardRules: 'กติกามาตรฐาน (แตะเพื่อดู)',
    dummyDesc: 'ไพ่ดัมมี่ 2–4 คน กติกาแบบดัมมี่ทุย เก็บ ลง ฝาก น็อค',
    onlyHost: 'เฉพาะเจ้าของห้องเท่านั้น', finishFirst: 'จบเกมก่อน', notJoined: 'ยังไม่ได้เข้าห้อง',
    noRenameInGame: 'เปลี่ยนชื่อระหว่างเกมไม่ได้', tooMany: '{g} เล่นได้สูงสุด {n} คน', tooFew: '{g} ต้องมีอย่างน้อย {n} คน',
    noSuchPlayer: 'ไม่พบผู้เล่น', cantRemoveSelf: 'นำตัวเองออกไม่ได้', removeBetween: 'นำผู้เล่นออกได้เฉพาะระหว่างเกม',
    unknownGame: 'ไม่รู้จักเกมนี้', noGame: 'ยังไม่มีเกม', roundNotOver: 'ยังไม่จบตา', addBotsBefore: 'เพิ่มบอทก่อนเริ่มเกม',
    noBots: '{g} ยังไม่มีบอท', notYou: 'ที่นั่งนี้เป็นของคนอื่น โหลดหน้าใหม่เพื่อเข้าห้องในชื่อของคุณ', somethingWrong: 'เกิดข้อผิดพลาด: {e}',
    needPlayers: 'ดัมมี่ต้องมี 2–4 คน', roundOver: 'จบตาแล้ว', notYourTurn: 'ยังไม่ถึงตาคุณ',
    alreadyDrew: 'คุณจั่วไปแล้ว', collectInsteadOfDraw: 'เก็บได้แทนการจั่วเท่านั้น',
    pickDiscard: 'เลือกไพ่จากกองทิ้ง', dontHave: 'คุณไม่มี {c}', noSuchMeld: 'ไม่มีชุดไพ่นี้',
    mustBeBorn: 'ต้องเกิด (ลงไพ่) ก่อนจึงจะฝากได้', doesNotFit: '{c} ฝากชุดนี้ไม่ได้',
    collectNeedsTwo: 'เลือกไพ่ในมืออย่างน้อย 2 ใบเพื่อลงคู่กับใบที่เก็บ', notAMeld: 'ไพ่ชุดนี้ลงไม่ได้',
    keepOne: 'ต้องเหลือไพ่ไว้ทิ้งอย่างน้อย 1 ใบ', drawFirst: 'จั่วหรือเก็บก่อน', pickMeld: 'เลือกชุดไพ่บนโต๊ะ', unknown: 'ไม่รู้จักคำสั่งนี้',
    round: 'ตาที่ {n}', stock: 'กองจั่ว', pts: 'แต้ม', thinking: 'กำลังคิด', left: 'เหลือ {n}', noMelds: 'ยังไม่มีใครลงไพ่',
    emptyPile: 'ยังไม่มีไพ่ทิ้ง', head: 'หัว', onTable: 'บนโต๊ะ {n} แต้ม', notBornYet: 'ยังไม่เกิด',
    layoffs: 'ฝาก', layoffOn: 'ที่ {p}', laidBy: '{p} ฝาก',
    pRoundOver: 'จบตาแล้ว', pWatching: 'คุณกำลังดู ตอนนี้ตาของ {p}', pWaiting: 'รอ {p}…',
    pDraw: '<b>ตาคุณ</b> จั่วจากกอง หรือแตะไพ่ในกองทิ้งเพื่อเก็บ',
    pCollect: 'เก็บ <b>{c}</b>{extra}: เลือกไพ่ 2 ใบขึ้นไปเพื่อลงคู่กัน จากในมือหรือจากไพ่ที่อยู่ด้านบนในกองทิ้ง{orLay}',
    pCollectExtra: ' (พร้อมไพ่ที่อยู่ด้านบนอีก {n} ใบ)', pOrLay: ' หรือแตะชุดบนโต๊ะเพื่อฝาก',
    pPlay: '<b>ตาคุณ</b> ลงหรือฝากไพ่ถ้าทำได้ แล้วทิ้ง 1 ใบ',
    pPlayNotBorn: '<b>ตาคุณ</b> ลงไพ่ถ้าทำได้ (ต้องเกิดก่อนจึงจะฝากได้) แล้วทิ้ง 1 ใบ',
    pNotMeld: 'ไพ่ชุดนี้ลงไม่ได้ (ตอง 3–4 ใบ หรือเรียงดอกเดียวกัน 3 ใบขึ้นไป A ต่อได้แค่ Q-K-A)',
    bDraw: 'จั่ว', bEnd: 'จบตา (กองจั่วหมด)', bCollect: 'เก็บ', bMeld: 'ลง', bLay: 'ฝาก',
    bDiscard: 'ทิ้ง', bKnock: 'น็อค!', sort: 'เรียงไพ่', rules: 'กติกา', log: 'ประวัติ', endGame: 'จบเกม',
    endConfirm: 'จบเกมแล้วกลับไปหน้าห้อง? คะแนนจะถูกรีเซ็ต',
    yourHand: 'ไพ่ในมือ ({n}) · เสี่ยงติดลบ {p} แต้ม', gotIt: 'เข้าใจแล้ว',
    knockedTitle: '{p} น็อค!', roundOverTitle: 'จบตา', thPlayer: 'ผู้เล่น', thTable: 'บนโต๊ะ', thHand: 'ในมือ', thBonus: 'โบนัส',
    thRound: 'ตานี้', thTotal: 'รวม', leftInHand: 'ไพ่ค้างมือ: {c}', notBornNote: 'ยังไม่เกิด: ไพ่ในมือติดลบ 2 เท่า (ลบมืด)',
    multNote: '{k}: คะแนนตานี้ x{m}', nextRound: 'ตาต่อไป', waitNext: 'รอเจ้าของห้องเริ่มตาต่อไป…',
    seeTable: 'ดูโต๊ะ', showScores: 'ดูคะแนน',
    k_dark: 'น็อคมืด', k_color: 'น็อคสี',
    l_roundStart: 'เริ่มตาที่ {round} {p} เล่นก่อน', l_drew: '{p} จั่วไพ่',
    l_collected: '{p} เก็บ {c}{more} จากกองทิ้ง', l_more: ' (+อีก {n} ใบ)',
    l_melded: '{p} ลง {cards}', l_laidOff: '{p} ฝาก {c} ที่ชุดของ {owner}', l_discarded: '{p} ทิ้ง {c}',
    l_knocked: '{p} น็อคด้วย {c}!', l_stockEmpty: 'กองจั่วหมดแล้ว: เก็บจากกองทิ้ง หรือจบตา',
    l_stockOut: 'กองจั่วหมด จบตา', l_bonus: '{p}: {label} {pts}',
    b_head: 'เกิดหัว', b_knock: 'น็อค', b_spetoKnock: 'น็อคด้วยสเปโต {c}',
    b_feedLayoff: 'ทิ้งมี่ ({c} ฝากได้)', b_feedHead: 'ทิ้งปี้หัว', b_fullDiscard: 'ทิ้งเต็ม ({c})',
  },
};

// Games keep their own strings in their folder and register them here.
export function addStrings(dict) {
  for (const l of Object.keys(dict)) Object.assign(D[l] ??= {}, dict[l]);
}

export function t(key, vars = {}) {
  let s = D[lang][key] ?? D.en[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
}

export const RULES = {
  en: `
<h2>How to play Dummy (ดัมมี่ทุย rules)</h2>
<p><b>Goal:</b> score points by putting cards on the table, and get rid of your cards to knock.</p>
<p><b>Deal:</b> 2 players get 11 cards, 3 players 9, 4 players 7. One card starts the discard pile: the <b>head card (หัว)</b>.</p>
<p><b>Melds:</b> a set of 3–4 cards of the same rank (ตอง), or 3+ cards in a row of one suit (เรียง). A is the top card: Q-K-A is fine, A-2-3 and K-A-2 are not.</p>
<p><b>Your turn:</b></p>
<ol>
<li><b>Draw (จั่ว)</b> from the stock, <b>or collect (เก็บ)</b> any card from the discard pile. You take that card and every card above it, and the card you picked must go on the table at once in a meld with 2+ other cards (from your hand or from the cards you picked up with it). Once you have melded, you can also collect a card to lay it off.</li>
<li><b>Meld (ลง)</b> more cards. After your first meld (<b>เกิด</b>) you may also <b>lay off (ฝาก)</b> single cards onto any meld on the table. Laid-off cards score for you.</li>
<li><b>Discard (ทิ้ง)</b> one card. If it's your last card you <b>knock (น็อค)</b>, and the round ends.</li>
</ol>
<p><b>Card points:</b> A = 15, 2–9 = 5, 10/J/Q/K = 10, <b>speto (สเปโต)</b> Q♠ and 2♣ = 50. Cards on the table count plus; cards left in your hand count minus.</p>
<ul>
<li>เกิดหัว (meld the head card): +50</li>
<li>Knock (น็อค): +50. Knock with a speto as the last card: another +50</li>
<li>Dark knock (น็อคมืด, you had not melded before the knocking turn): your round score x2</li>
<li>Colour knock (น็อคสี, all your table cards are one suit): x2. Both together: x4</li>
<li>ทิ้งมี่: you discard a card that fits a meld on the table and someone collects it: −50</li>
<li>ทิ้งปี้หัว: someone melds the head card using a card you discarded: −50</li>
<li>ทิ้งเต็ม: your discard makes a meld with the top two cards of the pile: −50</li>
<li>ลบมืด: if someone knocks before you have melded, your hand counts double minus</li>
</ul>
<p>If the stock runs out, the next player can still collect; otherwise the round ends with no knock.</p>`,
  th: `
<h2>วิธีเล่นดัมมี่ (กติกาแบบดัมมี่ทุย)</h2>
<p><b>เป้าหมาย:</b> ทำแต้มจากไพ่ที่ลงบนโต๊ะ และลงไพ่ให้หมดมือเพื่อน็อค</p>
<p><b>แจกไพ่:</b> 2 คน คนละ 11 ใบ, 3 คน 9 ใบ, 4 คน 7 ใบ ไพ่ใบแรกที่หงายบนกองทิ้งคือ <b>ไพ่หัว</b></p>
<p><b>การลงไพ่:</b> ตอง (ไพ่เลขเดียวกัน 3–4 ใบ) หรือเรียง (ดอกเดียวกันเรียงกัน 3 ใบขึ้นไป) A เป็นไพ่สูงสุด ต่อ Q-K-A ได้ แต่ A-2-3 และ K-A-2 ไม่ได้</p>
<p><b>ในตาของคุณ:</b></p>
<ol>
<li><b>จั่ว</b> 1 ใบจากกอง <b>หรือเก็บ</b> ไพ่ใบไหนก็ได้ในกองทิ้ง โดยต้องเอาไพ่ที่อยู่ด้านบนทั้งหมดมาด้วย และไพ่ที่เก็บต้องลงทันทีคู่กับไพ่อีกอย่างน้อย 2 ใบ (จากในมือหรือจากไพ่ที่เก็บขึ้นมาด้วย) ถ้าเกิดแล้วจะเก็บมาฝากก็ได้</li>
<li><b>ลง</b> ไพ่เพิ่มได้ เมื่อ<b>เกิด</b>แล้ว (ลงไพ่ครั้งแรก) จึงจะ<b>ฝาก</b>ไพ่ทีละใบที่ชุดไหนบนโต๊ะก็ได้ ไพ่ที่ฝากนับแต้มให้คุณ</li>
<li><b>ทิ้ง</b> 1 ใบ ถ้าเป็นใบสุดท้ายคือ <b>น็อค</b> และจบตา</li>
</ol>
<p><b>แต้มไพ่:</b> A = 15, 2–9 = 5, 10/J/Q/K = 10, <b>สเปโต</b> Q♠ และ 2♣ = 50 ไพ่บนโต๊ะเป็นแต้มบวก ไพ่ค้างมือเป็นแต้มลบ</p>
<ul>
<li>เกิดหัว (ลงไพ่หัว): +50</li>
<li>น็อค: +50 น็อคด้วยสเปโต: +50 อีก</li>
<li>น็อคมืด (ยังไม่เคยเกิดก่อนตาที่น็อค): คะแนนตานั้น x2</li>
<li>น็อคสี (ไพ่บนโต๊ะของคุณเป็นดอกเดียวกันทั้งหมด): x2 ถ้าน็อคมืดสี: x4</li>
<li>ทิ้งมี่: ทิ้งไพ่ที่ฝากบนโต๊ะได้ แล้วมีคนเก็บไป: −50</li>
<li>ทิ้งปี้หัว: มีคนเก็บหัวไปลงโดยใช้ไพ่ที่คุณทิ้ง: −50</li>
<li>ทิ้งเต็ม: ไพ่ที่ทิ้งลงเป็นชุดกับไพ่ 2 ใบบนสุดของกองทิ้ง: −50</li>
<li>ลบมืด: ถ้ามีคนน็อคก่อนที่คุณจะเกิด ไพ่ในมือติดลบ 2 เท่า</li>
</ul>
<p>ถ้ากองจั่วหมด คนถัดไปยังเก็บได้ ถ้าเก็บไม่ได้ก็จบตาโดยไม่มีคนน็อค</p>`,
};
export const rules = () => RULES[lang];
