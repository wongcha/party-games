// Pok Deng strings (Thai / English), registered into js/i18n.js.
import { addStrings } from '../../js/i18n.js';

// Keys are stored with a 'pd_' prefix (except the lobby ones) so they never clash with other games.
const KEEP = /^(pokdengDesc|o_pd|pd[A-Z]\w*_)/;
const prefix = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [KEEP.test(k) ? k : 'pd_' + k, v]));
const STR = {
  en: {
    pokdengDesc: 'Thai two-card game for 2–9 (ป๊อกเด้ง). Beat the dealer: 8 or 9 is Pok, pairs and suits pay double. Chips only.',
    o_pdRounds: 'Rounds', pdRounds_0: 'No limit',
    o_pdDealer: 'Dealer', pdDealer_rotate: 'Changes every round', pdDealer_rotate3: 'Changes every 3 rounds', pdDealer_host: 'Host always deals',
    o_pdChips: 'Starting chips', o_pdBet: 'Bets', pdBet_choose: 'Choose each round', pdBet_10: 'Everyone bets 10', pdBet_50: 'Everyone bets 50',
    o_pdSpecials: 'Tong / straight / three faces', o_pdTimer: 'Timer', pdTimer_0: 'Off', pdTimer_10: '10 s', pdTimer_20: '20 s', pdTimer_30: '30 s',
    // hands
    k_pok9: 'Pok 9', k_pok8: 'Pok 8', k_tong: 'Tong', k_straightFlush: 'Straight flush', k_straight: 'Straight', k_sam: 'Three faces',
    k_points: '{n} pts', k_point1: '1 pt', deng: '×{n}', dealer: 'Dealer', chips: 'chips',
    // errors
    needPlayers: 'Pok Deng needs 2–9 players', roundOver: 'The round is over', notPlaying: "You're watching this round",
    noBetNow: 'Betting is closed', dealerNoBet: "The dealer doesn't bet", alreadyBet: 'You already placed your bet', badBet: 'Pick one of the chip amounts',
    waitBets: 'Wait for everyone to bet', dealerLast: 'The dealer decides after everyone else', alreadyDecided: 'You already decided',
    waitDealer: 'Waiting for the dealer', unknown: 'Unknown action',
    // screen
    round: 'Round {n}', roundOf: 'Round {n}/{m}', dealerIs: '🎩 {p} deals', thinking: 'thinking', you: 'You',
    tBet: 'bet {n}', tDrew: 'drew', tStood: 'stays', tPok: 'POK!', tBetting: 'betting…', tDeciding: 'deciding…',
    pBet: '<b>Place your bet.</b> How many chips against the dealer?', pBetWait: 'Waiting for {list} to bet…',
    pDealerBet: "<b>You're the dealer 🎩</b> Everyone is betting against you…",
    pSqueeze: 'Tap your cards to squeeze them open 👀', pDraw: '<b>Draw a third card or stay?</b>',
    pPok: '<b>POK {n}!</b> You win against the dealer.', pDrawWait: 'Waiting for {list}…', pYouDone: 'Waiting for the dealer to decide…',
    pDealerWait: "Players are deciding. You're last, dealer…", pDealerTurn: '<b>Your call, dealer.</b> Draw or stay, then everyone shows.',
    pDealerThink: '{p} (dealer) is deciding…', pWatching: "You're watching this round.",
    bDraw: 'Draw', bStand: 'Stay', bFlip: 'Flip all', bRules: 'Rules', bLog: 'Log', endGame: 'End game', again: 'Same as last ({n})',
    endConfirm: 'End the game and go back to the lobby? Chips will be reset.',
    yourCards: 'Your cards', gotIt: 'Got it', timeLeft: '{s}s',
    // result
    resRound: 'Round {n}', resFinal: 'Final chips', nextRound: 'Next round', waitNext: 'Waiting for the host…',
    playAgain: 'Play again', backLobby: 'Back to lobby', seeTable: 'See table', showScores: 'Show results',
    vsDealer: 'vs dealer', push: 'push', dealerNet: 'Dealer {n}', nextDealer: 'Next dealer: {p}',
    dealerPok: '🎩 Dealer has {k}! Everyone shows.',
    aw_pok: '🎴 Pok machine', aw_pokDeng: '💥 Pok deng!', aw_bigWin: '💰 Biggest win', aw_dealer: '🎩 Best dealer',
    aw_special: '✨ Special hands', aw_unlucky: '😭 Unluckiest round', awV: '{v}×', awChips: '{v} chips',
    // log
    l_roundStart: 'Round {round}. {p} deals.', l_bet: '{p} bets {n}.', l_dealt: 'Cards dealt.',
    l_pok: '{p} has Pok {pts}{d}! +{won}', l_dealerPok: 'Dealer {p} has Pok {pts}{d}!',
    l_drew: '{p} draws a card.', l_stood: '{p} stays.', l_roundOver: 'Round over. Dealer {p}: {gain}',
  },
  th: {
    pokdengDesc: 'ป๊อกเด้ง 2–9 คน สู้กับเจ้ามือ 8 หรือ 9 คือป๊อก ดอกเดียวกันหรือคู่ได้สองเด้ง เล่นด้วยชิปเท่านั้น',
    o_pdRounds: 'จำนวนรอบ', pdRounds_0: 'ไม่จำกัด',
    o_pdDealer: 'เจ้ามือ', pdDealer_rotate: 'เปลี่ยนทุกรอบ', pdDealer_rotate3: 'เปลี่ยนทุก 3 รอบ', pdDealer_host: 'เจ้าของห้องเป็นเจ้ามือตลอด',
    o_pdChips: 'ชิปเริ่มต้น', o_pdBet: 'การแทง', pdBet_choose: 'เลือกเองทุกรอบ', pdBet_10: 'ทุกคนแทง 10', pdBet_50: 'ทุกคนแทง 50',
    o_pdSpecials: 'ตอง / เรียง / สามเหลือง', o_pdTimer: 'เวลา', pdTimer_0: 'ปิด', pdTimer_10: '10 วิ', pdTimer_20: '20 วิ', pdTimer_30: '30 วิ',
    k_pok9: 'ป๊อก 9', k_pok8: 'ป๊อก 8', k_tong: 'ตอง', k_straightFlush: 'สเตรทฟลัช', k_straight: 'เรียง', k_sam: 'สามเหลือง',
    k_points: '{n} แต้ม', k_point1: '1 แต้ม', deng: '{n} เด้ง', dealer: 'เจ้ามือ', chips: 'ชิป',
    needPlayers: 'ป๊อกเด้งต้องมี 2–9 คน', roundOver: 'จบรอบแล้ว', notPlaying: 'รอบนี้คุณเป็นคนดู',
    noBetNow: 'ปิดรับแทงแล้ว', dealerNoBet: 'เจ้ามือไม่ต้องแทง', alreadyBet: 'คุณแทงไปแล้ว', badBet: 'เลือกจำนวนชิปที่มีให้',
    waitBets: 'รอทุกคนแทงก่อน', dealerLast: 'เจ้ามือตัดสินใจหลังทุกคน', alreadyDecided: 'คุณเลือกไปแล้ว',
    waitDealer: 'รอเจ้ามือ', unknown: 'ไม่รู้จักคำสั่งนี้',
    round: 'รอบที่ {n}', roundOf: 'รอบที่ {n}/{m}', dealerIs: '🎩 {p} เป็นเจ้ามือ', thinking: 'กำลังคิด', you: 'คุณ',
    tBet: 'แทง {n}', tDrew: 'จั่ว', tStood: 'พอ', tPok: 'ป๊อก!', tBetting: 'กำลังแทง…', tDeciding: 'กำลังคิด…',
    pBet: '<b>แทงเลย</b> จะลงกี่ชิปสู้เจ้ามือ?', pBetWait: 'รอ {list} แทง…',
    pDealerBet: '<b>คุณเป็นเจ้ามือ 🎩</b> ทุกคนกำลังแทงสู้คุณ…',
    pSqueeze: 'แตะไพ่เพื่อบีบไพ่ดู 👀', pDraw: '<b>จั่วใบที่สามหรือพอ?</b>',
    pPok: '<b>ป๊อก {n}!</b> คุณชนะเจ้ามือ', pDrawWait: 'รอ {list}…', pYouDone: 'รอเจ้ามือตัดสินใจ…',
    pDealerWait: 'ลูกขากำลังเลือก เจ้ามือเลือกเป็นคนสุดท้าย…', pDealerTurn: '<b>ตาเจ้ามือ</b> จั่วหรือพอ แล้วทุกคนเปิดไพ่',
    pDealerThink: '{p} (เจ้ามือ) กำลังคิด…', pWatching: 'รอบนี้คุณเป็นคนดู',
    bDraw: 'จั่ว', bStand: 'พอ', bFlip: 'เปิดหมด', bRules: 'กติกา', bLog: 'ประวัติ', endGame: 'จบเกม', again: 'เท่าเดิม ({n})',
    endConfirm: 'จบเกมแล้วกลับไปหน้าห้อง? ชิปจะถูกรีเซ็ต',
    yourCards: 'ไพ่ของคุณ', gotIt: 'เข้าใจแล้ว', timeLeft: '{s} วิ',
    resRound: 'รอบที่ {n}', resFinal: 'ชิปสุดท้าย', nextRound: 'รอบต่อไป', waitNext: 'รอเจ้าของห้อง…',
    playAgain: 'เล่นอีกครั้ง', backLobby: 'กลับหน้าห้อง', seeTable: 'ดูโต๊ะ', showScores: 'ดูผล',
    vsDealer: 'กับเจ้ามือ', push: 'เสมอ', dealerNet: 'เจ้ามือ {n}', nextDealer: 'เจ้ามือคนต่อไป: {p}',
    dealerPok: '🎩 เจ้ามือได้{k}! ทุกคนเปิดไพ่',
    aw_pok: '🎴 ป๊อกบ่อยสุด', aw_pokDeng: '💥 ป๊อกเด้ง!', aw_bigWin: '💰 ได้มากสุดในรอบเดียว', aw_dealer: '🎩 เจ้ามือมือทอง',
    aw_special: '✨ ไพ่พิเศษ', aw_unlucky: '😭 รอบที่ซวยที่สุด', awV: '{v} ครั้ง', awChips: '{v} ชิป',
    l_roundStart: 'รอบที่ {round} {p} เป็นเจ้ามือ', l_bet: '{p} แทง {n}', l_dealt: 'แจกไพ่แล้ว',
    l_pok: '{p} ป๊อก {pts}{d}! +{won}', l_dealerPok: 'เจ้ามือ {p} ป๊อก {pts}{d}!',
    l_drew: '{p} จั่วไพ่', l_stood: '{p} พอ', l_roundOver: 'จบรอบ เจ้ามือ {p}: {gain}',
  },
};
addStrings({ en: prefix(STR.en), th: prefix(STR.th) });

export const RULES = {
  en: `
<h2>How to play Pok Deng (ป๊อกเด้ง)</h2>
<p>Everyone plays against the <b>dealer (เจ้ามือ)</b> 🎩. Chips only, just for fun. The dealer seat moves around the table.</p>
<p><b>1. Bet:</b> pick how many chips you put against the dealer.</p>
<p><b>2. Two cards:</b> tap them to squeeze them open. A = 1, 2–9 are face value, 10 J Q K = 0. Only the last digit counts: 7 + 6 = 3.</p>
<p><b>Pok (ป๊อก):</b> 8 or 9 with your first two cards. You show it straight away and win (Pok 9 beats Pok 8). If the dealer has Pok, everyone shows at once.</p>
<p><b>3. Draw or stay:</b> take one more card (จั่ว) or stay (พอ). The dealer decides last, then everyone shows. Higher hand wins; equal is a push.</p>
<p><b>Deng (เด้ง)</b> multiplies what the winner gets:</p>
<ul><li>Two cards of one suit, or a pair: <b>×2</b></li><li>Three cards of one suit: <b>×3</b></li>
<li><b>Tong</b> (ตอง, three of a kind): ×5 · <b>Straight flush</b>: ×5 · <b>Straight</b> (เรียง, e.g. 4-5-6): ×3 · <b>Three faces</b> (สามเหลือง, J/Q/K): ×3</li></ul>
<p><b>Order:</b> Pok 9 &gt; Pok 8 &gt; Tong &gt; Straight flush &gt; Straight &gt; Three faces &gt; 9 points … 0 points.</p>
<p>Most chips after the last round wins. The host can change rounds, dealer rotation, chips, bets and special hands in the lobby.</p>`,
  th: `
<h2>วิธีเล่นป๊อกเด้ง</h2>
<p>ทุกคนเล่นสู้กับ <b>เจ้ามือ</b> 🎩 ใช้ชิปเล่นสนุก ๆ เท่านั้น เจ้ามือเวียนไปรอบโต๊ะ</p>
<p><b>1. แทง:</b> เลือกจำนวนชิปที่จะแทงสู้เจ้ามือ</p>
<p><b>2. ไพ่สองใบ:</b> แตะเพื่อบีบไพ่ดู A = 1, 2–9 ตามหน้าไพ่, 10 J Q K = 0 นับเฉพาะหลักหน่วย เช่น 7 + 6 = 3</p>
<p><b>ป๊อก:</b> ได้ 8 หรือ 9 จากสองใบแรก เปิดทันทีและชนะ (ป๊อก 9 ชนะป๊อก 8) ถ้าเจ้ามือป๊อก ทุกคนเปิดไพ่ทันที</p>
<p><b>3. จั่วหรือพอ:</b> จั่วเพิ่มได้ 1 ใบ หรือพอ เจ้ามือเลือกเป็นคนสุดท้าย แล้วทุกคนเปิดไพ่ แต้มสูงกว่าชนะ เท่ากันเสมอ</p>
<p><b>เด้ง</b> คูณชิปที่ผู้ชนะได้:</p>
<ul><li>สองใบดอกเดียวกัน หรือคู่: <b>2 เด้ง</b></li><li>สามใบดอกเดียวกัน: <b>3 เด้ง</b></li>
<li><b>ตอง</b>: 5 เด้ง · <b>สเตรทฟลัช</b>: 5 เด้ง · <b>เรียง</b> (เช่น 4-5-6): 3 เด้ง · <b>สามเหลือง</b> (J/Q/K): 3 เด้ง</li></ul>
<p><b>ลำดับ:</b> ป๊อก 9 &gt; ป๊อก 8 &gt; ตอง &gt; สเตรทฟลัช &gt; เรียง &gt; สามเหลือง &gt; 9 แต้ม … 0 แต้ม (บอด)</p>
<p>ชิปมากสุดหลังรอบสุดท้ายชนะ เจ้าของห้องเปลี่ยนจำนวนรอบ การเวียนเจ้ามือ ชิป การแทง และไพ่พิเศษได้ในหน้าห้อง</p>`,
};
