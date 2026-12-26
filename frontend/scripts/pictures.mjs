// Draws public/pictures/*.webp from the 3D models. Run `npm run pictures` after
// changing how a character, stall or product looks, then `npm run build`.
// `npm run pictures -- puffpuff zobo` draws only the pictures with those words in their names.
// Needs Playwright with Chromium, which is not one of the game's own packages:
//   npm install --no-save playwright && npx playwright install chromium
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const only = process.argv.slice(2);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'public/pictures');

const server = await createServer({ root, server: { port: 5197 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage();
  await page.goto('http://localhost:5197/static/game/pictures.html');
  await page.waitForFunction(() => window.pictures);
  await mkdir(out, { recursive: true });
  for (const name of await page.evaluate(() => Object.keys(window.pictures))) {
    if (only.length && !only.some((word) => name.includes(word))) continue;
    const url = await page.evaluate((n) => window.pictures[n](), name);
    await writeFile(path.join(out, `${name}.webp`), Buffer.from(url.split(',')[1], 'base64'));
  }
} finally {
  await browser.close();
  await server.close();
}
