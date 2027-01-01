// Entry point for the server's copy of the engine (built to app/game_engine/engine.js).
// JSON in, JSON out, because it is called from Python.
import { liveScore, replayGame } from './replay.js';

globalThis.replayGameJson = (json) => JSON.stringify(replayGame(JSON.parse(json)));
globalThis.liveScoreJson = (json) => JSON.stringify(liveScore(JSON.parse(json)));
