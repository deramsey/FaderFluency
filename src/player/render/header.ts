import type { PlayerData } from '../data';
import { isComplete } from '../state';
import type { PlayerState } from '../state';
import { el, icon } from './dom';

export interface HeaderElements {
  root: HTMLElement;
  rungSelect: HTMLSelectElement;
  progressEl: HTMLElement;
  completeEl: HTMLElement;
}

export interface HeaderCallbacks {
  onStartOver: () => void;
  onChangeRung: (rungIndex: number) => void;
}

export function createHeader(data: PlayerData, callbacks: HeaderCallbacks): HeaderElements {
  const startOverBtn = el(
    'button',
    { type: 'button', className: 'fader-btn fader-btn-secondary', 'data-action': 'start-over' },
    icon('ff-start-over', 18),
    'Start over',
  );
  startOverBtn.addEventListener('click', callbacks.onStartOver);

  const titleGroup = el(
    'div',
    { className: 'fader-title-group' },
    el(
      'div',
      { className: 'fader-title-row' },
      icon('ff-brand-mark', 28, 'fader-brand-mark'),
      el('h1', { className: 'fader-title' }, data.title),
    ),
    data.subject ? el('p', { className: 'fader-subject' }, data.subject) : null,
  );

  const topBar = el('header', { className: 'fader-header' }, titleGroup, startOverBtn);

  const problemSection = el(
    'section',
    { className: 'fader-problem', 'aria-label': 'Problem statement' },
    el('p', { className: 'fader-problem-text' }, data.problem),
  );

  const rungSelect = el('select', {
    id: 'fader-support-level',
    className: 'fader-select',
  });
  for (const rung of data.rungs) {
    const opt = el('option', { value: String(rung.index) }, rung.label);
    rungSelect.append(opt);
  }
  rungSelect.addEventListener('change', () => {
    callbacks.onChangeRung(Number(rungSelect.value));
  });

  const supportControl = el(
    'div',
    { className: 'fader-support-bar' },
    el(
      'label',
      { for: 'fader-support-level', className: 'fader-support-label' },
      icon('ff-support-level', 18),
      'Support level',
    ),
    rungSelect,
  );

  const progressEl = el('p', { className: 'fader-progress', 'data-testid': 'progress-line' });
  const completeEl = el(
    'p',
    { className: 'fader-complete', hidden: true },
    icon('ff-lesson-complete', 18),
    'You have been through every step.',
  );

  const statusRow = el('div', { className: 'fader-status-row' }, progressEl, completeEl);
  const root = el('div', { className: 'fader-chrome' }, topBar, problemSection, supportControl, statusRow);

  return { root, rungSelect, progressEl, completeEl };
}

export function updateHeader(header: HeaderElements, state: PlayerState, data: PlayerData): void {
  if (header.rungSelect.value !== String(state.rung)) {
    header.rungSelect.value = String(state.rung);
  }
  const rung = data.rungs[state.rung];
  const progressText =
    rung?.kind === 'order'
      ? 'Reorder the steps'
      : `Step ${state.position + 1} of ${rung ? rung.steps.length : data.steps.length}`;
  header.progressEl.replaceChildren(icon('ff-progress', 18), document.createTextNode(progressText));
  header.completeEl.hidden = !isComplete(state, data);
}
