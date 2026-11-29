// Game registry. To add a game: create games/<id>/engine.js (setup/act/view/nextRound/meta)
// and games/<id>/ui.js (mount), then list it here.
import * as dummyEngine from './dummy/engine.js';
import * as dummyUi from './dummy/ui.js';
import * as dummyBot from './dummy/bot.js';

export const GAMES = {
  dummy: {
    ...dummyEngine.meta,
    description: 'Thai rummy for 2–4 players. Collect from the discard pile, meld, lay off and knock.',
    engine: dummyEngine,
    ui: dummyUi,
    bot: dummyBot, // optional: botAction(state, pid, level), fallbackAction(state, pid), LEVELS
  },
};
