// Entry point for the server's copy of the engine (built to app/game_engine/engine.js).
// JSON in, JSON out, because it is called from Python.
import { replayGame } from './replay.js';

globalThis.replayGameJson = (json) => JSON.stringify(replayGame(JSON.parse(json)));
