import type { PlayerData } from '../data';
import { currentOrderForRung } from '../state';
import type { PlayerState } from '../state';
import { el, icon, renderWorkBlock } from './dom';

export interface OrderRungCallbacks {
  onReorder: (rungIndex: number, nextOrder: number[], movedTitle: string, newPos: number, total: number, focusKey: string) => void;
  onCheckOrder: (rungIndex: number) => void;
  onRevealOrder: (rungIndex: number) => void;
}

export function renderOrderRung(
  state: PlayerState,
  data: PlayerData,
  callbacks: OrderRungCallbacks,
): HTMLElement {
  const rungIndex = state.rung;
  const order = currentOrderForRung(state, data, rungIndex);
  const total = order.length;

  const badge = el('span', { className: 'fader-step-badge fader-badge-order' }, icon('ff-rung-order', 16), 'Reorder');
  const heading = el('h2', { className: 'fader-step-heading', tabindex: '-1' }, 'Put the steps in order');
  const instructions = el(
    'p',
    { className: 'fader-instructions' },
    'Use the Move up and Move down buttons to arrange the steps from first to last.',
  );

  const list = el('ol', { className: 'fader-order-list' });
  let dragFrom: number | null = null;

  order.forEach((stepIdx, pos) => {
    const step = data.steps[stepIdx];
    if (!step) return;

    const upBtn = el(
      'button',
      {
        type: 'button',
        className: 'fader-btn fader-btn-small fader-btn-secondary',
        'aria-label': `Move up: ${step.title}`,
        'data-order-focus': `up-${stepIdx}`,
        disabled: pos === 0,
      },
      icon('ff-move-up', 16),
      'Move up',
    );
    const downBtn = el(
      'button',
      {
        type: 'button',
        className: 'fader-btn fader-btn-small fader-btn-secondary',
        'aria-label': `Move down: ${step.title}`,
        'data-order-focus': `down-${stepIdx}`,
        disabled: pos === total - 1,
      },
      icon('ff-move-down', 16),
      'Move down',
    );

    upBtn.addEventListener('click', () => {
      if (pos === 0) return;
      const next = order.slice();
      const tmp = next[pos - 1] as number;
      next[pos - 1] = next[pos] as number;
      next[pos] = tmp;
      callbacks.onReorder(rungIndex, next, step.title, pos, total, pos - 1 === 0 ? `down-${stepIdx}` : `up-${stepIdx}`);
    });

    downBtn.addEventListener('click', () => {
      if (pos >= total - 1) return;
      const next = order.slice();
      const tmp = next[pos + 1] as number;
      next[pos + 1] = next[pos] as number;
      next[pos] = tmp;
      callbacks.onReorder(rungIndex, next, step.title, pos + 2, total, pos + 1 === total - 1 ? `up-${stepIdx}` : `down-${stepIdx}`);
    });

    const item = el(
      'li',
      { className: 'fader-order-item', draggable: 'true', 'data-step-index': String(stepIdx) },
      el(
        'div',
        { className: 'fader-order-content' },
        el('div', { className: 'fader-order-title' }, icon('ff-drag-handle', 16, 'fader-drag-icon'), `${pos + 1}. ${step.title}`),
        renderWorkBlock(step.work, data.subject, 'fader-order-work'),
      ),
      el('div', { className: 'fader-order-controls' }, upBtn, downBtn),
    );

    // Optional drag-and-drop enhancement (buttons remain primary and fully accessible).
    item.addEventListener('dragstart', () => {
      dragFrom = pos;
    });
    item.addEventListener('dragover', (e) => {
      e.preventDefault();
    });
    item.addEventListener('drop', (e) => {
      e.preventDefault();
      if (dragFrom === null || dragFrom === pos) return;
      const next = order.slice();
      const [moved] = next.splice(dragFrom, 1);
      if (moved === undefined) return;
      next.splice(pos, 0, moved);
      const movedStep = data.steps[moved];
      dragFrom = null;
      callbacks.onReorder(rungIndex, next, movedStep?.title ?? 'Step', pos + 1, total, `up-${moved}`);
    });

    list.append(item);
  });

  const checkBtn = el(
    'button',
    { type: 'button', className: 'fader-btn fader-btn-primary', 'data-focus-id': 'check-order' },
    icon('ff-check-answer', 17),
    'Check order',
  );
  checkBtn.addEventListener('click', () => callbacks.onCheckOrder(rungIndex));

  const actions = el('div', { className: 'fader-actions' }, checkBtn);
  const children: (Node | null)[] = [badge, heading, instructions, list, actions];

  const checkState = state.orderChecked[rungIndex];
  if (checkState) {
    const feedbackClass = checkState.correct ? 'fader-feedback fader-feedback-pass' : 'fader-feedback fader-feedback-fail';
    const message = checkState.correct
      ? `Correct. All ${checkState.total} steps are in the right order.`
      : `Not quite. ${checkState.rightCount} of ${checkState.total} steps are in the right place.`;

    const feedback = el(
      'div',
      { className: feedbackClass },
      el('p', { className: 'fader-feedback-msg' }, icon(checkState.correct ? 'ff-correct' : 'ff-try-again', 18), message),
    );

    if (!checkState.correct && !checkState.revealed) {
      const revealBtn = el(
        'button',
        { type: 'button', className: 'fader-btn fader-btn-secondary', 'data-focus-id': 'reveal-order' },
        'Show correct order',
      );
      revealBtn.addEventListener('click', () => callbacks.onRevealOrder(rungIndex));
      feedback.append(revealBtn);
    }

    children.push(feedback);

    if (checkState.revealed) {
      const correctList = el('ol', { className: 'fader-correct-order' });
      data.steps.forEach((s) => {
        correctList.append(el('li', undefined, el('strong', undefined, s.title), renderWorkBlock(s.work, data.subject)));
      });
      children.push(
        el('div', { className: 'fader-reveal-box', tabindex: '-1', 'data-focus-after': 'reveal-order' }, el('h3', { className: 'fader-reveal-heading' }, 'Correct order'), correctList),
      );
    }
  }

  return el('article', { className: 'fader-step-card fader-step-order' }, ...children);
}
