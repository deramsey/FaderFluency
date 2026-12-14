import { parseLesson, validateLesson } from '../core';
import type { Lesson } from '../core';
import { buildPlayerDataFromLesson, escapeJsonForHtml, toWirePlayerData } from '../player/data';
import type { PlayerData } from '../player/data';
import { renderStatic } from '../player/static';
import { escapeHtml } from '../player/static';
import {
  PLAYER_BUNDLE_JS,
  PLAYER_FAVICON_URI,
  PLAYER_SPRITE_SVG,
  PLAYER_STYLES_CSS,
  PLAYER_TEMPLATE_HTML,
} from './generated/player-assets';
import type { ExportArtifact, StandaloneExportOptions } from './index';
import { slugifyFilename } from './filename';
import { verifyExportSize, verifyPlayerShell } from './verify';

function validate(lesson: Lesson): void {
  const errors = validateLesson(lesson).filter((i) => i.severity === 'error');
  if (errors.length) throw new Error(`Fix the lesson before exporting:\n${errors.map((i) => i.message).join('\n')}`);
}

export function preparePlayerExport(lesson: Lesson, options: StandaloneExportOptions): PlayerData {
  validate(lesson);
  return buildPlayerDataFromLesson(lesson, options.settings, { lang: options.lang, kind: options.kind });
}

export function renderPlayerHtml(data: PlayerData, hostBundle = ''): string {
  const js = hostBundle ? `${hostBundle}\n${PLAYER_BUNDLE_JS}` : PLAYER_BUNDLE_JS;
  const script = js.replace(/<\/script/gi, '<\\/script');
  const fill = (tokens: Record<string, string>) =>
    PLAYER_TEMPLATE_HTML.replace(/__FADER_[A-Z]+__/g, (key) => tokens[key] ?? key);

  // The player shell is checked on its own: no network references and a size budget.
  // Lesson text may legitimately contain URLs, so it is not scanned for them.
  verifyPlayerShell(
    fill({
      __FADER_LANG__: 'en',
      __FADER_FAVICON__: PLAYER_FAVICON_URI,
      __FADER_TITLE__: '',
      __FADER_STYLES__: PLAYER_STYLES_CSS,
      __FADER_SPRITE__: PLAYER_SPRITE_SVG,
      __FADER_STATIC__: '',
      __FADER_DATA__: '{}',
      __FADER_SCRIPT__: script,
    }),
  );

  const html = fill({
    __FADER_LANG__: escapeHtml(data.lang),
    __FADER_FAVICON__: PLAYER_FAVICON_URI,
    __FADER_TITLE__: escapeHtml(data.title),
    __FADER_STYLES__: PLAYER_STYLES_CSS,
    __FADER_SPRITE__: PLAYER_SPRITE_SVG,
    __FADER_STATIC__: renderStatic(data),
    __FADER_DATA__: escapeJsonForHtml(toWirePlayerData(data)),
    __FADER_SCRIPT__: script,
  });
  verifyExportSize(html);
  return html;
}

export function exportStandaloneHtml(lesson: Lesson, options: StandaloneExportOptions = {}): ExportArtifact {
  const content = renderPlayerHtml(preparePlayerExport(lesson, options));
  return { filename: slugifyFilename(lesson.title, '.html'), mimeType: 'text/html;charset=utf-8', content, bytes: new TextEncoder().encode(content).byteLength };
}

export function exportStandaloneFromSource(source: string, options: StandaloneExportOptions = {}): ExportArtifact {
  const parsed = parseLesson(source);
  if (!parsed.ok) throw new Error(parsed.issues.filter((i) => i.severity === 'error').map((i) => i.message).join('\n'));
  return exportStandaloneHtml(parsed.lesson, options);
}
