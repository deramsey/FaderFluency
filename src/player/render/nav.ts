import type { PlayerData } from '../data';
import type { PlayerState } from '../state';
import { el, icon } from './dom';

export interface NavCallbacks {
  onBack: () => void;
  onNext: () => void;
}

export function renderNav(state: PlayerState, data: PlayerData, callbacks: NavCallbacks): HTMLElement {
  const rung = data.rungs[state.rung];
  const nav = el('nav', { className: 'fader-nav', 'aria-label': 'Lesson navigation' });
  if (!rung || rung.kind === 'order') {
    nav.hidden = true;
    return nav;
  }

  const backBtn = el(
    'button',
    {
      type: 'button',
      className: 'fader-btn fader-btn-secondary',
      disabled: state.position <= 0,
    },
    icon('ff-back', 18),
    'Back',
  );
  backBtn.addEventListener('click', callbacks.onBack);

  const nextBtn = el(
    'button',
    {
      type: 'button',
      className: 'fader-btn fader-btn-primary',
      disabled: state.position >= rung.steps.length - 1,
    },
    'Next',
    icon('ff-next', 18),
  );
  nextBtn.addEventListener('click', callbacks.onNext);

  nav.append(backBtn, nextBtn);
  return nav;
}
