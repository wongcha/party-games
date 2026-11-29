// Slave strings (Thai / English), registered into js/i18n.js.
import { addStrings } from '../../js/i18n.js';

// Keys are stored with an 'sl_' prefix (except the lobby ones) so they never clash with other games.
const KEEP = /^(slaveDesc|o_|rounds_|turnTimer_|exchange_)/;
const prefix = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [KEEP.test(k) ? k : 'sl_' + k, v]));
const STR = {
  en: {
    slaveDesc: 'Thai climbing game for 3–8. Beat the cards on the table, go out first to be King, last is the Slave.',
    // options
    o_rounds: 'Rounds', rounds_0: 'No limit', o_turnTimer: 'Turn timer', turnTimer_0: 'Off', turnTimer_20: '20 s', turnTimer_30: '30 s', turnTimer_60: '60 s',
    o_exchange: 'Slave gives King', exchange_0: 'No exchange', exchange_1: '1 card', exchange_2: '2 cards', exchange_3: '3 cards',
    o_suitsMatter: 'Suits break ties (♣<♦<♥<♠)', o_passOut: 'Pass = out of the trick', o_threeClubs: 'First round: 3♣ leads',
    o_straights: 'Runs (เรียง)', o_bombs: 'Triple beats a single, four beats a pair', o_fourCuts2: 'Four beats a 2 (โฟร์ตัด 2)', o_revolution: 'Four flips the ranks (สลับขั้ว)',
    o_noFinishOn2: 'No going out on a 2', o_sameRankSkip: 'Same rank skips next player', o_kingFalls: 'King falls if beaten out (คิงตกชั้น)',
    // titles
    t_king: 'King', t_queen: 'Queen', t_commoner: 'Commoner', t_viceSlave: 'Vice-slave', t_slave: 'Slave',
    // combos
    c_single: 'single', c_pair: 'pair', c_triple: 'triple', c_quad: 'four', c_straight: 'run',
    // errors
    needPlayers: 'Slave needs 3–8 players', roundOver: 'The round is over', notYourTurn: "It's not your turn",
    noExchange: 'There is no card exchange now', notGiving: "You don't give cards back this round", giveN: 'Choose exactly {n} card(s) to give back',
    dontHave: "You don't have {c}", waitExchange: 'Wait for the card exchange to finish', mustLead: "You're leading: play something (you can't pass)",
    pickCards: 'Pick cards to play first', notCombo: 'Play a single, pair, triple or four of one rank',
    notComboRuns: 'Play a single, pair, triple, four, or a run of 3+ (no 2s)', must3C: 'The first play must include 3♣',
    sameCount: 'Play the same kind: a {t} ({n} card(s))', tooLow: 'Not high enough. Play a higher rank, or the same rank with a higher suit',
    tooLowRank: 'Not high enough. Play a higher rank', unknown: 'Unknown action',
    // screen
    round: 'Round {n}', roundOf: 'Round {n}/{m}', revolutionOn: '🔄 Upside down: 3 is high!', pts: 'pts', thinking: 'thinking',
    passedTag: 'pass', outTag: '#{n}', thisTrick: 'This trick', leadAnything: 'Empty table: lead anything',
    playedBy: '{p} · {t}', pWatching: "You're watching. It's {p}'s turn.", pWaiting: 'Waiting for {p}…',
    pLead: '<b>Your lead!</b> Play any single, pair, triple or four.', pLeadRuns: '<b>Your lead!</b> Play any single, pair, triple, four or run.',
    pLead3C: '<b>You have 3♣, you start!</b> Your first play must include it.',
    pFollow: '<b>Your turn.</b> Beat the {t} with a higher {t}, or pass.', cutSingle: ' (A triple also beats any single.)', cutPair: ' (A four also beats any pair.)', pCantBeat: '<b>Your turn.</b> Nothing beats it. Pass.',
    pOut: "You're out in place #{n} {e}. Watch the others fight it out!", pFouled: 'You went out on a 2: you are the Slave this round 😭',
    pKingFell: 'Someone went out before you: the King falls 😱',
    bPlay: 'Play', bPass: 'Pass', bHint: '💡 Hint', bGive: 'Give back', rules: 'Rules', log: 'Log', endGame: 'End game', sort: 'Sort',
    endConfirm: 'End the game and go back to the lobby? Scores will be reset.',
    yourHand: 'Your hand ({n})', gotIt: 'Got it', timeLeft: '{s}s',
    // exchange
    exTitle: 'Card exchange', exGot: 'You got these from {p} ({t}):', exGive: 'Now pick {n} card(s) to give back to {p}.',
    exGave: 'You had to give your best card(s) to {p} ({t}):', exGotBack: '{p} gave you back:', exWaiting: 'Waiting for {list} to give cards back…',
    exWatch: '{list} choosing cards to give back…', exNone: 'No exchange for you this round.',
    // result
    resRound: 'Round {n} results', resFinal: 'Final results', nextRound: 'Next round', waitNext: 'Waiting for the host…',
    playAgain: 'Play again', backLobby: 'Back to lobby', seeTable: 'See table', showScores: 'Show scores',
    ptsGain: '+{n}', nextEx: 'Next round the Slave gives the King their best cards.', leftWith: 'still holding {n}',
    newKing: '👑 {p} is the King!', newSlave: '⛓️ {p} is the Slave…',
    aw_king: '👑 Most times King', aw_slave: '⛓️ Professional Slave', aw_climb: '🚀 Biggest climb', aw_twos: '💥 Played the most 2s',
    aw_passes: '🙈 Pass master', aw_quads: '💣 Four of a kind', awV: '{v}×', awClimb: '+{v} places',
    // log
    l_roundStart: 'Round {round} started.', l_leads: '{p} leads.', l_tribute: '{p} gave {to} their best {n} card(s).',
    l_gaveBack: '{p} gave {to} {n} card(s) back.', l_passed: '{p} passed.', l_played: '{p} played {cards}.',
    l_trickWon: '{p} won the trick. {lead} leads.', l_cut: '{p} cut it with a {t}! 💥', l_skipped: '{p} was skipped (same rank)!', l_revolution: '{p} played a four: REVOLUTION! 3 is now high 🔄',
    l_revolutionBack: '{p} flipped it back: 2 is high again 🔄', l_foul2: '{p} went out on a 2: straight to Slave! 😭',
    l_out: '{p} is out! Place #{place}', l_kingFell: '{p}, the King, falls to Slave! 😱', l_roundOver: 'Round over. {p} is the new King!',
    // hints
    hintTap: 'Tap cards to select them, then Play. Tap a card of the same rank to make a pair.',
  },
  th: {
    slaveDesc: 'ไพ่สลาฟ 3–8 คน ลงไพ่ให้ใหญ่กว่าบนโต๊ะ ออกก่อนเป็นคิง ออกท้ายสุดเป็นสลาฟ',
    o_rounds: 'จำนวนรอบ', rounds_0: 'ไม่จำกัด', o_turnTimer: 'เวลาต่อตา', turnTimer_0: 'ปิด', turnTimer_20: '20 วิ', turnTimer_30: '30 วิ', turnTimer_60: '60 วิ',
    o_exchange: 'สลาฟให้คิง', exchange_0: 'ไม่แลกไพ่', exchange_1: '1 ใบ', exchange_2: '2 ใบ', exchange_3: '3 ใบ',
    o_suitsMatter: 'นับดอก (จิก<ข้าวหลามตัด<โพแดง<โพดำ)', o_passOut: 'ผ่านแล้วผ่านเลย', o_threeClubs: 'รอบแรก 3 ดอกจิกเริ่ม',
    o_straights: 'ลงเรียงได้', o_bombs: 'ตองตัดเดี่ยว โฟร์ตัดคู่', o_fourCuts2: 'โฟร์ตัด 2', o_revolution: 'สลับขั้ว (ลงโฟร์แล้วกลับลำดับ)',
    o_noFinishOn2: 'ห้ามจบด้วย 2', o_sameRankSkip: 'เลขซ้ำข้ามคน', o_kingFalls: 'คิงตกชั้น',
    t_king: 'คิง', t_queen: 'ควีน', t_commoner: 'ประชาชน', t_viceSlave: 'รองสลาฟ', t_slave: 'สลาฟ',
    c_single: 'เดี่ยว', c_pair: 'คู่', c_triple: 'ตอง', c_quad: 'โฟร์', c_straight: 'เรียง',
    needPlayers: 'สลาฟต้องมี 3–8 คน', roundOver: 'จบรอบแล้ว', notYourTurn: 'ยังไม่ถึงตาคุณ',
    noExchange: 'ตอนนี้ไม่มีการแลกไพ่', notGiving: 'รอบนี้คุณไม่ต้องคืนไพ่', giveN: 'เลือกไพ่ {n} ใบเพื่อคืน',
    dontHave: 'คุณไม่มี {c}', waitExchange: 'รอแลกไพ่ให้เสร็จก่อน', mustLead: 'คุณเป็นคนเริ่ม ต้องลงไพ่ (ผ่านไม่ได้)',
    pickCards: 'เลือกไพ่ก่อน', notCombo: 'ลงเดี่ยว คู่ ตอง หรือโฟร์ที่เป็นเลขเดียวกัน',
    notComboRuns: 'ลงเดี่ยว คู่ ตอง โฟร์ หรือเรียง 3 ใบขึ้นไป (ไม่มี 2)', must3C: 'ไพ่ชุดแรกต้องมี 3 ดอกจิก',
    sameCount: 'ต้องลงแบบเดียวกัน: {t} ({n} ใบ)', tooLow: 'ยังไม่ใหญ่พอ ลงเลขที่สูงกว่า หรือเลขเดียวกันแต่ดอกใหญ่กว่า',
    tooLowRank: 'ยังไม่ใหญ่พอ ลงเลขที่สูงกว่า', unknown: 'ไม่รู้จักคำสั่งนี้',
    round: 'รอบที่ {n}', roundOf: 'รอบที่ {n}/{m}', revolutionOn: '🔄 สลับขั้ว: 3 ใหญ่สุด!', pts: 'แต้ม', thinking: 'กำลังคิด',
    passedTag: 'ผ่าน', outTag: 'ที่ {n}', thisTrick: 'กองนี้', leadAnything: 'โต๊ะว่าง ลงอะไรก็ได้',
    playedBy: '{p} · {t}', pWatching: 'คุณกำลังดู ตอนนี้ตาของ {p}', pWaiting: 'รอ {p}…',
    pLead: '<b>ตาคุณเริ่ม!</b> ลงเดี่ยว คู่ ตอง หรือโฟร์ก็ได้', pLeadRuns: '<b>ตาคุณเริ่ม!</b> ลงเดี่ยว คู่ ตอง โฟร์ หรือเรียงก็ได้',
    pLead3C: '<b>คุณมี 3 ดอกจิก เริ่มก่อน!</b> ชุดแรกต้องมีใบนี้',
    pFollow: '<b>ตาคุณ</b> ลง{t}ที่ใหญ่กว่า หรือผ่าน', cutSingle: ' (ลงตองตัดเดี่ยวได้)', cutPair: ' (ลงโฟร์ตัดคู่ได้)', pCantBeat: '<b>ตาคุณ</b> ไม่มีไพ่ที่ใหญ่กว่า ผ่านเลย',
    pOut: 'คุณออกเป็นที่ {n} {e} ดูคนอื่นสู้กันต่อ!', pFouled: 'คุณจบด้วย 2: รอบนี้เป็นสลาฟ 😭',
    pKingFell: 'มีคนออกก่อนคุณ: คิงตกชั้น 😱',
    bPlay: 'ลง', bPass: 'ผ่าน', bHint: '💡 ช่วยเลือก', bGive: 'คืนไพ่', rules: 'กติกา', log: 'ประวัติ', endGame: 'จบเกม', sort: 'เรียงไพ่',
    endConfirm: 'จบเกมแล้วกลับไปหน้าห้อง? คะแนนจะถูกรีเซ็ต',
    yourHand: 'ไพ่ในมือ ({n})', gotIt: 'เข้าใจแล้ว', timeLeft: '{s} วิ',
    exTitle: 'แลกไพ่', exGot: 'คุณได้ไพ่เหล่านี้จาก {p} ({t}):', exGive: 'เลือกไพ่ {n} ใบเพื่อคืนให้ {p}',
    exGave: 'คุณต้องให้ไพ่ที่ดีที่สุดแก่ {p} ({t}):', exGotBack: '{p} คืนไพ่ให้คุณ:', exWaiting: 'รอ {list} คืนไพ่…',
    exWatch: '{list} กำลังเลือกไพ่คืน…', exNone: 'รอบนี้คุณไม่ต้องแลกไพ่',
    resRound: 'ผลรอบที่ {n}', resFinal: 'ผลสุดท้าย', nextRound: 'รอบต่อไป', waitNext: 'รอเจ้าของห้อง…',
    playAgain: 'เล่นอีกครั้ง', backLobby: 'กลับหน้าห้อง', seeTable: 'ดูโต๊ะ', showScores: 'ดูคะแนน',
    ptsGain: '+{n}', nextEx: 'รอบหน้าสลาฟต้องให้ไพ่ดีที่สุดแก่คิง', leftWith: 'ค้างมือ {n} ใบ',
    newKing: '👑 {p} เป็นคิง!', newSlave: '⛓️ {p} เป็นสลาฟ…',
    aw_king: '👑 เป็นคิงบ่อยสุด', aw_slave: '⛓️ สลาฟมืออาชีพ', aw_climb: '🚀 ไต่อันดับสูงสุด', aw_twos: '💥 ลง 2 เยอะสุด',
    aw_passes: '🙈 เจ้าแห่งการผ่าน', aw_quads: '💣 ลงโฟร์', awV: '{v} ครั้ง', awClimb: '+{v} อันดับ',
    l_roundStart: 'เริ่มรอบที่ {round}', l_leads: '{p} เริ่มก่อน', l_tribute: '{p} ให้ไพ่ดีที่สุด {n} ใบแก่ {to}',
    l_gaveBack: '{p} คืนไพ่ {n} ใบให้ {to}', l_passed: '{p} ผ่าน', l_played: '{p} ลง {cards}',
    l_trickWon: '{p} ชนะกองนี้ {lead} เริ่มใหม่', l_cut: '{p} ตัดด้วย{t}! 💥', l_skipped: '{p} ถูกข้าม (เลขซ้ำ)!', l_revolution: '{p} ลงโฟร์: สลับขั้ว! ตอนนี้ 3 ใหญ่สุด 🔄',
    l_revolutionBack: '{p} สลับกลับ: 2 ใหญ่สุดอีกครั้ง 🔄', l_foul2: '{p} จบด้วย 2: เป็นสลาฟทันที! 😭',
    l_out: '{p} ออกแล้ว! ที่ {place}', l_kingFell: '{p} คิงตกชั้นเป็นสลาฟ! 😱', l_roundOver: 'จบรอบ {p} เป็นคิงคนใหม่!',
    hintTap: 'แตะไพ่เพื่อเลือก แล้วกดลง แตะไพ่เลขเดียวกันเพิ่มเพื่อลงคู่',
  },
};
addStrings({ en: prefix(STR.en), th: prefix(STR.th) });

export const RULES = {
  en: `
<h2>How to play Slave (ไพ่สลาฟ)</h2>
<p><b>Goal:</b> get rid of all your cards first. First out is the <b>King (คิง)</b>, then the <b>Queen (ควีน)</b> … second-last is the <b>Vice-slave (รองสลาฟ)</b> and last is the <b>Slave (สลาฟ)</b>.</p>
<p><b>Card order:</b> 3 is lowest and <b>2 is highest</b>: 3 4 5 6 7 8 9 10 J Q K A 2. On the same rank the suit decides: ♣ &lt; ♦ &lt; ♥ &lt; ♠.</p>
<p><b>Play:</b> the leader plays a single, a pair (คู่), a triple (ตอง) or a four (โฟร์). Going round, each player must play the <b>same number of cards</b> and higher, or <b>pass (ผ่าน)</b>. A <b>triple beats any single</b> and a <b>four beats any pair</b> (ตองตัดเดี่ยว, โฟร์ตัดคู่); after that, only a higher triple or four can follow. Once you pass you sit out until the trick is won. When everyone else has passed, the last player to play wins the trick and leads anything.</p>
<p><b>First round:</b> whoever has 3♣ starts, and the first play must include it.</p>
<p><b>Card exchange:</b> from round 2 the Slave gives their 2 best cards to the King, and the King gives back any 2 cards. The Vice-slave gives their best card to the Queen, who gives back any 1. Then the Slave leads.</p>
<p><b>Points:</b> King gets the most points each round, Slave gets 0. Most points after the last round wins.</p>
<p><b>House rules</b> (the host picks them in the lobby): runs (เรียง), four beats a 2 (โฟร์ตัด 2), revolution (สลับขั้ว: a four turns the order upside down), no going out on a 2 (ห้ามจบด้วย 2), same rank skips the next player (เลขซ้ำข้ามคน), King falls (คิงตกชั้น: if someone goes out before the King, the King becomes Slave).</p>`,
  th: `
<h2>วิธีเล่นไพ่สลาฟ</h2>
<p><b>เป้าหมาย:</b> ลงไพ่ให้หมดมือก่อนคนอื่น คนแรกที่หมดเป็น <b>คิง</b> ต่อด้วย <b>ควีน</b> … รองสุดท้ายเป็น <b>รองสลาฟ</b> และคนสุดท้ายเป็น <b>สลาฟ</b></p>
<p><b>ลำดับไพ่:</b> 3 เล็กสุด <b>2 ใหญ่สุด</b>: 3 4 5 6 7 8 9 10 J Q K A 2 ถ้าเลขเท่ากันดูดอก: ดอกจิก &lt; ข้าวหลามตัด &lt; โพแดง &lt; โพดำ</p>
<p><b>การเล่น:</b> คนเริ่มลงเดี่ยว คู่ ตอง หรือโฟร์ คนถัดไปต้องลง<b>จำนวนเท่ากัน</b>และใหญ่กว่า หรือ<b>ผ่าน</b> <b>ตองตัดเดี่ยวได้ และโฟร์ตัดคู่ได้</b> หลังจากนั้นต้องลงตองหรือโฟร์ที่ใหญ่กว่า ผ่านแล้วผ่านเลยจนกว่าจะจบกอง เมื่อทุกคนผ่าน คนที่ลงล่าสุดชนะกองและเริ่มใหม่ลงอะไรก็ได้</p>
<p><b>รอบแรก:</b> คนที่มี 3 ดอกจิกเริ่มก่อน และชุดแรกต้องมีใบนี้</p>
<p><b>แลกไพ่:</b> ตั้งแต่รอบที่ 2 สลาฟให้ไพ่ที่ดีที่สุด 2 ใบแก่คิง และคิงคืนไพ่ใบไหนก็ได้ 2 ใบ รองสลาฟให้ไพ่ที่ดีที่สุด 1 ใบแก่ควีน และควีนคืน 1 ใบ จากนั้นสลาฟเริ่มก่อน</p>
<p><b>คะแนน:</b> คิงได้แต้มมากสุดในแต่ละรอบ สลาฟได้ 0 รวมแต้มมากสุดหลังรอบสุดท้ายชนะ</p>
<p><b>กติกาบ้าน</b> (เจ้าของห้องเลือกได้ในหน้าห้อง): ลงเรียง, โฟร์ตัด 2, สลับขั้ว (ลงโฟร์แล้วลำดับกลับหัว), ห้ามจบด้วย 2, เลขซ้ำข้ามคน, คิงตกชั้น (ถ้ามีคนออกก่อนคิง คิงกลายเป็นสลาฟ)</p>`,
};
