import type { PlayerData, PlayerStep } from '../data';
import type { Attempt } from '../state';
import { el, icon, renderWorkBlock } from './dom';

export interface MistakeStepCallbacks {
  onTypeAttempt: (stepIndex: number, text: string) => void;
  onReveal: (stepIndex: number) => void;
  onSelfRate: (stepIndex: number, rating: 'got-it' | 'not-yet') => void;
}

export function renderMistakeStep(
  step: PlayerStep,
  stepIndex: number,
  attempt: Attempt,
  data: PlayerData,
  callbacks: MistakeStepCallbacks,
): HTMLElement {
  const badge = el('span', { className: 'fader-step-badge fader-badge-mistake' }, icon('ff-rung-mistake', 16), 'Find the mistake');
  const heading = el('h2', { className: 'fader-step-heading', tabindex: '-1' }, step.title);
  const flawedSection = el(
    'div',
    { className: 'fader-flawed-box' },
    el('p', { className: 'fader-sublabel' }, 'Flawed step'),
    renderWorkBlock(step.wrong ?? '', data.subject, 'fader-flawed-work'),
  );

  const inputId = `fader-mistake-${stepIndex}`;
  const helperId = `fader-mistake-helper-${stepIndex}`;
  const requiresAttempt = data.settings.revealMode === 'after-attempt';
  const isEmpty = attempt.text.trim() === '';

  const label = el('label', { for: inputId, className: 'fader-label' }, 'What is wrong with this step?');
  const textarea = el('textarea', {
    id: inputId,
    className: 'fader-textarea',
    rows: 3,
    'aria-describedby': requiresAttempt && isEmpty ? helperId : undefined,
  });
  textarea.value = attempt.text;

  const checkBtn = el(
    'button',
    {
      type: 'button',
      className: 'fader-btn fader-btn-primary',
      'data-focus-id': 'check',
      disabled: requiresAttempt && isEmpty,
    },
    icon('ff-check-answer', 17),
    'Check',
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
      checkBtn.disabled = empty;
      helperText.hidden = !empty;
      if (empty) textarea.setAttribute('aria-describedby', helperId);
      else textarea.removeAttribute('aria-describedby');
    }
  });

  checkBtn.addEventListener('click', () => callbacks.onReveal(stepIndex));

  const actions = el('div', { className: 'fader-actions' }, checkBtn, helperText);
  const children: (Node | null)[] = [badge, heading, flawedSection, label, textarea, actions];

  if (attempt.revealed) {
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

    const revealBox = el(
      'div',
      { className: 'fader-reveal-box' },
      el('h3', { className: 'fader-reveal-heading' }, 'Corrected step'),
      renderWorkBlock(step.work, data.subject),
      step.wrongWhy
        ? el('p', { className: 'fader-why' }, el('strong', undefined, 'What was wrong: '), step.wrongWhy)
        : null,
      el('p', { className: 'fader-rate-prompt' }, 'How did you do?'),
      el('div', { className: 'fader-actions' }, gotItBtn, notYetBtn),
    );
    children.push(revealBox);
  }

  return el('article', { className: 'fader-step-card fader-step-mistake' }, ...children);
}
