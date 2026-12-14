import type { PlayerData, PlayerStep } from '../data';
import type { Attempt } from '../state';
import { el, icon, renderWorkBlock } from './dom';

const CHECK_ICON: Record<string, string> = {
  answer: 'ff-answer-text',
  math: 'ff-answer-math',
  keywords: 'ff-answer-keywords',
  pattern: 'ff-answer-pattern',
  test: 'ff-answer-code',
};

export interface StudentStepCallbacks {
  onTypeAttempt: (stepIndex: number, text: string) => void;
  onOpenHint: (stepIndex: number) => void;
  onCheck: (stepIndex: number) => void;
  onReveal: (stepIndex: number) => void;
  onSelfRate: (stepIndex: number, rating: 'got-it' | 'not-yet') => void;
  onRunPreview: (stepIndex: number) => void;
  onResetPreview: (stepIndex: number) => void;
}

export function renderStudentStep(
  step: PlayerStep,
  stepIndex: number,
  attempt: Attempt,
  data: PlayerData,
  callbacks: StudentStepCallbacks,
  checking: boolean,
): HTMLElement {
  const badge = el('span', { className: 'fader-step-badge fader-badge-student' }, icon('ff-step-your-turn', 16), 'Your turn');
  const heading = el('h2', { className: 'fader-step-heading', tabindex: '-1' }, step.title);

  const kind = step.check?.kind;
  const inputId = `fader-attempt-${stepIndex}`;
  const helperId = `fader-helper-${stepIndex}`;
  const feedbackId = `fader-feedback-${stepIndex}`;

  const isCode = kind === 'test';
  const isCompact = kind === 'answer' || kind === 'math';
  const rows = isCode ? 6 : isCompact ? 2 : 4;
  const labelText = isCode ? 'Your code' : 'Your turn';

  const requiresAttempt = data.settings.revealMode === 'after-attempt';
  const isEmpty = attempt.text.trim() === '';

  const describedBy: string[] = [];
  if (requiresAttempt && isEmpty) describedBy.push(helperId);
  if (attempt.result) describedBy.push(feedbackId);

  const checkIconId = kind ? (CHECK_ICON[kind] ?? 'ff-answer-self-check') : 'ff-answer-self-check';
  const label = el('label', { for: inputId, className: 'fader-label' }, icon(checkIconId, 17), labelText);
  const textarea = el('textarea', {
    id: inputId,
    className: isCode
      ? 'fader-textarea fader-textarea-code'
      : isCompact
        ? 'fader-textarea fader-textarea-compact'
        : 'fader-textarea',
    rows,
    spellcheck: isCode ? 'false' : undefined,
    'aria-describedby': describedBy.length > 0 ? describedBy.join(' ') : undefined,
  });
  textarea.value = attempt.text;

  const checkLabel = step.check ? 'Check' : 'Check my work';
  const checkBtn = el(
    'button',
    {
      type: 'button',
      className: 'fader-btn fader-btn-primary',
      'data-focus-id': 'check',
      disabled: checking || (requiresAttempt && isEmpty),
    },
    icon(step.check ? 'ff-check-answer' : 'ff-reveal-answer', 17),
    checking ? 'Checking...' : checkLabel,
  );

  const helperText = el(
    'span',
    {
      id: helperId,
      className: 'fader-helper-text',
      hidden: !(requiresAttempt && isEmpty),
    },
    'Write an attempt first',
  );

  textarea.addEventListener('input', () => {
    callbacks.onTypeAttempt(stepIndex, textarea.value);
    if (requiresAttempt) {
      const empty = textarea.value.trim() === '';
      checkBtn.disabled = checking || empty;
      helperText.hidden = !empty;
      const ids: string[] = [];
      if (empty) ids.push(helperId);
      if (attempt.result) ids.push(feedbackId);
      if (ids.length > 0) textarea.setAttribute('aria-describedby', ids.join(' '));
      else textarea.removeAttribute('aria-describedby');
    }
  });

  if (step.check) {
    checkBtn.addEventListener('click', () => callbacks.onCheck(stepIndex));
  } else {
    checkBtn.addEventListener('click', () => callbacks.onReveal(stepIndex));
  }

  const actionItems: (Node | null)[] = [checkBtn];

  if (isCode) {
    const runBtn = el('button', { type: 'button', className: 'fader-btn fader-btn-secondary', 'data-focus-id': 'run' }, icon('ff-run-code', 17), 'Run');
    runBtn.addEventListener('click', () => callbacks.onRunPreview(stepIndex));
    const resetBtn = el('button', { type: 'button', className: 'fader-btn fader-btn-secondary', 'data-focus-id': 'reset' }, icon('ff-start-over', 17), 'Reset');
    resetBtn.addEventListener('click', () => callbacks.onResetPreview(stepIndex));
    actionItems.push(runBtn, resetBtn);
  }

  if (step.hint && data.settings.hintsEnabled) {
    const hintBtn = el(
      'button',
      {
        type: 'button',
        className: 'fader-btn fader-btn-secondary',
        'data-focus-id': 'hint',
        'aria-expanded': attempt.hintOpened ? 'true' : 'false',
      },
      icon('ff-hint', 17),
      attempt.hintOpened ? 'Hint shown' : 'Hint',
    );
    if (attempt.hintOpened) {
      hintBtn.disabled = true;
    } else {
      hintBtn.addEventListener('click', () => callbacks.onOpenHint(stepIndex));
    }
    actionItems.push(hintBtn);
  }

  actionItems.push(helperText);
  const actions = el('div', { className: 'fader-actions' }, ...actionItems);

  const children: (Node | null)[] = [badge, heading, label, textarea, actions];

  if (step.hint && data.settings.hintsEnabled && attempt.hintOpened) {
    children.push(
      el('div', { className: 'fader-hint', tabindex: '-1' }, icon('ff-hint', 16), el('strong', undefined, 'Hint: '), step.hint),
    );
  }

  if (attempt.result) {
    const statusClass =
      attempt.result.status === 'pass'
        ? 'fader-feedback fader-feedback-pass'
        : attempt.result.status === 'error'
          ? 'fader-feedback fader-feedback-error'
          : 'fader-feedback fader-feedback-fail';

    const prefix =
      attempt.result.status === 'pass'
        ? attempt.result.message.startsWith('Correct')
          ? ''
          : 'Correct. '
        : attempt.result.status === 'error'
          ? 'Check unavailable: '
          : attempt.result.message.startsWith('Not quite')
            ? ''
            : 'Not quite. ';

    const feedbackIconId =
      attempt.result.status === 'pass'
        ? 'ff-correct'
        : attempt.result.status === 'error'
          ? 'ff-validation'
          : 'ff-try-again';

    const feedbackNodes: (Node | null)[] = [
      el('p', { className: 'fader-feedback-msg' }, icon(feedbackIconId, 18), `${prefix}${attempt.result.message}`),
    ];

    const output = attempt.result.detail?.output;
    if (Array.isArray(output) && output.length > 0) {
      feedbackNodes.push(
        el(
          'div',
          { className: 'fader-console-output' },
          el('strong', undefined, 'Console output:'),
          el('pre', { className: 'fader-code' }, el('code', undefined, output.map(String).join('\n'))),
        ),
      );
    }

    if (attempt.result.status === 'error' && !attempt.revealed) {
      const fallbackBtn = el(
        'button',
        { type: 'button', className: 'fader-btn fader-btn-secondary', 'data-focus-id': 'check-my-work' },
        'Check my work',
      );
      fallbackBtn.addEventListener('click', () => callbacks.onReveal(stepIndex));
      feedbackNodes.push(el('div', { className: 'fader-actions' }, fallbackBtn));
    }

    children.push(el('div', { id: feedbackId, className: statusClass }, ...feedbackNodes));
  }

  // Show original step after pass, or after Check my work / error fallback reveal.
  if (attempt.revealed) {
    const passed = attempt.result?.status === 'pass';
    const revealNodes: (Node | null)[] = [
      el('h3', { className: 'fader-reveal-heading' }, passed ? 'Original step (for comparison)' : 'Compare with the original step'),
    ];

    if (!passed) {
      revealNodes.push(
        el(
          'div',
          { className: 'fader-compare-grid' },
          el(
            'div',
            { className: 'fader-compare-col' },
            el('p', { className: 'fader-sublabel' }, 'Your attempt'),
            renderWorkBlock(attempt.text || '(No attempt entered)', data.subject),
          ),
          el(
            'div',
            { className: 'fader-compare-col' },
            el('p', { className: 'fader-sublabel' }, 'Original step'),
            renderWorkBlock(step.work, data.subject),
          ),
        ),
      );
    } else {
      revealNodes.push(renderWorkBlock(step.work, data.subject));
    }

    if (step.why) {
      revealNodes.push(el('p', { className: 'fader-why' }, el('strong', undefined, 'Why: '), step.why));
    }

    // Self-rating buttons for unchecked steps or error-fallback reveals.
    if (!step.check || attempt.result?.status === 'error') {
      const gotItBtn = el(
        'button',
        {
          type: 'button',
          className: `fader-btn ${attempt.selfRating === 'got-it' ? 'fader-btn-selected' : 'fader-btn-secondary'}`,
          'data-focus-id': 'got-it',
          'aria-pressed': attempt.selfRating === 'got-it' ? 'true' : 'false',
        },
        'I got it',
      );
      const notYetBtn = el(
        'button',
        {
          type: 'button',
          className: `fader-btn ${attempt.selfRating === 'not-yet' ? 'fader-btn-selected' : 'fader-btn-secondary'}`,
          'data-focus-id': 'not-yet',
          'aria-pressed': attempt.selfRating === 'not-yet' ? 'true' : 'false',
        },
        'Not yet',
      );
      gotItBtn.addEventListener('click', () => callbacks.onSelfRate(stepIndex, 'got-it'));
      notYetBtn.addEventListener('click', () => callbacks.onSelfRate(stepIndex, 'not-yet'));

      revealNodes.push(
        el('p', { className: 'fader-rate-prompt' }, 'How did you do?'),
        el('div', { className: 'fader-actions' }, gotItBtn, notYetBtn),
      );
    }

    children.push(el('div', { className: 'fader-reveal-box' }, ...revealNodes));
  }

  return el('article', { className: 'fader-step-card fader-step-student' }, ...children);
}
