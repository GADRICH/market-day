// Draws the pictures for the Flask pages from the same components the game
// uses, and writes them to app/templates/art/ for the templates to include.
// Runs as part of `npm run build`. Don't edit the .svg files by hand.
import { build } from 'esbuild';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, '../../app/templates/art');
const bundle = path.resolve(here, '.art-bundle.mjs');

await build({
  entryPoints: [path.resolve(here, '../src/art/pages.jsx')],
  bundle: true, platform: 'node', format: 'esm', jsx: 'automatic', outfile: bundle, logLevel: 'error',
  external: ['react', 'react-dom'],
});
try {
  const { render } = await import(pathToFileURL(bundle).href);
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  for (const [name, svg] of Object.entries(render())) await writeFile(path.join(out, `${name}.svg`), `${svg}\n`);
} finally {
  await rm(bundle, { force: true });
}
