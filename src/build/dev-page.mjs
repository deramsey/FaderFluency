import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { buildPlayerBundle } from './player.mjs';
import { buildFaviconDataUri, buildPlayerSprite } from './graphics-assets.mjs';

export const MAX_PLAYER_BYTES = 150 * 1024;

export function verifyNoExternalReferences(html) {
  const allowed = new Set(['http://www.w3.org/2000/svg', 'http://www.w3.org/1999/xhtml']);
  for (const match of html.match(/https?:\/\/[^\s"'<>`\\)]+/gi) ?? []) {
    if (!allowed.has(match)) throw new Error(`Built player page contains external URL(s): ${match}`);
  }
  if (/\b(?:src|href)\s*=\s*["']\s*(?:https?:)?\/\//i.test(html)) {
    throw new Error('Built player page contains a remote src= or href= attribute.');
  }
}

const ALLOWED_EXTERNAL_URLS = new Set([
  'http://www.w3.org/2000/svg',
  'http://www.w3.org/1999/xhtml',
]);

export async function buildDevPage(lessonPath, settings = {}, options = {}) {
  const source = readFileSync(lessonPath, 'utf8');
  if (options.print) {
    const entry = `
      export { parseLesson } from './src/core/index.ts';
      export { exportPrintableHtml } from './src/export/index.ts';
    `;
    const cwd = fileURLToPath(new URL('../..', import.meta.url));
    const result = await build({
      stdin: { contents: entry, resolveDir: cwd, loader: 'ts' },
      bundle: true, format: 'esm', platform: 'node', write: false,
    });
    const code = result.outputFiles[0].text;
    const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
    const helpers = await import(dataUrl);
    const lesson = helpers.parseLesson(source).lesson;
    const artifact = helpers.exportPrintableHtml(lesson, settings);
    const html = artifact.content;
    return { html, data: null, bytes: Buffer.byteLength(html, 'utf8') };
  }
  const entry = `
    export { buildPlayerData, escapeJsonForHtml, toWirePlayerData } from './src/player/data.ts';
    export { escapeHtml, renderStatic } from './src/player/static.ts';
  `;
  const cwd = fileURLToPath(new URL('../..', import.meta.url));
  const result = await build({
    stdin: { contents: entry, resolveDir: cwd, loader: 'ts' },
    bundle: true, format: 'esm', platform: 'node', write: false,
  });
  const code = result.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
  const helpers = await import(dataUrl);
  const data = helpers.buildPlayerData(source, settings);
  const bundle = await buildPlayerBundle();
  const template = readFileSync(new URL('../player/template.html', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('../player/styles.css', import.meta.url), 'utf8');
  const sprite = buildPlayerSprite();
  const favicon = buildFaviconDataUri();
  const html = template
    .replace('__FADER_LANG__', () => helpers.escapeHtml(data.lang))
    .replace('__FADER_FAVICON__', () => favicon)
    .replace('__FADER_TITLE__', () => helpers.escapeHtml(data.title))
    .replace('__FADER_STYLES__', () => styles)
    .replace('__FADER_SPRITE__', () => sprite)
    .replace('__FADER_STATIC__', () => helpers.renderStatic(data))
    .replace('__FADER_DATA__', () => helpers.escapeJsonForHtml(helpers.toWirePlayerData(data)))
    .replace('__FADER_SCRIPT__', () => bundle.replace(/<\/script/gi, '<\\/script'));
  const bytes = Buffer.byteLength(html, 'utf8');
  // Budget and network references apply to the player shell, not to the lesson's own text
  // (a lesson may mention URLs). Size grows with the lesson, so only the shell is budgeted.
  const shell = template
    .replace('__FADER_LANG__', 'en')
    .replace('__FADER_FAVICON__', () => favicon)
    .replace('__FADER_TITLE__', '')
    .replace('__FADER_STYLES__', () => styles)
    .replace('__FADER_SPRITE__', () => sprite)
    .replace('__FADER_STATIC__', '')
    .replace('__FADER_DATA__', '{}')
    .replace('__FADER_SCRIPT__', () => bundle);
  const shellBytes = Buffer.byteLength(shell, 'utf8');
  if (!options.skipSizeCheck && shellBytes >= MAX_PLAYER_BYTES) throw new Error(`Built player shell is ${shellBytes} bytes, exceeding the ${MAX_PLAYER_BYTES} byte budget.`);
  verifyNoExternalReferences(shell);
  return { html, data, bytes };
}

function parseCliArgs(argv) {
  const files = [];
  const settings = {};
  const options = {};
  let outFile;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--start-rung' && argv[i + 1] !== undefined) {
      settings.startRung = Number(argv[++i]);
    } else if (arg === '--reveal-mode' && argv[i + 1] !== undefined) {
      settings.revealMode = argv[++i];
    } else if (arg === '--no-hints') {
      settings.hintsEnabled = false;
    } else if (arg === '--no-adaptive') {
      settings.adaptiveEnabled = false;
    } else if (arg === '--out' && argv[i + 1] !== undefined) {
      outFile = argv[++i];
    } else if (arg === '--print') {
      options.print = true;
    } else if (!arg.startsWith('--')) {
      files.push(arg);
    }
  }
  return { files, settings, outFile, options };
}

if (process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
  const { files, settings, outFile, options } = parseCliArgs(process.argv.slice(2));
  if (files.length === 0) {
    console.error('Usage: npm run player:dev -- <lesson.fader> [--start-rung N] [--reveal-mode immediate|after-attempt] [--out path.html]');
    process.exit(1);
  }
  const inputPath = resolve(files[0]);
  const { html, bytes } = await buildDevPage(inputPath, settings, options);
  const name = basename(inputPath, '.fader');
  const target = outFile ? resolve(outFile) : resolve('dist', 'dev', `${name}.html`);
  mkdirSync(resolve(target, '..'), { recursive: true });
  writeFileSync(target, html, 'utf8');
  console.log(`Wrote ${target} (${bytes} bytes / ${(bytes / 1024).toFixed(1)} KB)`);
}
