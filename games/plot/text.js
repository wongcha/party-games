// Palace Plot strings (Thai / English), registered into js/i18n.js.
import { addStrings } from '../../js/i18n.js';

// Keys are stored with a 'pp_' prefix (except the lobby ones) so they never clash with other games.
const KEEP = /^(plotDesc|o_|rounds_|turnTimer_|ppRespond_|ppShells_|ppBets_)/;
const prefix = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [KEEP.test(k) ? k : 'pp_' + k, v]));

const STR = {
  en: {
    plotDesc: 'Hidden-role bluffing for 3–8 (ชิงบัลลังก์). Claim any ally at the old Siamese court, rob, curse and revolt. Call out the liars.',
    o_rounds: 'Rounds', rounds_0: 'No limit', o_turnTimer: 'Turn timer', turnTimer_0: 'Off', turnTimer_20: '20 s', turnTimer_30: '30 s', turnTimer_60: '60 s',
    o_ppRespond: 'Time to challenge / block', ppRespond_5: '5 s', ppRespond_8: '8 s', ppRespond_12: '12 s', ppRespond_20: '20 s',
    o_ppShells: 'Starting shells', ppShells_1: '1 🐚', ppShells_2: '2 🐚', ppShells_3: '3 🐚', ppShells_5: '5 🐚',
    o_ppBets: 'Exiled players bet on the winner',
    // roles
    r_merchant: 'Merchant', r_guard: 'Guard', r_bandit: 'Bandit', r_shaman: 'Shaman', r_monk: 'Monk',
    // actions
    a_farm: 'Farm', a_trade: 'Trade', a_alms: 'Alms', a_patrol: 'Patrol', a_rob: 'Rob', a_curse: 'Curse', a_pray: 'Pray', a_revolt: 'Revolt',
    e_farm: '+1 🐚', e_trade: '+3 🐚', e_alms: '+1 🐚, +1 per richer player', e_patrol: '+1 🐚 and peek at one ally',
    e_rob: 'Take 2 🐚 from a player', e_curse: 'Pay 3: a player loses an ally', e_pray: 'Pay 1: swap one of your allies',
    e_revolt: 'Pay 7: a player loses an ally. Unstoppable',
    blk_rob: 'Guard blocks', blk_curse: 'Monk blocks',
    ab_merchant: 'Trade: +3 🐚', ab_guard: 'Patrol: +1 🐚, peek. Blocks Rob', ab_bandit: 'Rob: take 2 🐚',
    ab_shaman: 'Curse: pay 3, kill an ally', ab_monk: 'Alms: +1, +1 per richer player. Blocks Curse',
    // errors
    needPlayers: 'Palace Plot needs 3–8 players', roundOver: 'The round is over', notPlaying: "You're watching this round",
    notGhost: 'Only exiled players can bet', already: 'You already decided', badTarget: 'Pick another player still at court',
    exiledYou: "You've been exiled: you can only watch (and bet)", noReveal: 'Nothing to reveal', waitReveal: 'Wait for the reveal',
    notLosing: "It isn't you who loses an ally", badCard: 'Pick one of your face-down allies', nothingToAnswer: 'Nothing to answer right now',
    notYours: "It's not for you to answer", cantChallenge: "You can't challenge this", cantBlock: "You can't block this",
    waitAnswer: 'Wait: the others are still answering', notYourTurn: "It's not your turn",
    mustRevolt: 'With {n}+ shells you must Revolt', noShells: 'You need {n} 🐚', unknown: 'Unknown action',
    // screen
    round: 'Round {n}', roundOf: 'Round {n}/{m}', pts: 'pts', thinking: 'thinking', deck: 'Court deck: {n}',
    yourAllies: 'Your allies', exiled: 'Exiled', ghost: '👻 Exiled',
    pWatching: "You're watching. It's {p}'s turn.", pWaiting: 'Waiting for {p}…',
    pYour: '<b>Your turn!</b> Pick an action. Any role is yours to claim… if nobody calls your bluff.',
    pMustRevolt: '<b>Your turn!</b> You have 10+ 🐚: you must <b>Revolt</b>.',
    pTarget: 'Who? Tap a player.', pPray: 'Which ally goes back to the deck? Tap your card.',
    tagHave: '✓ you have it', tagBluff: '🤥 bluff',
    bChallenge: 'Challenge! 🚨', bBlock: 'Block as {r}', bAllow: 'Let it go 👍', bCancel: 'Back', bLose: 'Lose this ally',
    pClaim: '<b>{p}</b> claims <b>{r}</b> to <b>{a}</b>{t}.', pClaimT: ' on <b>{t}</b>', pClaimYou: ' on <b>you</b>',
    pBlockAsk: 'Do you believe it?', pBlockMe: 'Block it? (You may have to bluff.)', pAfterTrue: '{p} really had it. Block?',
    pMineWait: 'Will anyone challenge you? 😅', pLetGo: 'You let it go. Waiting for the others…',
    pBlocked: '<b>{p}</b> claims <b>{r}</b> to block it!', pBlockMine: 'You blocked. Will anyone challenge? 😬',
    pLoseMe: '<b>You lose an ally.</b> Tap the one to turn face up.', pLoseWait: '{p} is choosing an ally to lose…',
    pGhost: "You've been exiled 👻 Bet on who wins the round for +1 point:", pBetDone: 'Your bet: {p} 🤞',
    peekSaw: '🛡️ You peeked: {p} has a <b>{r}</b>', peekTitle: 'What your Guard saw',
    rules: 'Rules', log: 'Log', endGame: 'End game', gotIt: 'Got it', timeLeft: '{s}s',
    endConfirm: 'End the game and go back to the lobby? Scores will be reset.',
    tagThink: '🤔', tagOk: '👍', claimed: 'Claimed:',
    // reveal
    rvHead: '<b>{c}</b> challenges <b>{p}</b>', rvClaim: '“I am the {r}”', rvTrue: 'TRUE', rvLie: 'LIAR',
    rvShows: '{p} shows the {r} and draws a new ally.', rvNo: '{p} had no {r}!', rvLoses: '{p} loses an ally.',
    // log
    l_roundStart: '— Round {round} —', l_first: '{p} goes first.',
    l_act: '{p}: {a}{t}', l_actT: ' → {t}',
    l_almsGot: '{p} collects {n} 🐚 in alms.', l_robbed: '{p} robs {n} 🐚 from {t}.', l_hit: '{p} uses {a} on {t}.',
    l_chWin: '{p} challenged {c}: no {r}! Caught.', l_chFail: '{p} challenged {c}, who had the {r}.',
    l_block: '{p} blocks as {r}.', l_blocked: '{p} blocked it.', l_lost: '{p} lost the {r}.', l_exiled: '👻 {p} is exiled!',
    l_bet: '👻 {p} placed a bet.', l_roundOver: '👑 {p} rules the palace!',
    // results
    resRound: 'Round {n} over', resFinal: 'Final results', winner: '👑 {p} takes the throne!', nextRound: 'Next round',
    playAgain: 'Play again', backLobby: 'Lobby', waitNext: 'Waiting for the host…', seeTable: 'See table', showScores: 'Show scores',
    ptsGain: '+{n}', betWon: '🔮 +1 bet',
    aw_liar: '🤥 Smooth talker', aw_detective: '🔍 Sharp eye', aw_paranoid: '😰 Trusts nobody', aw_bandit: '🗡️ Bandit king',
    aw_feared: '💀 Most feared', aw_wall: '🛡️ Brick wall', aw_oracle: '🔮 Ghost oracle', aw_honest: '😇 Honest courtier',
    awV: '×{v}', awPct: '{v}% true', awShells: '{v} 🐚',
    hintAct: 'Tip: you can claim any role. Green = you really have it.',
  },
  th: {
    plotDesc: 'เกมหลอกบทบาทลับ 3–8 คน (ชิงบัลลังก์) อ้างเป็นใครในวังก็ได้ ปล้น สาป ก่อกบฏ แล้วจับโกหกกัน',
    o_rounds: 'จำนวนรอบ', rounds_0: 'ไม่จำกัด', o_turnTimer: 'เวลาต่อตา', turnTimer_0: 'ปิด', turnTimer_20: '20 วิ', turnTimer_30: '30 วิ', turnTimer_60: '60 วิ',
    o_ppRespond: 'เวลาจับโกหก / กัน', ppRespond_5: '5 วิ', ppRespond_8: '8 วิ', ppRespond_12: '12 วิ', ppRespond_20: '20 วิ',
    o_ppShells: 'เบี้ยเริ่มต้น', ppShells_1: '1 🐚', ppShells_2: '2 🐚', ppShells_3: '3 🐚', ppShells_5: '5 🐚',
    o_ppBets: 'คนถูกเนรเทศทายผู้ชนะ',
    r_merchant: 'พ่อค้า', r_guard: 'ทหาร', r_bandit: 'โจร', r_shaman: 'หมอผี', r_monk: 'หลวงพี่',
    a_farm: 'ทำนา', a_trade: 'ค้าขาย', a_alms: 'บิณฑบาต', a_patrol: 'ลาดตระเวน', a_rob: 'ปล้น', a_curse: 'สาป', a_pray: 'ไหว้พระ', a_revolt: 'ก่อกบฏ',
    e_farm: '+1 🐚', e_trade: '+3 🐚', e_alms: '+1 🐚 คนรวยกว่าให้คนละ 1', e_patrol: '+1 🐚 และแอบดูไพ่ 1 ใบ',
    e_rob: 'ปล้น 2 🐚 จากคนหนึ่ง', e_curse: 'จ่าย 3: เป้าหมายเสียพวก 1', e_pray: 'จ่าย 1: เปลี่ยนพวกของคุณ 1 ใบ',
    e_revolt: 'จ่าย 7: เป้าหมายเสียพวก 1 กันไม่ได้',
    blk_rob: 'ทหารกันได้', blk_curse: 'หลวงพี่กันได้',
    ab_merchant: 'ค้าขาย: +3 🐚', ab_guard: 'ลาดตระเวน: +1 🐚 แอบดู · กันปล้น', ab_bandit: 'ปล้น: เอา 2 🐚',
    ab_shaman: 'สาป: จ่าย 3 ฆ่าพวก 1', ab_monk: 'บิณฑบาต: +1 และคนรวยกว่าให้คนละ 1 · กันสาป',
    needPlayers: 'ชิงบัลลังก์ต้องมี 3–8 คน', roundOver: 'รอบนี้จบแล้ว', notPlaying: 'คุณดูอยู่รอบนี้',
    notGhost: 'เฉพาะคนถูกเนรเทศที่ทายได้', already: 'คุณเลือกไปแล้ว', badTarget: 'เลือกคนอื่นที่ยังอยู่ในวัง',
    exiledYou: 'คุณถูกเนรเทศแล้ว ดูได้อย่างเดียว (และทายผล)', noReveal: 'ไม่มีอะไรให้เปิด', waitReveal: 'รอเปิดไพ่ก่อน',
    notLosing: 'ไม่ใช่ตาคุณเสียพวก', badCard: 'เลือกพวกที่ยังคว่ำอยู่', nothingToAnswer: 'ตอนนี้ไม่มีอะไรให้ตอบ',
    notYours: 'ไม่ใช่ตาคุณตอบ', cantChallenge: 'จับโกหกอันนี้ไม่ได้', cantBlock: 'กันอันนี้ไม่ได้',
    waitAnswer: 'รอคนอื่นตอบก่อน', notYourTurn: 'ยังไม่ถึงตาคุณ',
    mustRevolt: 'มี {n} 🐚 ขึ้นไปต้องก่อกบฏ', noShells: 'ต้องมี {n} 🐚', unknown: 'ไม่รู้จักคำสั่งนี้',
    round: 'รอบ {n}', roundOf: 'รอบ {n}/{m}', pts: 'แต้ม', thinking: 'กำลังคิด', deck: 'กองกลาง: {n}',
    yourAllies: 'พวกของคุณ', exiled: 'ถูกเนรเทศ', ghost: '👻 ถูกเนรเทศ',
    pWatching: 'คุณดูอยู่ ตาของ {p}', pWaiting: 'รอ {p}…',
    pYour: '<b>ตาคุณ!</b> เลือกท่า จะอ้างเป็นใครก็ได้… ถ้าไม่มีใครจับได้',
    pMustRevolt: '<b>ตาคุณ!</b> มี 10+ 🐚 ต้อง <b>ก่อกบฏ</b>',
    pTarget: 'ใส่ใคร? แตะผู้เล่น', pPray: 'จะเปลี่ยนพวกใบไหน? แตะไพ่ของคุณ',
    tagHave: '✓ มีจริง', tagBluff: '🤥 โกหก',
    bChallenge: 'โกหก! 🚨', bBlock: 'กันด้วย{r}', bAllow: 'ปล่อยไป 👍', bCancel: 'กลับ', bLose: 'เสียใบนี้',
    pClaim: '<b>{p}</b> อ้างเป็น<b>{r}</b> เพื่อ<b>{a}</b>{t}', pClaimT: 'ใส่ <b>{t}</b>', pClaimYou: 'ใส่<b>คุณ</b>',
    pBlockAsk: 'เชื่อไหม?', pBlockMe: 'จะกันไหม? (อาจต้องโกหก)', pAfterTrue: '{p} มีจริง จะกันไหม?',
    pMineWait: 'จะมีใครจับไหมนะ 😅', pLetGo: 'คุณปล่อยไปแล้ว รอคนอื่น…',
    pBlocked: '<b>{p}</b> อ้างเป็น<b>{r}</b> กันไว้!', pBlockMine: 'คุณกันแล้ว จะมีใครจับไหม 😬',
    pLoseMe: '<b>คุณต้องเสียพวก 1</b> แตะใบที่จะหงาย', pLoseWait: '{p} กำลังเลือกพวกที่จะเสีย…',
    pGhost: 'คุณถูกเนรเทศ 👻 ทายว่าใครชนะรอบนี้ ได้ +1 แต้ม:', pBetDone: 'คุณทาย: {p} 🤞',
    peekSaw: '🛡️ คุณแอบดู: {p} มี<b>{r}</b>', peekTitle: 'สิ่งที่ทหารเห็น',
    rules: 'กติกา', log: 'บันทึก', endGame: 'จบเกม', gotIt: 'เข้าใจแล้ว', timeLeft: '{s}วิ',
    endConfirm: 'จบเกมแล้วกลับไปหน้าห้อง? คะแนนจะถูกล้าง',
    tagThink: '🤔', tagOk: '👍', claimed: 'เคยอ้าง:',
    rvHead: '<b>{c}</b> จับโกหก <b>{p}</b>', rvClaim: '“ข้าคือ{r}”', rvTrue: 'จริง', rvLie: 'โกหก',
    rvShows: '{p} หงาย{r}ให้ดู แล้วจั่วใบใหม่', rvNo: '{p} ไม่มี{r}!', rvLoses: '{p} เสียพวก 1',
    l_roundStart: '— รอบ {round} —', l_first: '{p} เริ่มก่อน',
    l_act: '{p}: {a}{t}', l_actT: ' → {t}',
    l_almsGot: '{p} ได้เบี้ยบิณฑบาต {n} 🐚', l_robbed: '{p} ปล้น {t} ไป {n} 🐚', l_hit: '{p} {a}ใส่ {t}',
    l_chWin: '{p} จับ {c}: ไม่มี{r}! โดนจับได้', l_chFail: '{p} จับ {c} แต่มี{r}จริง',
    l_block: '{p} กันด้วย{r}', l_blocked: '{p} กันไว้ได้', l_lost: '{p} เสีย{r}', l_exiled: '👻 {p} ถูกเนรเทศ!',
    l_bet: '👻 {p} ทายผลแล้ว', l_roundOver: '👑 {p} ครองวัง!',
    resRound: 'จบรอบ {n}', resFinal: 'ผลสุดท้าย', winner: '👑 {p} ชิงบัลลังก์ได้!', nextRound: 'รอบต่อไป',
    playAgain: 'เล่นอีก', backLobby: 'หน้าห้อง', waitNext: 'รอเจ้าของห้อง…', seeTable: 'ดูโต๊ะ', showScores: 'ดูคะแนน',
    ptsGain: '+{n}', betWon: '🔮 ทายถูก +1',
    aw_liar: '🤥 ลิ้นทอง', aw_detective: '🔍 ตาไว', aw_paranoid: '😰 ไม่เชื่อใคร', aw_bandit: '🗡️ เจ้าพ่อโจร',
    aw_feared: '💀 น่ากลัวที่สุด', aw_wall: '🛡️ กำแพงเหล็ก', aw_oracle: '🔮 ผีหมอดู', aw_honest: '😇 ขุนนางซื่อสัตย์',
    awV: '×{v}', awPct: 'จริง {v}%', awShells: '{v} 🐚',
    hintAct: 'อ้างเป็นใครก็ได้ สีเขียว = มีจริง',
  },
};
addStrings({ en: prefix(STR.en), th: prefix(STR.th) });

export const RULES = {
  en: `
<h2>How to play Palace Plot (ชิงบัลลังก์)</h2>
<p><b>Goal:</b> be the last player at court with an ally left.</p>
<ol>
<li>You get <b>2 secret allies</b> (cards) and <b>2 cowrie shells 🐚</b>. Lose both allies and you're exiled.</li>
<li>On your turn pick <b>one action</b>. Some need a role: you can claim <b>any</b> role, whether you have it or not.</li>
<li>Anyone may <b>Challenge</b> a claim. The claimant shows the card or admits the lie. Whoever was wrong turns one ally face up (lost). A shown card is swapped for a new one.</li>
<li>Rob and Curse can be <b>blocked</b> by their target claiming Guard or Monk. Blocks can be challenged too.</li>
</ol>
<table class="pp-rtable">
<tr><td>🌾 Farm</td><td>anyone</td><td>+1 🐚</td></tr>
<tr><td>🛕 Pray</td><td>anyone</td><td>pay 1: swap one of your allies with the deck</td></tr>
<tr><td>🔥 Revolt</td><td>anyone</td><td>pay 7: a player loses an ally, can't be stopped. With 10+ 🐚 you must</td></tr>
<tr><td>🧺 Merchant</td><td>Trade</td><td>+3 🐚</td></tr>
<tr><td>🛡️ Guard</td><td>Patrol</td><td>+1 🐚 and secretly see one ally of a player · <b>blocks Rob</b></td></tr>
<tr><td>🗡️ Bandit</td><td>Rob</td><td>take 2 🐚 from a player</td></tr>
<tr><td>🔮 Shaman</td><td>Curse</td><td>pay 3: a player loses an ally</td></tr>
<tr><td>🙏 Monk</td><td>Alms</td><td>+1 🐚, and 1 🐚 from every player richer than you (max 3 in all) · <b>blocks Curse</b></td></tr>
</table>
<p><b>Points:</b> the longer you last, the more you score. The winner gets +2 extra. Exiled players can bet on the winner for +1.</p>
<p><b>Tip:</b> if two Shamans are already face up and you hold the third… nobody else is cursing honestly.</p>`,
  th: `
<h2>วิธีเล่นชิงบัลลังก์</h2>
<p><b>เป้าหมาย:</b> เป็นคนสุดท้ายที่ยังมีพวกเหลืออยู่ในวัง</p>
<ol>
<li>ทุกคนได้ <b>พวกลับ 2 ใบ</b> และ <b>เบี้ย 2 🐚</b> เสียพวกครบ 2 ใบ = ถูกเนรเทศ</li>
<li>ถึงตาคุณเลือก <b>1 ท่า</b> บางท่าต้องอ้างบทบาท จะอ้างเป็น <b>ใครก็ได้</b> ไม่ต้องมีจริง</li>
<li>ใครก็ <b>จับโกหก</b> ได้ คนอ้างต้องหงายไพ่ให้ดูหรือยอมรับว่าโกหก ฝ่ายที่ผิดต้องหงายพวก 1 ใบ (เสีย) ใบที่หงายให้ดูจะได้เปลี่ยนใบใหม่</li>
<li>ปล้นและสาป <b>กันได้</b> โดยเป้าหมายอ้างเป็นทหารหรือหลวงพี่ การกันก็โดนจับโกหกได้</li>
</ol>
<table class="pp-rtable">
<tr><td>🌾 ทำนา</td><td>ทุกคน</td><td>+1 🐚</td></tr>
<tr><td>🛕 ไหว้พระ</td><td>ทุกคน</td><td>จ่าย 1: เปลี่ยนพวก 1 ใบกับกองกลาง</td></tr>
<tr><td>🔥 ก่อกบฏ</td><td>ทุกคน</td><td>จ่าย 7: เป้าหมายเสียพวก 1 กันไม่ได้ มี 10+ 🐚 ต้องทำ</td></tr>
<tr><td>🧺 พ่อค้า</td><td>ค้าขาย</td><td>+3 🐚</td></tr>
<tr><td>🛡️ ทหาร</td><td>ลาดตระเวน</td><td>+1 🐚 และแอบดูพวกของคนหนึ่ง 1 ใบ · <b>กันปล้น</b></td></tr>
<tr><td>🗡️ โจร</td><td>ปล้น</td><td>เอา 2 🐚 จากคนหนึ่ง</td></tr>
<tr><td>🔮 หมอผี</td><td>สาป</td><td>จ่าย 3: เป้าหมายเสียพวก 1</td></tr>
<tr><td>🙏 หลวงพี่</td><td>บิณฑบาต</td><td>+1 🐚 และทุกคนที่มีเบี้ยมากกว่าคุณให้คนละ 1 🐚 (รวมสูงสุด 3) · <b>กันสาป</b></td></tr>
</table>
<p><b>คะแนน:</b> อยู่ได้นานยิ่งได้มาก คนชนะได้ +2 เพิ่ม คนถูกเนรเทศทายผู้ชนะถูกได้ +1</p>
<p><b>เคล็ดลับ:</b> ถ้าหมอผีหงายแล้ว 2 ใบ และคุณถือใบที่ 3… คนที่อ้างสาปต้องโกหกแน่ๆ</p>`,
};
