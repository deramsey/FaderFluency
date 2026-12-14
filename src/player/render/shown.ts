import type { PlayerData, PlayerStep } from '../data';
import type { Attempt } from '../state';
import { el, icon, renderWorkBlock } from './dom';

export interface ShownStepCallbacks {
  onTypeExplanation: (stepIndex: number, text: string) => void;
  onRevealExplanation: (stepIndex: number) => void;
}

export function renderShownStep(
  step: PlayerStep,
  stepIndex: number,
  attempt: Attempt,
  data: PlayerData,
  callbacks: ShownStepCallbacks,
): HTMLElement {
  const badge = el('span', { className: 'fader-step-badge fader-badge-shown' }, icon('ff-step-shown', 16), 'Worked step');
  const heading = el('h2', { className: 'fader-step-heading', tabindex: '-1' }, step.title);
  const workEl = renderWorkBlock(step.work, data.subject);

  const children: (Node | null)[] = [badge, heading, workEl];

  // If the step has a self-explanation prompt, `why` serves as the model answer
  // revealed on demand; otherwise show `why` directly below the work.
  if (step.why && !step.explain) {
    children.push(
      el('p', { className: 'fader-why' }, icon('ff-why', 16), el('strong', undefined, 'Why: '), step.why),
    );
  }

  if (step.explain) {
    const inputId = `fader-explain-${stepIndex}`;
    const promptId = `fader-explain-prompt-${stepIndex}`;
    const label = el(
      'label',
      { for: inputId, className: 'fader-label' },
      icon('ff-self-explain', 17),
      'Why does this step work?',
    );
    const prompt = el('p', { id: promptId, className: 'fader-explain-prompt' }, step.explain);
    const textarea = el('textarea', {
      id: inputId,
      className: 'fader-textarea',
      rows: 3,
      'aria-describedby': promptId,
    });
    textarea.value = attempt.explanation ?? '';
    textarea.addEventListener('input', () => {
      callbacks.onTypeExplanation(stepIndex, textarea.value);
    });

    const explainBox = el('div', { className: 'fader-explain' }, label, prompt, textarea);

    if (step.why) {
      const btn = el(
        'button',
        {
          type: 'button',
          className: 'fader-btn fader-btn-secondary',
          'data-focus-id': 'reveal-explanation',
          'aria-expanded': attempt.explanationRevealed ? 'true' : 'false',
        },
        icon('ff-reveal-answer', 17),
        attempt.explanationRevealed ? 'Model answer shown' : 'Show model answer',
      );
      if (attempt.explanationRevealed) {
        btn.disabled = true;
      } else {
        btn.addEventListener('click', () => callbacks.onRevealExplanation(stepIndex));
      }
      explainBox.append(el('div', { className: 'fader-actions' }, btn));

      if (attempt.explanationRevealed) {
        explainBox.append(
          el(
            'div',
            { className: 'fader-model-answer', tabindex: '-1', 'data-focus-after': 'reveal-explanation' },
            el('strong', undefined, 'Model answer: '),
            step.why,
          ),
        );
      }
    }

    children.push(explainBox);
  }

  return el('article', { className: 'fader-step-card fader-step-shown' }, ...children);
}
