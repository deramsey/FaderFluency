import type { PacingOffer } from '../state';
import { el, icon } from './dom';

export interface OfferCallbacks {
  onAccept: () => void;
  onDismiss: () => void;
}

export function offerText(direction: PacingOffer['direction']): string {
  return direction === 'up' ? 'You have got two in a row. Try less support?' : 'That was tricky. Want more support?';
}

export function renderOffer(offer: PacingOffer | null, callbacks: OfferCallbacks): HTMLElement {
  const region = el('div', {
    className: offer ? 'fader-offer' : 'fader-offer fader-offer-empty',
    role: 'status',
  });
  if (!offer) return region;

  const text = offerText(offer.direction);

  const acceptLabel = offer.direction === 'up' ? 'Yes, try it' : 'Yes, show more';

  const acceptBtn = el('button', { type: 'button', className: 'fader-btn fader-btn-primary', 'data-focus-id': 'offer-accept' }, acceptLabel);
  acceptBtn.addEventListener('click', callbacks.onAccept);

  const dismissBtn = el(
    'button',
    { type: 'button', className: 'fader-btn fader-btn-secondary', 'data-focus-id': 'offer-dismiss' },
    icon('ff-dismiss', 16),
    'No thanks',
  );
  dismissBtn.addEventListener('click', callbacks.onDismiss);

  region.append(
    el('p', { className: 'fader-offer-text' }, icon(offer.direction === 'up' ? 'ff-support-less' : 'ff-support-more', 19), text),
    el('div', { className: 'fader-actions' }, acceptBtn, dismissBtn),
  );
  return region;
}
