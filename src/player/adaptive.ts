import type { PlayerData } from './data';
import type { PacingOffer, PlayerState } from './state';

export interface PacingEvent {
  stepIndex: number;
  correct: boolean;
}

/**
 * Pure adaptive pacing rule:
 * - Two consecutive correct results -> offer to move up one rung (less support).
 * - Two consecutive misses -> offer to move down one rung (more support).
 * - Only moves among `worked` and `fade` rungs (skips `mistake` and `order`).
 * - Repeated results on the same step in a row count once.
 * - After a dismissal, suppresses offers until at least two further results occur.
 */
export function updatePacing(state: PlayerState, event: PacingEvent, data: PlayerData): PlayerState {
  if (!data.settings.adaptiveEnabled) return state;

  // Repeated clicks on the same step in a row count once.
  if (state.lastResultStep === event.stepIndex) {
    return state;
  }

  const resultsCount = state.resultsCount + 1;
  const nextCorrect = event.correct ? state.streak.correct + 1 : 0;
  const nextMisses = event.correct ? 0 : state.streak.misses + 1;

  // If the student recently dismissed an offer, wait for at least 2 further results.
  const suppressed = state.dismissedOfferAt !== null && resultsCount - state.dismissedOfferAt < 2;

  const ladderIndices = data.rungs
    .filter((r) => r.kind === 'worked' || r.kind === 'fade')
    .map((r) => r.index);

  const ladderPos = ladderIndices.indexOf(state.rung);

  let offer: PacingOffer | null = state.offer;
  let streak = { correct: nextCorrect, misses: nextMisses };

  if (!suppressed && ladderPos >= 0) {
    if (nextCorrect >= 2) {
      const target = ladderIndices[ladderPos + 1];
      if (target !== undefined) {
        offer = { direction: 'up', toRung: target };
        streak = { correct: 0, misses: 0 };
      }
    } else if (nextMisses >= 2) {
      const target = ladderIndices[ladderPos - 1];
      if (target !== undefined) {
        offer = { direction: 'down', toRung: target };
        streak = { correct: 0, misses: 0 };
      }
    }
  }

  return {
    ...state,
    streak,
    offer,
    lastResultStep: event.stepIndex,
    resultsCount,
  };
}
