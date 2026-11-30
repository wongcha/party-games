// Day & Night strings (Thai / English), registered into js/i18n.js.
import { addStrings } from '../../js/i18n.js';

// Keys are stored with a 'dn_' prefix (except the lobby ones) so they never clash with other games.
const KEEP = /^(daynightDesc|o_|rounds_|turnTimer_|handSize_|drawMode_|stack_|lastStar_|startSide_)/;
const prefix = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [KEEP.test(k) ? k : 'dn_' + k, v]));

const STR = {
  en: {
    daynightDesc: 'Colour-matching card game for 2–10. Every card has two sides: play an Eclipse and the whole table flips to the wild Night side.',
    o_rounds: 'Rounds', rounds_0: 'No limit', o_turnTimer: 'Turn timer', turnTimer_0: 'Off', turnTimer_20: '20 s', turnTimer_30: '30 s', turnTimer_60: '60 s',
    o_dnHand: 'Cards in hand', handSize_5: '5', handSize_7: '7', handSize_10: '10',
    o_dnDraw: 'When you draw', drawMode_one: 'Draw 1, play it if you can', drawMode_until: 'Draw until you can play',
    o_dnStack: 'Stack +cards', o_dnLastStar: '"Last star!" penalty', lastStar_0: 'Off', lastStar_2: 'Draw 2', lastStar_4: 'Draw 4',
    o_dnStart: 'Start on', startSide_day: '☀️ Day side', startSide_night: '🌙 Night side',
    // colours and cards
    c_sun: 'Sun', c_sky: 'Sky', c_leaf: 'Leaf', c_berry: 'Berry', c_moon: 'Moon', c_star: 'Star', c_ember: 'Ember', c_rose: 'Rose',
    v_nap: 'Nap', v_boom: 'Boomerang', v_gift: 'Gift +1', v_eclipse: 'Eclipse', v_rainbow: 'Rainbow', v_rainbow2: 'Rainbow +2',
    v_howl: 'Howl', v_storm: 'Storm +5', v_moonlight: 'Moonlight', v_nova: 'Supernova',
    side_day: 'DAY', side_night: 'NIGHT',
    // errors
    needPlayers: 'Day & Night needs 2–10 players', roundOver: 'The round is over', notPlaying: "You're watching this round",
    notYourTurn: "It's not your turn", dontHave: "You don't have that card", onlyDrawn: 'Play the card you drew, or keep it',
    noMatch: 'That card does not match: same colour, same number or symbol, or a wild', mustStack: 'Answer with a + card, or draw',
    pickColor: 'Pick a colour first', noDrawn: 'Nothing to keep', decideDrawn: 'Play the card you drew, or keep it',
    noShout: 'No need to shout now', noCatch: 'Too late, or nobody to catch', unknown: 'Unknown action',
    // screen
    round: 'Round {n}', roundOf: 'Round {n}/{m}', pts: 'pts', thinking: 'thinking', lowWins: 'lowest wins',
    drawPile: 'Draw ({n})', discard: 'Pile', toMatch: 'Match', anyColor: 'any colour',
    pWatching: "You're watching. It's {p}'s turn.", pWaiting: 'Waiting for {p}…',
    pYour: '<b>Your turn!</b> Match the colour or the symbol, or draw.',
    pYourNone: '<b>Your turn!</b> Nothing fits: draw a card.',
    pStack: '<b>+{n} coming your way!</b> Answer with a + card, or take them.',
    pDrawn: 'You drew a card that fits. Play it or keep it?',
    pColor: 'Pick a colour for your wild:',
    pOneLeft: '<b>One card left!</b> Shout it before someone catches you:',
    pCatch: '<b>{p}</b> has one card and didn’t shout!',
    bDraw: 'Draw', bTake: 'Take +{n}', bKeep: 'Keep it', bPlayIt: 'Play it', bShout: '🌟 Last star!', bCatch: '🚨 Catch {p}!',
    bShoutPre: '🌟 Shout "Last star!" with this card', shoutOn: '🌟 Shouting with your next card',
    rules: 'Rules', log: 'Log', endGame: 'End game', gotIt: 'Got it', timeLeft: '{s}s', yourHand: 'Your hand ({n})',
    endConfirm: 'End the game and go back to the lobby? Scores will be reset.', cancel: 'Cancel',
    backsTip: 'You can see the other side of their cards', theirBack: 'Their other side',
    eclipseTitle: 'ECLIPSE!', toNight: 'Night falls. Everything flips!', toDay: 'The sun is back. Everything flips!',
    tagOne: 'LAST STAR!', tagUnsaid: '1 card 🤫', dirCw: 'clockwise', dirCcw: 'anticlockwise',
    hintTap: 'Glowing cards fit. Tap one to play it.',
    // result
    resRound: 'Round {n} results', resFinal: 'Final results', nextRound: 'Next round', waitNext: 'Waiting for the host…',
    playAgain: 'Play again', backLobby: 'Back to lobby', seeTable: 'See table', showScores: 'Show scores',
    winner: '🏆 {p} played their last card!', left: '{n} left', ptsGain: '+{n}',
    aw_eclipse: '🌗 Eclipse master', aw_storm: '⛈️ Storm bringer', aw_hoard: '🎒 Biggest hand', aw_sharp: '👀 Eagle eye',
    aw_sleepy: '😴 Forgot to shout', aw_wild: '🌈 Wild child', awV: '{v}×', awCards: '{v} cards',
    // log
    l_roundStart: 'Round {round} started.', l_leads: '{p} goes first.', l_played: '{p} played {card}.',
    l_playedWild: '{p} played {card} → {col}.', l_drew: '{p} drew {n}.', l_drewPen: '{p} drew {n} 😵', l_kept: '{p} kept it.',
    l_napped: '{p} is napping 💤', l_reversed: 'Direction reversed ⇄', l_howl: '{p} howls: everyone else skips! 🐺',
    l_nova: 'Supernova! Everyone but {p} draws 2 💥', l_eclipse: '{p} played an ECLIPSE! Now it is {side}.',
    l_shouted: '{p}: “Last star!” 🌟', l_caught: '{p} caught {t} with one card! {t} draws {n} 🚨', l_reshuffle: 'The pile was shuffled into a new draw pile.',
    l_roundOver: '{p} wins the round!',
  },
  th: {
    daynightDesc: 'ไพ่จับคู่สี 2–10 คน ไพ่ทุกใบมีสองด้าน ลงไพ่สุริยุปราคาแล้วทั้งโต๊ะพลิกเป็นด้านกลางคืนที่โหดกว่า',
    o_rounds: 'จำนวนรอบ', rounds_0: 'ไม่จำกัด', o_turnTimer: 'เวลาต่อตา', turnTimer_0: 'ปิด', turnTimer_20: '20 วิ', turnTimer_30: '30 วิ', turnTimer_60: '60 วิ',
    o_dnHand: 'ไพ่ในมือเริ่มต้น', handSize_5: '5', handSize_7: '7', handSize_10: '10',
    o_dnDraw: 'ตอนจั่ว', drawMode_one: 'จั่ว 1 ใบ ลงได้ก็ลงเลย', drawMode_until: 'จั่วจนกว่าจะลงได้',
    o_dnStack: 'ซ้อนไพ่ +', o_dnLastStar: 'ลืมบอก "ดาวดวงสุดท้าย!"', lastStar_0: 'ปิด', lastStar_2: 'จั่ว 2', lastStar_4: 'จั่ว 4',
    o_dnStart: 'เริ่มด้วย', startSide_day: '☀️ ด้านกลางวัน', startSide_night: '🌙 ด้านกลางคืน',
    c_sun: 'ตะวัน', c_sky: 'ฟ้า', c_leaf: 'ใบไม้', c_berry: 'เบอร์รี่', c_moon: 'จันทร์', c_star: 'ดาว', c_ember: 'ถ่านไฟ', c_rose: 'กุหลาบ',
    v_nap: 'งีบ', v_boom: 'บูมเมอแรง', v_gift: 'ของขวัญ +1', v_eclipse: 'สุริยุปราคา', v_rainbow: 'สายรุ้ง', v_rainbow2: 'สายรุ้ง +2',
    v_howl: 'หอน', v_storm: 'พายุ +5', v_moonlight: 'แสงจันทร์', v_nova: 'ซูเปอร์โนวา',
    side_day: 'กลางวัน', side_night: 'กลางคืน',
    needPlayers: 'เกมนี้เล่นได้ 2–10 คน', roundOver: 'จบรอบแล้ว', notPlaying: 'รอบนี้คุณดูอยู่',
    notYourTurn: 'ยังไม่ถึงตาคุณ', dontHave: 'คุณไม่มีไพ่ใบนั้น', onlyDrawn: 'ลงใบที่จั่วมา หรือเก็บไว้',
    noMatch: 'ไพ่ไม่เข้า ต้องสีเดียวกัน เลขหรือสัญลักษณ์เดียวกัน หรือไพ่ไวลด์', mustStack: 'ซ้อนด้วยไพ่ + หรือจั่วรับไป',
    pickColor: 'เลือกสีก่อน', noDrawn: 'ไม่มีใบให้เก็บ', decideDrawn: 'ลงใบที่จั่วมา หรือเก็บไว้',
    noShout: 'ยังไม่ต้องบอกตอนนี้', noCatch: 'ช้าไป หรือไม่มีใครให้จับ', unknown: 'คำสั่งไม่ถูกต้อง',
    round: 'รอบ {n}', roundOf: 'รอบ {n}/{m}', pts: 'แต้ม', thinking: 'กำลังคิด', lowWins: 'แต้มน้อยชนะ',
    drawPile: 'กองจั่ว ({n})', discard: 'กองทิ้ง', toMatch: 'ต้องเข้า', anyColor: 'สีอะไรก็ได้',
    pWatching: 'คุณดูอยู่ ตอนนี้ตาของ {p}', pWaiting: 'รอ {p}…',
    pYour: '<b>ตาคุณ!</b> ลงไพ่สีเดียวกันหรือสัญลักษณ์เดียวกัน หรือจั่ว',
    pYourNone: '<b>ตาคุณ!</b> ไม่มีใบไหนเข้า จั่วเลย',
    pStack: '<b>โดน +{n}!</b> ซ้อนด้วยไพ่ + หรือจั่วรับไป',
    pDrawn: 'จั่วได้ใบที่ลงได้ จะลงเลยหรือเก็บไว้?',
    pColor: 'เลือกสีสำหรับไพ่ไวลด์:',
    pOneLeft: '<b>เหลือใบเดียว!</b> รีบบอกก่อนโดนจับ:',
    pCatch: '<b>{p}</b> เหลือใบเดียวแต่ไม่ได้บอก!',
    bDraw: 'จั่ว', bTake: 'รับ +{n}', bKeep: 'เก็บไว้', bPlayIt: 'ลงเลย', bShout: '🌟 ดาวดวงสุดท้าย!', bCatch: '🚨 จับ {p}!',
    bShoutPre: '🌟 บอก "ดาวดวงสุดท้าย!" ตอนลงใบนี้', shoutOn: '🌟 จะบอกพร้อมใบที่ลง',
    rules: 'กติกา', log: 'บันทึก', endGame: 'จบเกม', gotIt: 'เข้าใจแล้ว', timeLeft: '{s}วิ', yourHand: 'ไพ่ในมือ ({n})',
    endConfirm: 'จบเกมแล้วกลับหน้าห้อง? คะแนนจะถูกรีเซ็ต', cancel: 'ยกเลิก',
    backsTip: 'คุณเห็นอีกด้านของไพ่เพื่อน', theirBack: 'อีกด้านของไพ่เขา',
    eclipseTitle: 'สุริยุปราคา!', toNight: 'ฟ้ามืดแล้ว พลิกไพ่ทั้งโต๊ะ!', toDay: 'ตะวันกลับมาแล้ว พลิกไพ่ทั้งโต๊ะ!',
    tagOne: 'ดาวดวงสุดท้าย!', tagUnsaid: '1 ใบ 🤫', dirCw: 'ตามเข็ม', dirCcw: 'ทวนเข็ม',
    hintTap: 'ไพ่ที่เรืองแสงลงได้ แตะเพื่อลง',
    resRound: 'ผลรอบที่ {n}', resFinal: 'ผลรวมสุดท้าย', nextRound: 'รอบต่อไป', waitNext: 'รอเจ้าของห้อง…',
    playAgain: 'เล่นอีกครั้ง', backLobby: 'กลับหน้าห้อง', seeTable: 'ดูโต๊ะ', showScores: 'ดูคะแนน',
    winner: '🏆 {p} ลงใบสุดท้ายแล้ว!', left: 'เหลือ {n}', ptsGain: '+{n}',
    aw_eclipse: '🌗 เจ้าแห่งสุริยุปราคา', aw_storm: '⛈️ ตัวเรียกพายุ', aw_hoard: '🎒 มือใหญ่ที่สุด', aw_sharp: '👀 ตาไว',
    aw_sleepy: '😴 ลืมบอก', aw_wild: '🌈 สายไวลด์', awV: '{v} ครั้ง', awCards: '{v} ใบ',
    l_roundStart: 'เริ่มรอบที่ {round}', l_leads: '{p} เริ่มก่อน', l_played: '{p} ลง {card}',
    l_playedWild: '{p} ลง {card} → {col}', l_drew: '{p} จั่ว {n}', l_drewPen: '{p} โดนจั่ว {n} 😵', l_kept: '{p} เก็บไว้',
    l_napped: '{p} โดนงีบ ข้ามตา 💤', l_reversed: 'กลับทิศทาง ⇄', l_howl: '{p} หอน! คนอื่นข้ามหมด 🐺',
    l_nova: 'ซูเปอร์โนวา! ทุกคนยกเว้น {p} จั่ว 2 💥', l_eclipse: '{p} ลงสุริยุปราคา! ตอนนี้เป็น{side}',
    l_shouted: '{p}: “ดาวดวงสุดท้าย!” 🌟', l_caught: '{p} จับ {t} ได้! {t} จั่ว {n} 🚨', l_reshuffle: 'สับกองทิ้งเป็นกองจั่วใหม่',
    l_roundOver: '{p} ชนะรอบนี้!',
  },
};
addStrings({ en: prefix(STR.en), th: prefix(STR.th) });

export const RULES = {
  en: `
<h2>How to play Day &amp; Night</h2>
<p><b>Goal:</b> be the first to play all your cards.</p>
<ol>
<li>On your turn, play one card that matches the top card by <b>colour</b> or by <b>number / symbol</b>. Wild cards go on anything and you pick the colour.</li>
<li>Can't (or don't want to)? <b>Draw</b> a card. If it fits you may play it straight away.</li>
<li>Every card has <b>two sides</b>. You only see the side facing you, but you can see the <b>other side</b> of everyone else's cards (and of the draw pile).</li>
<li>Play an <b>🌗 Eclipse</b> and the whole table turns over: every hand, the draw pile and the pile flip to the other side.</li>
<li>Down to one card? Tap <b>🌟 Last star!</b> If you forget, anyone can catch you before the next player moves, and you draw 2.</li>
</ol>
<p><b>☀️ Day side</b> (Sun, Sky, Leaf, Berry): 💤 <b>Nap</b> the next player misses a turn · ⇄ <b>Boomerang</b> reverse · <b>+1 Gift</b> next draws 1 and misses a turn · 🌈 <b>Rainbow</b> wild · 🌈 <b>+2</b> wild, next draws 2 and misses a turn.</p>
<p><b>🌙 Night side</b> (Moon, Star, Ember, Rose): 🐺 <b>Howl</b> everyone else misses a turn, you go again · ⇄ <b>Boomerang</b> · ⛈️ <b>+5 Storm</b> next draws 5 and misses a turn · ✨ <b>Moonlight</b> wild · 💥 <b>Supernova</b> wild, everyone else draws 2.</p>
<p><b>Points:</b> when someone goes out, everyone else scores the cards left in their hand (numbers = face value, action cards 20–30, wilds 40–60). <b>Lowest total wins.</b></p>
<p><b>House rules</b> (lobby): hand size, draw until you can play, stacking + cards, the Last-star penalty, starting on the Night side.</p>`,
  th: `
<h2>วิธีเล่นกลางวัน-กลางคืน</h2>
<p><b>เป้าหมาย:</b> ลงไพ่ให้หมดมือก่อนคนอื่น</p>
<ol>
<li>ถึงตาคุณ ลงไพ่ 1 ใบที่ <b>สีเดียวกัน</b> หรือ <b>เลข/สัญลักษณ์เดียวกัน</b> กับใบบนสุด ไพ่ไวลด์ลงได้ทุกเมื่อแล้วเลือกสีเอง</li>
<li>ลงไม่ได้ (หรือไม่อยากลง)? <b>จั่ว</b> 1 ใบ ถ้าเข้าก็ลงได้เลย</li>
<li>ไพ่ทุกใบมี <b>สองด้าน</b> คุณเห็นแค่ด้านที่หันเข้าหาคุณ แต่เห็น <b>อีกด้าน</b> ของไพ่เพื่อนทุกคน (และหลังกองจั่ว)</li>
<li>ลง <b>🌗 สุริยุปราคา</b> แล้วทั้งโต๊ะพลิก: ไพ่ในมือทุกคน กองจั่ว และกองทิ้ง พลิกไปอีกด้านหมด</li>
<li>เหลือใบเดียว? กด <b>🌟 ดาวดวงสุดท้าย!</b> ถ้าลืม ใครก็จับได้ก่อนคนถัดไปเล่น แล้วคุณต้องจั่ว 2</li>
</ol>
<p><b>☀️ ด้านกลางวัน</b> (ตะวัน ฟ้า ใบไม้ เบอร์รี่): 💤 <b>งีบ</b> คนถัดไปข้ามตา · ⇄ <b>บูมเมอแรง</b> กลับทิศ · <b>+1 ของขวัญ</b> คนถัดไปจั่ว 1 แล้วข้ามตา · 🌈 <b>สายรุ้ง</b> ไวลด์ · 🌈 <b>+2</b> ไวลด์ คนถัดไปจั่ว 2 แล้วข้ามตา</p>
<p><b>🌙 ด้านกลางคืน</b> (จันทร์ ดาว ถ่านไฟ กุหลาบ): 🐺 <b>หอน</b> คนอื่นข้ามหมด คุณเล่นต่อ · ⇄ <b>บูมเมอแรง</b> · ⛈️ <b>+5 พายุ</b> คนถัดไปจั่ว 5 แล้วข้ามตา · ✨ <b>แสงจันทร์</b> ไวลด์ · 💥 <b>ซูเปอร์โนวา</b> ไวลด์ ทุกคนที่เหลือจั่ว 2</p>
<p><b>คะแนน:</b> เมื่อมีคนลงหมด คนอื่นนับแต้มไพ่ที่เหลือในมือ (เลข = ตามเลข ไพ่พิเศษ 20–30 ไวลด์ 40–60) <b>แต้มรวมน้อยที่สุดชนะ</b></p>
<p><b>กติกาบ้าน</b> (หน้าห้อง): จำนวนไพ่เริ่มต้น, จั่วจนกว่าจะลงได้, ซ้อนไพ่ +, บทลงโทษลืมบอก, เริ่มด้วยด้านกลางคืน</p>`,
};
