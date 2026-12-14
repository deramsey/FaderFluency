import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));

/** Subset of graphics/icons/sprite.svg symbols used by the standalone/SCORM player. */
export const PLAYER_ICON_IDS = [
  'ff-start-over',
  'ff-support-level',
  'ff-support-more',
  'ff-support-less',
  'ff-progress',
  'ff-lesson-complete',
  'ff-step-shown',
  'ff-step-your-turn',
  'ff-why',
  'ff-self-explain',
  'ff-hint',
  'ff-check-answer',
  'ff-reveal-answer',
  'ff-correct',
  'ff-try-again',
  'ff-validation',
  'ff-back',
  'ff-next',
  'ff-move-up',
  'ff-move-down',
  'ff-drag-handle',
  'ff-dismiss',
  'ff-rung-mistake',
  'ff-rung-order',
  'ff-answer-text',
  'ff-answer-math',
  'ff-answer-keywords',
  'ff-answer-pattern',
  'ff-answer-code',
  'ff-answer-self-check',
  'ff-run-code',
  'ff-compare-preview',
  'ff-target-result',
];

function readGraphic(relPath) {
  return readFileSync(resolve(ROOT, 'graphics', relPath), 'utf8').trim();
}

function extractBrandMarkInner() {
  const raw = readGraphic('brand/mark-monochrome.svg');
  return raw
    .replace(/^<svg[^>]*>/i, '')
    .replace(/<\/svg>\s*$/i, '')
    .replace(/<title[^>]*>[\s\S]*?<\/title>/gi, '')
    .replace(/\r?\n/g, '')
    .trim();
}

/** Builds a minimal hidden SVG sprite containing only the symbols needed by the player. */
export function buildPlayerSprite() {
  const spriteRaw = readGraphic('icons/sprite.svg');
  const wanted = new Set(PLAYER_ICON_IDS);
  const symbols = [`<symbol id="ff-brand-mark" viewBox="0 0 85 85">${extractBrandMarkInner()}</symbol>`];

  const symbolRe = /<symbol\s+id="([^"]+)"[\s\S]*?<\/symbol>/g;
  let match;
  while ((match = symbolRe.exec(spriteRaw)) !== null) {
    if (wanted.has(match[1])) {
      symbols.push(match[0]);
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden">${symbols.join('')}</svg>`;
}

/** Builds an inline data URI for graphics/brand/app-icon.svg (zero external requests). */
export function buildFaviconDataUri() {
  const raw = readGraphic('brand/app-icon.svg')
    .replace(/<title[^>]*>[\s\S]*?<\/title>/gi, '')
    .replace(/\r?\n/g, '');
  return `data:image/svg+xml,${encodeURIComponent(raw)}`;
}

/** Compact decorative monochrome mark SVG for printable worksheets. */
export function buildPrintMarkSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" class="print-brand-mark" width="24" height="24" viewBox="0 0 85 85" aria-hidden="true" focusable="false">${extractBrandMarkInner()}</svg>`;
}
