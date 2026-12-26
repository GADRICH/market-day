import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The game is served by Flask from app/static/game/.
// Fixed file names (no hashes) so the Jinja template can link them directly.
export default defineConfig({
  plugins: [react()],
  css: { postcss: { plugins: [] } }, // don't inherit the app's Tailwind PostCSS config
  base: '/static/game/',
  build: {
    outDir: '../app/static/game',
    emptyOutDir: true,
    rollupOptions: {
      input: { game: 'src/main.jsx', home: 'src/home.js' }, // home.js: the market on the home page
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: 'part-[name]-[hash].js',
        assetFileNames: (info) => (info.name && info.name.endsWith('.css') ? 'game.css' : '[name][extname]'),
      },
    },
  },
  test: {
    environment: 'node',
  },
});
