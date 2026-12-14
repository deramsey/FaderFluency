import { buildRungs, validateLesson } from '../core';
import type { Lesson, Rung } from '../core';
import { escapeHtml, looksLikeCode } from '../player/static';
import { PLAYER_FAVICON_URI, PRINT_MARK_SVG, PRINT_STYLES_CSS } from './generated/player-assets';
import type { ExportArtifact, PrintableExportOptions } from './index';
import { slugifyFilename } from './filename';

function validate(lesson: Lesson): void {
  const errors = validateLesson(lesson).filter((i) => i.severity === 'error');
  if (errors.length) throw new Error(`Fix the lesson before exporting:\n${errors.map((i) => i.message).join('\n')}`);
}

function header(lesson: Lesson, rung: Rung, lang: string): string {
  return `<section class="print-rung" lang="${escapeHtml(lang)}">
  <header><div class="print-title-row">${PRINT_MARK_SVG}<div><h1>${escapeHtml(lesson.title)}</h1><p><strong>${escapeHtml(rung.label)}</strong></p></div></div>
  <div class="print-meta"><span>Name: ____________________</span><span>Date: ____________________</span></div></header>
  <section aria-label="Problem"><h2>Problem</h2><p>${escapeHtml(lesson.problem)}</p></section>`;
}

function shownStep(lesson: Lesson, stepIndex: number, includeExplain: boolean): string {
  const step = lesson.steps[stepIndex];
  if (!step) return '';
  const work = looksLikeCode(step.work, lesson.subject)
    ? `<pre class="print-work"><code>${escapeHtml(step.work)}</code></pre>`
    : `<p class="print-work">${escapeHtml(step.work)}</p>`;
  let why = '';
  if (step.explain) {
    if (includeExplain) {
      why = `<p><strong>Explain:</strong> ${escapeHtml(step.explain)}</p><div class="response-box medium" aria-label="Your explanation"></div>`;
    }
  } else if (step.why) {
    why = `<p><strong>Why:</strong> ${escapeHtml(step.why)}</p>`;
  }
  return `<section class="print-step"><h2>${escapeHtml(step.title)}</h2>${work}${why}</section>`;
}

function sizeClass(work: string): string {
  const lines = work.split('\n').length;
  if (lines > 6 || looksLikeCode(work)) return 'code';
  if (lines > 2) return 'medium';
  return 'compact';
}

export function exportPrintableHtml(lesson: Lesson, options: PrintableExportOptions = {}): ExportArtifact {
  validate(lesson);
  const rungs = buildRungs(lesson);
  const requestedStart = options.startRung ?? 0;
  const startRung = Number.isInteger(requestedStart) ? Math.min(Math.max(requestedStart, 0), rungs.length - 1) : 0;
  const indices = options.rungIndices
    ?? rungs.slice(startRung).map((rung) => rung.index);
  const lang = options.lang ?? 'en';
  const includeHints = options.includeHints !== false;
  const includeExplain = options.includeExplainPrompts !== false;
  const pages = indices.filter((i) => rungs[i]).map((i) => {
    const rung = rungs[i] as Rung;
    let body = header(lesson, rung, lang);
    if (rung.kind === 'worked') {
      body += rung.steps.map((rs) => shownStep(lesson, rs.stepIndex, includeExplain)).join('');
    } else if (rung.kind === 'fade') {
      body += rung.steps.map((rs) => {
        const step = lesson.steps[rs.stepIndex];
        if (!step) return '';
        if (rs.mode === 'shown') return shownStep(lesson, rs.stepIndex, includeExplain);
        const hint = includeHints && step.hint ? `<p><strong>Hint:</strong> ${escapeHtml(step.hint)}</p>` : '';
        return `<section class="print-step"><h2>${escapeHtml(step.title)}</h2>${hint}<div class="response-box ${sizeClass(step.work)}" aria-label="Your answer"></div></section>`;
      }).join('');
    } else if (rung.kind === 'mistake') {
      body += rung.steps.map((rs) => {
        const step = lesson.steps[rs.stepIndex];
        if (!step) return '';
        if (rs.mode !== 'flawed') return shownStep(lesson, rs.stepIndex, includeExplain);
        return `<section class="print-step"><span class="mistake-badge">Find the mistake</span><h2>${escapeHtml(step.title)}</h2><div class="flawed-work">${escapeHtml(step.wrong ?? '')}</div><p>What is wrong with this step, and how should it be fixed?</p><div class="response-box medium"></div></section>`;
      }).join('');
    } else {
      body += '<p><strong>Number the steps from 1 to N in the correct order.</strong></p>';
      body += rung.steps.map((rs) => {
        const step = lesson.steps[rs.stepIndex];
        if (!step) return '';
        const work = looksLikeCode(step.work, lesson.subject)
          ? `<pre class="print-work"><code>${escapeHtml(step.work)}</code></pre>`
          : `<p class="print-work">${escapeHtml(step.work)}</p>`;
        return `<section class="order-item"><div class="number-box" aria-label="Step number"></div><div><strong>${escapeHtml(step.title)}</strong>${work}</div></section>`;
      }).join('');
    }
    return body + '</section>';
  }).join('\n');
  const html = `<!doctype html><html lang="${escapeHtml(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" type="image/svg+xml" href="${PLAYER_FAVICON_URI}"><title>${escapeHtml(lesson.title)} - Printable worksheets</title><style>${PRINT_STYLES_CSS}</style></head><body><div class="print-toolbar"><span class="print-toolbar-brand">${PRINT_MARK_SVG}<strong>Fader Fluency</strong></span><button type="button" onclick="window.print()">Print / Save as PDF</button><span>${pages ? `${indices.length} rung worksheets` : 'No rungs'}</span></div>${pages}</body></html>`;
  const content = html;
  return { filename: slugifyFilename(lesson.title, '-printable.html'), mimeType: 'text/html;charset=utf-8', content, bytes: new TextEncoder().encode(content).byteLength };
}
