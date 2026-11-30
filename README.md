# Party Games

Play card and party games with friends in the browser. Kahoot-style: the host creates a room,
shares the 6-digit code or link, and friends join. No accounts, no server to pay for.

**Games:**
- Dummy (ดัมมี่), 2–4 players, ดัมมี่ทุย rules, with Easy / Medium / Hard bots.
- Slave (ไพ่สลาฟ), 3–8 players, common Thai rules (2 high, ♣<♦<♥<♠, 3♣ starts, King/Queen/Vice-slave/Slave,
  card exchange), house-rule options in the lobby, turn timer, Easy / Medium / Hard bots.
- Pok Deng (ป๊อกเด้ง), 2–9 players, standard Thai rules (Pok 8/9, deng ×2/×3/×5, ตอง, เรียง, สามเหลือง,
  third card), rotating dealer, chips only (no real money), Easy / Medium / Hard bots.
- Draw & Guess (วาดภาพทายคำ), 2–12 players. One player draws on their phone/tablet, everyone else races to
  type the word. Thai or English word lists, letter hints, timer, colours / sizes / eraser / undo. No bots.
- Cheat (ไพ่โกหก), 3–8 players, bluffing: play 1–4 cards face down and claim a rank, anyone can call
  "Cheat!" and the reveal decides who picks up the pile. Options: rank order (up / up-same-down / leader picks),
  call timer, jokers, discard fours. Easy / Medium / Hard bots that bluff and call.
- Day & Night (กลางวัน-กลางคืน), 2–10 players, an original colour-matching shedding game with two-sided cards:
  match colour or symbol, and play an Eclipse to flip every hand and pile to the harsher Night side (+5 Storm,
  Howl, Supernova). You see the other side of everyone else's cards. Shout "Last star!" on your last card or get
  caught. Options: hand size, draw until playable, stacking, penalty, start on Night. Easy / Medium / Hard bots.
- Palace Plot (ชิงบัลลังก์), 3–8 players, an original hidden-role bluffing game set at an old Siamese court.
  Two secret allies each (Merchant, Guard, Bandit, Shaman, Monk), cowrie shells 🐚, claim any role, challenge
  and block, lose both allies and you are exiled (ghosts bet on the winner). Options: challenge timer, turn timer,
  starting shells, ghost bets. Easy / Medium / Hard bots that bluff, block and challenge.

Emoji reactions (👏😂😱…) float over the sender's seat in games that show the reaction bar.

Thai and English: switch with the ไทย / EN button (js/i18n.js).

Music and sound effects are generated in the browser (Web Audio), no audio files. Toggle them with the 🎵 / 🔊 buttons.

## How it works

- Static site (HTML/CSS/JS, no build step), hosted free on GitHub Pages.
- The host's browser runs the room and the game rules. Players connect to it directly
  with WebRTC via [PeerJS](https://peerjs.com) and its free public signalling server.
  Each player only receives their own hand.
- The host must keep the tab open. If the host reloads, the room and game are restored
  from the browser's storage and players reconnect automatically.

## Run locally

```sh
python3 -m http.server 8080
# open http://localhost:8080/
```

Add `?local=1` to test in several tabs of one browser without internet
(tabs talk over BroadcastChannel).

## Tests

```sh
npm test                       # Dummy rules engine
node tests/e2e-local.mjs       # 3 players in tabs (needs Playwright and the server above)
node tests/e2e-bots.mjs        # host vs bots
node tests/e2e-slave.mjs       # Slave: 2 tabs + 2 bots, 3 rounds with card exchange
node tests/e2e-slave-timer.mjs # Slave: turn timer auto-play and host reload
node tests/e2e-pokdeng.mjs     # Pok Deng: 2 tabs + bots, several rounds, timer and host reload
node tests/e2e-draw.mjs        # Draw & Guess: 3 tabs, live strokes, guesses, full game
node tests/e2e-cheat.mjs       # Cheat: 2 tabs + 2 bots, calls, reveals, a full round
node tests/e2e-daynight.mjs    # Day & Night: 2 tabs + 2 bots, wilds, Eclipse, Last star, full round + rematch
node tests/e2e-plot.mjs        # Palace Plot: 2 tabs + 2 bots, actions, challenges, blocks, a full round
```

## Adding a game

1. `games/<id>/engine.js`: export `meta`, `setup(players, options)`, `act(state, playerId, action)`
   (throw an Error with `userError = true` for illegal moves), `view(state, playerId)`, `nextRound(state)`.
2. `games/<id>/ui.js`: export `mount(element, ctx)` returning `{ update(view, room, info) }`.
3. Register it in `games/index.js`.
4. Optional: `games/<id>/bot.js` (`LEVELS`, `botAction`, `fallbackAction`, optional `delay`).
   Engine extras the host understands: `OPTIONS` (+ `DEFAULT_OPTIONS`) shows a house-rules panel in the lobby;
   `pendingPlayers(state)` lists everyone the game waits on (simultaneous phases); `state.deadline`
   (ms timestamp) makes the host play `fallbackAction` for anyone still pending when it passes.
   Games without bots can export `fallbackAction` from the engine instead.
   `live(state, playerId, data)` handles small streamed messages (`ctx.live(data)` in the UI, e.g. drawing strokes):
   it returns what to relay to everyone (`update`'s sibling `live(data)` in the UI receives it), without a full re-send.
