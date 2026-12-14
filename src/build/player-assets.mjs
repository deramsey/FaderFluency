import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { buildPlayerBundle } from './player.mjs';
import { buildFaviconDataUri, buildPlayerSprite, buildPrintMarkSvg } from './graphics-assets.mjs';

function tsString(value) {
  return JSON.stringify(value);
}

export async function buildPlayerAssets() {
  const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
  const js = await buildPlayerBundle();
  const scorm = await buildPlayerBundle(fileURLToPath(new URL('../player/scorm/boot.ts', import.meta.url)));
  const css = readFileSync(resolve(root, 'src/player/styles.css'), 'utf8');
  const template = readFileSync(resolve(root, 'src/player/template.html'), 'utf8');
  const printCss = readFileSync(resolve(root, 'src/export/print.css'), 'utf8');
  const playerSprite = buildPlayerSprite();
  const faviconDataUri = buildFaviconDataUri();
  const printMarkSvg = buildPrintMarkSvg();
  const out = resolve(root, 'src/export/generated/player-assets.ts');
  mkdirSync(resolve(out, '..'), { recursive: true });
  writeFileSync(out, [
    `export const PLAYER_BUNDLE_JS = ${tsString(js)};`,
    `export const SCORM_BUNDLE_JS = ${tsString(scorm)};`,
    `export const PLAYER_STYLES_CSS = ${tsString(css)};`,
    `export const PLAYER_TEMPLATE_HTML = ${tsString(template)};`,
    `export const PRINT_STYLES_CSS = ${tsString(printCss)};`,
    `export const PLAYER_SPRITE_SVG = ${tsString(playerSprite)};`,
    `export const PLAYER_FAVICON_URI = ${tsString(faviconDataUri)};`,
    `export const PRINT_MARK_SVG = ${tsString(printMarkSvg)};`,
  ].join('\n\n') + '\n', 'utf8');
  return out;
}

if (process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
  const out = await buildPlayerAssets();
  console.log(`Wrote ${out}`);
}
