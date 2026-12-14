import { createPreviewFrame, extractFixture, resetFrame } from '../../check';
import type { SandboxCode } from '../../check';
import type { PlayerData } from '../data';
import type { PlayerState } from '../state';
import { el, icon } from './dom';

const HTML_START_RE = /^<!doctype\b|^<[a-zA-Z][\w-]*[\s>/]/;

export function isHtmlLesson(data: PlayerData): boolean {
  return data.steps.some((s) => HTML_START_RE.test(s.work.trim()));
}

export function extractLessonFixture(data: PlayerData, stepIndex?: number): string {
  if (stepIndex !== undefined) {
    const check = data.steps[stepIndex]?.check;
    if (check?.kind === 'test') {
      const name = check.values[0];
      const body = name ? data.tests[name] : undefined;
      if (body) {
        const { fixtureHtml } = extractFixture(body);
        if (fixtureHtml) return fixtureHtml;
      }
    }
  }
  for (const body of Object.values(data.tests)) {
    const { fixtureHtml } = extractFixture(body);
    if (fixtureHtml) return fixtureHtml;
  }
  return '';
}

function stepTextForState(state: PlayerState, data: PlayerData, idx: number): string {
  const rung = data.rungs[state.rung];
  const rungStep = rung?.steps.find((rs) => rs.stepIndex === idx);
  if (rungStep?.mode === 'student') {
    return state.attempts[idx]?.text ?? '';
  }
  return data.steps[idx]?.work ?? '';
}

export function assembleStudentCode(state: PlayerState, data: PlayerData, stepIndex?: number): SandboxCode {
  const combined = data.steps
    .map((_, i) => stepTextForState(state, data, i))
    .filter((s) => s.length > 0)
    .join('\n');

  if (isHtmlLesson(data)) {
    return { html: combined };
  }
  const fixtureHtml = extractLessonFixture(data, stepIndex);
  return { html: fixtureHtml || undefined, js: combined };
}

export function assembleTargetCode(data: PlayerData, stepIndex?: number): SandboxCode {
  const combined = data.steps.map((s) => s.work).join('\n');
  if (isHtmlLesson(data)) {
    return { html: combined };
  }
  const fixtureHtml = extractLessonFixture(data, stepIndex);
  return { html: fixtureHtml || undefined, js: combined };
}

export function assembleSandboxBase(state: PlayerState, data: PlayerData, stepIndex: number): SandboxCode {
  const before = data.steps
    .slice(0, stepIndex)
    .map((_, i) => stepTextForState(state, data, i))
    .filter((s) => s.length > 0)
    .join('\n');

  if (isHtmlLesson(data)) {
    return { html: before || undefined };
  }
  const fixtureHtml = extractLessonFixture(data, stepIndex);
  return {
    html: fixtureHtml || undefined,
    js: before || undefined,
  };
}

export interface WebWorkspaceElements {
  root: HTMLElement;
  codePreviewEl: HTMLElement;
  liveFrame: HTMLIFrameElement;
  targetFrame: HTMLIFrameElement;
  updateLive: (code: SandboxCode, rawDisplay: string) => void;
  resetLive: (code: SandboxCode, rawDisplay: string) => void;
}

export function createWebWorkspace(
  state: PlayerState,
  data: PlayerData,
  stepIndex?: number,
): WebWorkspaceElements {
  const studentCode = assembleStudentCode(state, data, stepIndex);
  const targetCode = assembleTargetCode(data, stepIndex);
  const rawDisplay = studentCode.html && isHtmlLesson(data) ? studentCode.html : (studentCode.js ?? '');

  const codePreviewEl = el('code', undefined, rawDisplay || '// Your code will appear here');
  const yourCodeCol = el(
    'section',
    { className: 'fader-web-col', 'aria-label': 'Your code' },
    el('h3', { className: 'fader-web-heading' }, icon('ff-answer-code', 17), 'Your code'),
    el('pre', { className: 'fader-code fader-web-code', tabindex: '0' }, codePreviewEl),
  );

  let liveFrame = createPreviewFrame(studentCode, 'Live preview');
  liveFrame.className = 'fader-preview-frame';
  const liveContainer = el('div', { className: 'fader-frame-wrap' }, liveFrame);
  const liveCol = el(
    'section',
    { className: 'fader-web-col', 'aria-label': 'Live preview' },
    el('h3', { className: 'fader-web-heading' }, icon('ff-compare-preview', 17), 'Live preview'),
    liveContainer,
  );

  const targetFrame = createPreviewFrame(targetCode, 'Target result');
  targetFrame.className = 'fader-preview-frame';
  const targetCol = el(
    'section',
    { className: 'fader-web-col', 'aria-label': 'Target result' },
    el('h3', { className: 'fader-web-heading' }, icon('ff-target-result', 17), 'Target result'),
    el('div', { className: 'fader-frame-wrap' }, targetFrame),
  );

  const root = el(
    'section',
    { className: 'fader-web-workspace', 'aria-label': 'Web preview workspace' },
    yourCodeCol,
    liveCol,
    targetCol,
  );

  const elements: WebWorkspaceElements = {
    root,
    codePreviewEl,
    liveFrame,
    targetFrame,
    updateLive(code: SandboxCode, display: string) {
      codePreviewEl.textContent = display || '// Your code will appear here';
      liveFrame = resetFrame(liveFrame, code);
      elements.liveFrame = liveFrame;
    },
    resetLive(code: SandboxCode, display: string) {
      codePreviewEl.textContent = display || '// Your code will appear here';
      liveFrame = resetFrame(liveFrame, code);
      elements.liveFrame = liveFrame;
    },
  };

  return elements;
}
