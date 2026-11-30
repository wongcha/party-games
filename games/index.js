// Game registry. To add a game: create games/<id>/engine.js (setup/act/view/nextRound/meta)
// and games/<id>/ui.js (mount), then list it here.
import * as dummyEngine from './dummy/engine.js';
import * as dummyUi from './dummy/ui.js';
import * as dummyBot from './dummy/bot.js';
import * as slaveEngine from './slave/engine.js';
import * as slaveUi from './slave/ui.js';
import * as slaveBot from './slave/bot.js';
import * as pokdengEngine from './pokdeng/engine.js';
import * as pokdengUi from './pokdeng/ui.js';
import * as pokdengBot from './pokdeng/bot.js';
import * as drawEngine from './draw/engine.js';
import * as drawUi from './draw/ui.js';
import * as cheatEngine from './cheat/engine.js';
import * as cheatUi from './cheat/ui.js';
import * as cheatBot from './cheat/bot.js';
import * as daynightEngine from './daynight/engine.js';
import * as daynightUi from './daynight/ui.js';
import * as daynightBot from './daynight/bot.js';
import * as plotEngine from './plot/engine.js';
import * as plotUi from './plot/ui.js';
import * as plotBot from './plot/bot.js';

export const GAMES = {
  dummy: {
    ...dummyEngine.meta,
    description: 'Thai rummy for 2–4 players. Collect from the discard pile, meld, lay off and knock.',
    engine: dummyEngine,
    ui: dummyUi,
    bot: dummyBot, // optional: botAction(state, pid, level), fallbackAction(state, pid), LEVELS
  },
  slave: {
    ...slaveEngine.meta,
    description: 'Thai climbing game for 3–8 (ไพ่สลาฟ). Beat the table, go out first to be King; last is the Slave.',
    engine: slaveEngine, // also exports OPTIONS (lobby house rules) and pendingPlayers (exchange phase)
    ui: slaveUi,
    bot: slaveBot,
  },
  pokdeng: {
    ...pokdengEngine.meta,
    description: 'Thai two-card game for 2–9 (ป๊อกเด้ง). Beat the dealer with Pok 8/9 and deng multipliers. Chips only.',
    engine: pokdengEngine,
    ui: pokdengUi,
    bot: pokdengBot,
  },
  draw: {
    ...drawEngine.meta,
    description: 'Draw & guess for 2–12. One player draws a word, everyone races to type the answer.',
    engine: drawEngine, // no bots; timers use engine.fallbackAction, strokes stream through engine.live
    ui: drawUi,
  },
  cheat: {
    ...cheatEngine.meta,
    description: 'Bluffing game for 3–8 (ไพ่โกหก). Play cards face down, lie when you must, shout "Cheat!" when they do.',
    engine: cheatEngine,
    ui: cheatUi,
    bot: cheatBot,
  },
  daynight: {
    ...daynightEngine.meta,
    description: 'Colour-matching card game for 2–10 with two-sided cards. An Eclipse flips the whole table to the wild Night side.',
    engine: daynightEngine,
    ui: daynightUi,
    bot: daynightBot,
  },
  plot: {
    ...plotEngine.meta,
    description: 'Hidden-role bluffing for 3–8 (ชิงบัลลังก์). Claim any role at court, rob, curse and revolt; challenge the liars.',
    engine: plotEngine,
    ui: plotUi,
    bot: plotBot,
  },
};
