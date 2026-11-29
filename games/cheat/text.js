// Cheat strings (Thai / English), registered into js/i18n.js.
import { addStrings } from '../../js/i18n.js';

// Keys are stored with a 'ch_' prefix (except the lobby ones) so they never clash with other games.
const KEEP = /^(cheatDesc|o_|rounds_|turnTimer_|mode_|callWindow_)/;
const prefix = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [KEEP.test(k) ? k : 'ch_' + k, v]));

const STR = {
  en: {
    cheatDesc: 'Bluffing card game for 3–8 (ไพ่โกหก). Play cards face down, lie when you must, shout "Cheat!" when they do.',
    o_rounds: 'Rounds', rounds_0: 'No limit', o_turnTimer: 'Turn timer', turnTimer_0: 'Off', turnTimer_20: '20 s', turnTimer_30: '30 s', turnTimer_60: '60 s',
    o_chMode: 'Rank to claim', mode_up: 'Goes up: A, 2, 3 … K', mode_updown: 'Up, same or down', mode_same: 'Leader picks, follow or pass',
    o_chCallWindow: 'Time to call "Cheat!"', callWindow_4: '4 s', callWindow_6: '6 s', callWindow_10: '10 s', callWindow_15: '15 s',
    o_chJokers: 'Jokers (wild)', o_chQuads: 'Discard four of a kind',
    r_A: 'Ace', r_J: 'Jack', r_Q: 'Queen', r_K: 'King',
    rp_A: 'Aces', rp_J: 'Jacks', rp_Q: 'Queens', rp_K: 'Kings', rpN: '{r}s',
    // errors
    needPlayers: 'Cheat needs 3–8 players', roundOver: 'The round is over', notPlaying: "You're watching this round",
    noClaim: 'There is nothing to call right now', ownPlay: "You can't call your own play", already: 'You already decided',
    noReveal: 'Nothing to reveal', waitCall: 'Wait: others can still call "Cheat!"', waitReveal: 'Wait for the reveal',
    notYourTurn: "It's not your turn", mustPlay: 'You must play (lie if you have to!)', mustLead: "You're leading: play something",
    pickCards: 'Pick 1–4 cards first', tooMany: 'At most {n} cards at a time', dontHave: "You don't have that card",
    badRank: "You can't claim that rank now", unknown: 'Unknown action',
    // screen
    round: 'Round {n}', roundOf: 'Round {n}/{m}', pts: 'pts', thinking: 'thinking',
    pile: 'Pile', pileN: '{n} card(s) face down', emptyPile: 'Empty pile', aside: '{n} set aside',
    claimSay: '“{n} × {r}”', nextNeed: 'Next: {r}', leadFree: 'Lead: any rank',
    pWatching: "You're watching. It's {p}'s turn.", pWaiting: 'Waiting for {p}…',
    pYour: '<b>Your turn!</b> Pick 1–4 cards and say they are <b>{r}</b>.',
    pYourChoose: '<b>Your turn!</b> Pick 1–4 cards, then choose what to call them.',
    pYourFollow: '<b>Your turn!</b> Play more <b>{r}</b>, or pass.',
    pNoTruth: "You have none. Time to lie with a straight face 😇", pTruthTip: 'Glowing cards are the real thing.',
    pCallYou: '<b>{p}</b> says <b>{n} × {r}</b>. Do you believe it?',
    pCallMine: 'Will anyone call your bluff? 😅', pCallMineTrue: 'All true. Let them call it 😏',
    pCallWait: 'Waiting for {list}…', pLetGo: 'You let it go. Waiting for the others…',
    bPlay: 'Play face down', bPlayLie: 'Play (bluff!) 🤥', bPass: 'Pass', bCheat: 'CHEAT! 🚨', bBelieve: 'Believe 👍',
    rules: 'Rules', log: 'Log', endGame: 'End game', gotIt: 'Got it', timeLeft: '{s}s', yourHand: 'Your hand ({n})',
    claimAs: 'Call them:', endConfirm: 'End the game and go back to the lobby? Scores will be reset.',
    tagCalled: 'CHEAT!', tagBelieve: '👍', tagLast: 'LAST CARD!',
    // reveal
    rvCalls: '{c} calls <b>CHEAT!</b> on {p}', rvClaim: '{p} said {n} × {r}…', rvLiar: 'LIAR!', rvTruth: 'TRUTH!',
    rvPick: '{p} picks up {n} card(s) 📥', rvWins: '{p} told the truth on the last card!',
    // result
    resRound: 'Round {n} results', resFinal: 'Final results', nextRound: 'Next round', waitNext: 'Waiting for the host…',
    playAgain: 'Play again', backLobby: 'Back to lobby', seeTable: 'See table', showScores: 'Show scores',
    winner: '🏆 {p} got rid of every card!', left: '{n} left', ptsGain: '+{n}',
    aw_liar: '🤥 Smoothest liar', aw_detective: '🕵️ Lie detector', aw_caught: '🚨 Caught red-handed', aw_paranoid: '🙈 Trusts nobody',
    aw_pickup: '📥 Biggest pickup', aw_honest: '😇 Most honest', awV: '{v}×', awCards: '{v} cards', awPct: '{v}% true',
    // log
    l_roundStart: 'Round {round} started.', l_leads: '{p} goes first.', l_played: '{p} played {n} × {r}.',
    l_playedLast: '{p} played their LAST {n} × {r}!', l_believed: 'Nobody called {p}.', l_passed: '{p} passed.',
    l_pileAside: 'Everyone passed: {n} card(s) set aside. {p} leads.', l_caughtLie: '{p} caught {by} lying! {loser} picks up {n}.',
    l_wrongCall: '{p} called {by}, but it was true! {p} picks up {n}.', l_quad: '{p} discarded four {r} 🗑️',
    l_roundOver: '{p} wins the round!',
    hintTap: 'Tap cards to pick them. Nobody sees what you play, only how many!',
  },
  th: {
    cheatDesc: 'ไพ่โกหก 3–8 คน คว่ำไพ่ลงแล้วบอกว่าเป็นอะไร โกหกได้ถ้าจำเป็น ถ้าคิดว่าเพื่อนโกหกกด "โกหก!"',
    o_rounds: 'จำนวนรอบ', rounds_0: 'ไม่จำกัด', o_turnTimer: 'เวลาต่อตา', turnTimer_0: 'ปิด', turnTimer_20: '20 วิ', turnTimer_30: '30 วิ', turnTimer_60: '60 วิ',
    o_chMode: 'เลขที่ต้องบอก', mode_up: 'ไล่ขึ้น: A, 2, 3 … K', mode_updown: 'ขึ้น เท่าเดิม หรือลง', mode_same: 'คนเริ่มเลือกเลข ตามหรือผ่าน',
    o_chCallWindow: 'เวลาจับโกหก', callWindow_4: '4 วิ', callWindow_6: '6 วิ', callWindow_10: '10 วิ', callWindow_15: '15 วิ',
    o_chJokers: 'โจ๊กเกอร์ (แทนได้ทุกเลข)', o_chQuads: 'ครบ 4 ใบทิ้งได้',
    r_A: 'A', r_J: 'J', r_Q: 'Q', r_K: 'K',
    rp_A: 'A', rp_J: 'J', rp_Q: 'Q', rp_K: 'K', rpN: '{r}',
    needPlayers: 'ไพ่โกหกต้องมี 3–8 คน', roundOver: 'จบรอบแล้ว', notPlaying: 'รอบนี้คุณเป็นคนดู',
    noClaim: 'ตอนนี้ยังไม่มีอะไรให้จับ', ownPlay: 'จับไพ่ตัวเองไม่ได้', already: 'คุณตัดสินใจไปแล้ว',
    noReveal: 'ไม่มีอะไรให้เปิด', waitCall: 'รอก่อน คนอื่นยังจับโกหกได้', waitReveal: 'รอเปิดไพ่ก่อน',
    notYourTurn: 'ยังไม่ถึงตาคุณ', mustPlay: 'ต้องลงไพ่ (ไม่มีก็โกหกเลย!)', mustLead: 'คุณเป็นคนเริ่ม ต้องลงไพ่',
    pickCards: 'เลือกไพ่ 1–4 ใบก่อน', tooMany: 'ลงได้ไม่เกิน {n} ใบ', dontHave: 'คุณไม่มีไพ่ใบนั้น',
    badRank: 'ตอนนี้บอกเลขนี้ไม่ได้', unknown: 'ไม่รู้จักคำสั่งนี้',
    round: 'รอบที่ {n}', roundOf: 'รอบที่ {n}/{m}', pts: 'แต้ม', thinking: 'กำลังคิด',
    pile: 'กอง', pileN: 'คว่ำอยู่ {n} ใบ', emptyPile: 'กองว่าง', aside: 'ทิ้งไป {n} ใบ',
    claimSay: '“{r} {n} ใบ”', nextNeed: 'ต่อไป: {r}', leadFree: 'เริ่ม: เลขอะไรก็ได้',
    pWatching: 'คุณกำลังดู ตอนนี้ตาของ {p}', pWaiting: 'รอ {p}…',
    pYour: '<b>ตาคุณ!</b> เลือกไพ่ 1–4 ใบ แล้วบอกว่าเป็น <b>{r}</b>',
    pYourChoose: '<b>ตาคุณ!</b> เลือกไพ่ 1–4 ใบ แล้วเลือกว่าจะบอกว่าเป็นเลขอะไร',
    pYourFollow: '<b>ตาคุณ!</b> ลง <b>{r}</b> เพิ่ม หรือผ่าน',
    pNoTruth: 'ไม่มีเลย ได้เวลาโกหกหน้าตาย 😇', pTruthTip: 'ใบที่เรืองแสงคือของจริง',
    pCallYou: '<b>{p}</b> บอกว่า <b>{r} {n} ใบ</b> เชื่อไหม?',
    pCallMine: 'จะมีใครจับได้ไหม? 😅', pCallMineTrue: 'ของจริงทั้งหมด ให้เขาจับเลย 😏',
    pCallWait: 'รอ {list}…', pLetGo: 'คุณปล่อยผ่าน รอคนอื่น…',
    bPlay: 'คว่ำไพ่ลง', bPlayLie: 'ลง (โกหก!) 🤥', bPass: 'ผ่าน', bCheat: 'โกหก! 🚨', bBelieve: 'เชื่อ 👍',
    rules: 'กติกา', log: 'ประวัติ', endGame: 'จบเกม', gotIt: 'เข้าใจแล้ว', timeLeft: '{s} วิ', yourHand: 'ไพ่ในมือ ({n})',
    claimAs: 'บอกว่าเป็น:', endConfirm: 'จบเกมแล้วกลับไปหน้าห้อง? คะแนนจะถูกรีเซ็ต',
    tagCalled: 'โกหก!', tagBelieve: '👍', tagLast: 'ใบสุดท้าย!',
    rvCalls: '{c} จับ <b>โกหก!</b> {p}', rvClaim: '{p} บอกว่า {r} {n} ใบ…', rvLiar: 'โกหก!', rvTruth: 'ของจริง!',
    rvPick: '{p} เก็บไพ่ {n} ใบ 📥', rvWins: '{p} พูดจริงในใบสุดท้าย!',
    resRound: 'ผลรอบที่ {n}', resFinal: 'ผลสุดท้าย', nextRound: 'รอบต่อไป', waitNext: 'รอเจ้าของห้อง…',
    playAgain: 'เล่นอีกครั้ง', backLobby: 'กลับหน้าห้อง', seeTable: 'ดูโต๊ะ', showScores: 'ดูคะแนน',
    winner: '🏆 {p} ลงไพ่หมดมือ!', left: 'เหลือ {n}', ptsGain: '+{n}',
    aw_liar: '🤥 โกหกเนียนที่สุด', aw_detective: '🕵️ เครื่องจับเท็จ', aw_caught: '🚨 โดนจับคาหนังคาเขา', aw_paranoid: '🙈 ไม่เชื่อใครเลย',
    aw_pickup: '📥 เก็บกองใหญ่สุด', aw_honest: '😇 ซื่อสัตย์ที่สุด', awV: '{v} ครั้ง', awCards: '{v} ใบ', awPct: 'จริง {v}%',
    l_roundStart: 'เริ่มรอบที่ {round}', l_leads: '{p} เริ่มก่อน', l_played: '{p} ลง {r} {n} ใบ',
    l_playedLast: '{p} ลงใบสุดท้าย {r} {n} ใบ!', l_believed: 'ไม่มีใครจับ {p}', l_passed: '{p} ผ่าน',
    l_pileAside: 'ทุกคนผ่าน: ทิ้งกอง {n} ใบ {p} เริ่มใหม่', l_caughtLie: '{p} จับ {by} โกหกได้! {loser} เก็บ {n} ใบ',
    l_wrongCall: '{p} จับ {by} แต่เป็นของจริง! {p} เก็บ {n} ใบ', l_quad: '{p} ทิ้ง {r} ครบ 4 ใบ 🗑️',
    l_roundOver: '{p} ชนะรอบนี้!',
    hintTap: 'แตะไพ่เพื่อเลือก ไม่มีใครเห็นว่าคุณลงอะไร เห็นแค่จำนวน!',
  },
};
addStrings({ en: prefix(STR.en), th: prefix(STR.th) });

export const RULES = {
  en: `
<h2>How to play Cheat (ไพ่โกหก)</h2>
<p><b>Goal:</b> be the first to get rid of all your cards.</p>
<ol>
<li>All cards are dealt. On your turn, play <b>1–4 cards face down</b> and say what they are. Everyone sees how many, nobody sees what.</li>
<li>The rank you must claim goes up every turn: <b>A, 2, 3 … 10, J, Q, K</b>, then A again. Don't have any? You still have to play. <b>Lie!</b></li>
<li>After each play everyone else has a few seconds to shout <b>"Cheat!"</b> (or tap Believe).</li>
<li>The cards are turned over. If any card is not what was claimed, the liar picks up the <b>whole pile</b>. If it was all true, the caller picks it up.</li>
<li>Play goes on to the left. When you play your last cards you only win if nobody catches you lying.</li>
</ol>
<p><b>Points:</b> fewest cards left scores most; the winner gets +2 extra.</p>
<p><b>House rules</b> (lobby): "up, same or down" ranks, "leader picks the rank, others follow or pass", jokers as wild cards, discarding four of a kind.</p>
<p><b>Tip:</b> if you hold three Kings and someone claims two Kings… you know what to do.</p>`,
  th: `
<h2>วิธีเล่นไพ่โกหก</h2>
<p><b>เป้าหมาย:</b> ลงไพ่ให้หมดมือก่อนคนอื่น</p>
<ol>
<li>แจกไพ่ทั้งหมด ถึงตาคุณให้ <b>คว่ำไพ่ 1–4 ใบ</b> แล้วบอกว่าเป็นอะไร ทุกคนเห็นแค่จำนวน ไม่เห็นหน้าไพ่</li>
<li>เลขที่ต้องบอกจะไล่ขึ้นทุกตา: <b>A, 2, 3 … 10, J, Q, K</b> แล้ววนกลับไป A ถ้าไม่มีก็ต้องลงอยู่ดี <b>โกหกเลย!</b></li>
<li>หลังลงไพ่ คนอื่นมีเวลาไม่กี่วินาทีกด <b>"โกหก!"</b> (หรือกดเชื่อ)</li>
<li>เปิดไพ่ ถ้ามีใบไหนไม่ตรงที่บอก คนโกหกต้องเก็บ <b>ไพ่ทั้งกอง</b> ถ้าจริงทั้งหมด คนจับเป็นคนเก็บ</li>
<li>เล่นต่อไปทางซ้าย ลงใบสุดท้ายแล้วจะชนะก็ต่อเมื่อไม่โดนจับโกหก</li>
</ol>
<p><b>คะแนน:</b> เหลือไพ่น้อยได้แต้มมาก คนชนะได้ +2 เพิ่ม</p>
<p><b>กติกาบ้าน</b> (หน้าห้อง): บอกเลขขึ้น เท่าเดิม หรือลง, คนเริ่มเลือกเลขแล้วคนอื่นตามหรือผ่าน, โจ๊กเกอร์แทนได้ทุกเลข, ครบ 4 ใบทิ้งได้</p>
<p><b>เคล็ดลับ:</b> ถ้าคุณถือ K สามใบ แล้วมีคนบอกว่าลง K สองใบ… รู้นะว่าต้องทำยังไง</p>`,
};
