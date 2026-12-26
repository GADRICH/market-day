import { defineConfig } from 'vite';

// Builds the market engine as one plain script that the Flask server runs to
// check finished games. It lives outside app/static, so it is never served.
export default defineConfig({
  publicDir: false, // the photos belong to the game page only
  build: {
    outDir: '../app/game_engine',
    emptyOutDir: true,
    lib: { entry: 'src/engine/server.js', formats: ['iife'], name: 'MarketDayEngine', fileName: () => 'engine.js' },
  },
});
