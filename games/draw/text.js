// Draw & Guess strings (Thai / English), registered into js/i18n.js.
import { addStrings } from '../../js/i18n.js';

// Keys get a 'dg_' prefix (except lobby ones) so they never clash with other games.
const KEEP = /^(drawDesc|o_dg|dg[A-Z])/;
const prefix = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [KEEP.test(k) ? k : 'dg_' + k, v]));

const STR = {
  en: {
    drawDesc: 'Draw & guess for 2–12. One player draws a word on their phone, everyone races to type the answer.',
    o_dgWords: 'Words', dgWords_th: 'ไทย (Thai)', dgWords_en: 'English',
    o_dgRounds: 'Turns each', o_dgTime: 'Time to draw', dgTime_60: '60 s', dgTime_80: '80 s', dgTime_100: '100 s', dgTime_120: '120 s',
    o_dgHints: 'Letter hints',
    // errors
    needPlayers: 'Draw & Guess needs 2–12 players', unknown: 'Unknown action', gameOver: 'The game is over',
    notChoosing: 'The word was already chosen', notDrawer: "You're not the one drawing", watching: "You're watching this game",
    slowDown: 'Slow down a little 🙂',
    // screen
    roundOf: 'Round {n}/{m}', turnOf: 'Turn {n}/{m}', pts: 'pts', you: '(you)', drawing: '✏️ drawing',
    choosing: '{p} is choosing a word…', pickWord: 'Your turn to draw! Pick a word:', drawThis: 'Draw', isDrawing: '{p} is drawing',
    letters: '{n} letters', guessPh: 'Type your guess…', chatPh: 'Chat (only people who know the word see it)…', chatPhAll: 'Say something…',
    send: 'Send', youGotIt: 'You got it! +{n}', watchingNote: "You're watching. You can play from the next game.",
    undo: 'Undo', clear: 'Clear', giveUp: 'Skip', rules: 'Rules', endGame: 'End game',
    endConfirm: 'End the game and go back to the lobby? Scores will be reset.', giveUpConfirm: 'Skip this word? The turn ends now.',
    clearConfirm: 'Clear the whole drawing?', eraser: 'Eraser', size: 'Size', gotIt: 'Got it',
    wordWas: 'The word was', timeUp: "⏰ Time's up!", allGuessed: '🎉 Everyone got it!', gaveUpMsg: '🏳️ Skipped', nobody: 'Nobody got it 😅',
    drawerPts: '{p} (drawing)', nextTurn: 'Next turn in {s}…', lastTurn: 'Results in {s}…',
    // chat
    c_choosing: '{p} is choosing a word', c_correct: '{p} guessed the word! +{n}', c_close: "so close!", c_wordWas: 'The word was: {w}',
    // results
    results: 'Final results', playAgain: 'Play again', backLobby: 'Back to lobby', waitNext: 'Waiting for the host…',
    aw_fast: '⚡ Fastest guess', aw_artist: '🎨 Best artist', aw_close: '😬 So close, so often', aw_guesses: '💬 Most guesses',
    awSec: '{v} s', awPts: '{v} pts', awTimes: '{v}×',
    tipDraw: 'Draw with your finger. Pick colours and sizes below. No letters or numbers!',
    tipGuess: 'Type what you think it is. Faster guesses score more.',
  },
  th: {
    drawDesc: 'วาดภาพทายคำ 2–12 คน คนหนึ่งวาดคำบนมือถือ คนอื่นแข่งกันพิมพ์ทาย',
    o_dgWords: 'ภาษาของคำ', dgWords_th: 'ไทย', dgWords_en: 'English (อังกฤษ)',
    o_dgRounds: 'วาดคนละ (ครั้ง)', o_dgTime: 'เวลาวาด', dgTime_60: '60 วิ', dgTime_80: '80 วิ', dgTime_100: '100 วิ', dgTime_120: '120 วิ',
    o_dgHints: 'ใบ้ตัวอักษร',
    needPlayers: 'วาดภาพทายคำต้องมี 2–12 คน', unknown: 'ไม่รู้จักคำสั่งนี้', gameOver: 'จบเกมแล้ว',
    notChoosing: 'เลือกคำไปแล้ว', notDrawer: 'คุณไม่ได้เป็นคนวาด', watching: 'คุณกำลังดูเกมนี้อยู่',
    slowDown: 'ช้าลงนิดนึง 🙂',
    roundOf: 'รอบที่ {n}/{m}', turnOf: 'ตาที่ {n}/{m}', pts: 'แต้ม', you: '(คุณ)', drawing: '✏️ กำลังวาด',
    choosing: '{p} กำลังเลือกคำ…', pickWord: 'ถึงตาคุณวาด! เลือกคำ:', drawThis: 'วาด', isDrawing: '{p} กำลังวาด',
    letters: '{n} ตัว', guessPh: 'พิมพ์คำตอบ…', chatPh: 'แชท (เห็นเฉพาะคนที่รู้คำแล้ว)…', chatPhAll: 'พิมพ์คุยกัน…',
    send: 'ส่ง', youGotIt: 'ถูกต้อง! +{n}', watchingNote: 'คุณกำลังดู เล่นได้ในเกมถัดไป',
    undo: 'ย้อน', clear: 'ล้าง', giveUp: 'ข้าม', rules: 'กติกา', endGame: 'จบเกม',
    endConfirm: 'จบเกมแล้วกลับไปหน้าห้อง? คะแนนจะถูกรีเซ็ต', giveUpConfirm: 'ข้ามคำนี้? ตานี้จะจบทันที',
    clearConfirm: 'ล้างภาพทั้งหมด?', eraser: 'ยางลบ', size: 'ขนาด', gotIt: 'เข้าใจแล้ว',
    wordWas: 'คำตอบคือ', timeUp: '⏰ หมดเวลา!', allGuessed: '🎉 ทุกคนทายถูก!', gaveUpMsg: '🏳️ ข้ามคำ', nobody: 'ไม่มีใครทายถูก 😅',
    drawerPts: '{p} (คนวาด)', nextTurn: 'ตาต่อไปใน {s}…', lastTurn: 'ดูผลใน {s}…',
    c_choosing: '{p} กำลังเลือกคำ', c_correct: '{p} ทายถูก! +{n}', c_close: 'เกือบแล้ว!', c_wordWas: 'คำตอบคือ: {w}',
    results: 'ผลสุดท้าย', playAgain: 'เล่นอีกครั้ง', backLobby: 'กลับหน้าห้อง', waitNext: 'รอเจ้าของห้อง…',
    aw_fast: '⚡ ทายไวที่สุด', aw_artist: '🎨 ศิลปินยอดเยี่ยม', aw_close: '😬 เกือบถูกบ่อยสุด', aw_guesses: '💬 ทายเยอะสุด',
    awSec: '{v} วิ', awPts: '{v} แต้ม', awTimes: '{v} ครั้ง',
    tipDraw: 'ใช้นิ้ววาดได้เลย เลือกสีและขนาดด้านล่าง ห้ามเขียนตัวหนังสือหรือตัวเลข!',
    tipGuess: 'พิมพ์คำที่คิดว่าใช่ ยิ่งทายเร็วยิ่งได้แต้มเยอะ',
  },
};
addStrings({ en: prefix(STR.en), th: prefix(STR.th) });

export const RULES = {
  en: `
<h2>How to play Draw &amp; Guess</h2>
<ol>
<li>Each turn one player is the <b>artist</b>. They pick 1 of 3 words and draw it on their screen. Everyone sees the drawing live.</li>
<li>Everyone else types guesses. Wrong guesses show in the chat for everyone (that's half the fun). If you're very close, only you see "so close!".</li>
<li>As time runs out, some letters are revealed as hints.</li>
<li>The turn ends when everyone has guessed or time is up. Then the next player draws.</li>
</ol>
<p><b>Points:</b> guessing scores 50 + up to 200 for speed, plus 40 / 20 / 10 for the first three to get it.
The artist gets 50 for each player who guesses, and 50 more if everyone gets it.</p>
<p>No letters or numbers in the drawing! Once you know the word, your messages are only seen by others who know it.</p>`,
  th: `
<h2>วิธีเล่นวาดภาพทายคำ</h2>
<ol>
<li>แต่ละตาจะมีหนึ่งคนเป็น <b>คนวาด</b> เลือก 1 ใน 3 คำ แล้ววาดบนจอ ทุกคนเห็นภาพสด ๆ</li>
<li>คนอื่นพิมพ์ทาย คำที่ทายผิดจะขึ้นในแชทให้ทุกคนเห็น (นี่แหละความสนุก) ถ้าใกล้มาก จะขึ้นว่า "เกือบแล้ว!" ให้คุณเห็นคนเดียว</li>
<li>เมื่อเวลาใกล้หมด จะเปิดตัวอักษรบางตัวเป็นคำใบ้</li>
<li>ตาจบเมื่อทุกคนทายถูกหรือหมดเวลา แล้วคนต่อไปวาด</li>
</ol>
<p><b>คะแนน:</b> ทายถูกได้ 50 + สูงสุด 200 ตามความเร็ว และโบนัส 40 / 20 / 10 สำหรับสามคนแรก
คนวาดได้ 50 ต่อคนที่ทายถูก และอีก 50 ถ้าทุกคนทายถูก</p>
<p>ห้ามเขียนตัวหนังสือหรือตัวเลขในภาพ! เมื่อรู้คำแล้ว ข้อความของคุณจะเห็นเฉพาะคนที่รู้คำแล้วเท่านั้น</p>`,
};
