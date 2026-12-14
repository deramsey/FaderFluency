import type { CheckStatus } from '../check';
import type { Rung } from '../core';
import { updatePacing } from './adaptive';
import type { PlayerData } from './data';
import type { SavedState } from './host';

export interface AttemptResult {
  status: CheckStatus;
  message: string;
  detail?: Record<string, unknown>;
}

export interface Attempt {
  text: string;
  result?: AttemptResult;
  hintOpened: boolean;
  revealed: boolean;
  selfRating?: 'got-it' | 'not-yet';
  explanation?: string;
  explanationRevealed: boolean;
}

export interface PacingOffer {
  direction: 'up' | 'down';
  toRung: number;
}

export interface OrderCheckState {
  correct: boolean;
  rightCount: number;
  total: number;
  revealed: boolean;
}

export interface PlayerState {
  rung: number;
  position: number;
  attempts: Record<number, Attempt>;
  visited: number[];
  streak: { correct: number; misses: number };
  offer: PacingOffer | null;
  dismissedOfferAt: number | null;
  lastResultStep: number | null;
  resultsCount: number;
  order: Record<number, number[]>;
  orderChecked: Record<number, OrderCheckState>;
}

export type PlayerAction =
  | { type: 'next' }
  | { type: 'back' }
  | { type: 'goto'; position: number }
  | { type: 'setRung'; index: number; fromOffer?: boolean }
  | { type: 'typeAttempt'; stepIndex: number; text: string }
  | { type: 'recordResult'; stepIndex: number; result: AttemptResult }
  | { type: 'openHint'; stepIndex: number }
  | { type: 'reveal'; stepIndex: number }
  | { type: 'selfRate'; stepIndex: number; rating: 'got-it' | 'not-yet' }
  | { type: 'typeExplanation'; stepIndex: number; text: string }
  | { type: 'revealExplanation'; stepIndex: number }
  | { type: 'reorder'; rungIndex: number; order: number[] }
  | { type: 'checkOrder'; rungIndex: number }
  | { type: 'revealOrder'; rungIndex: number }
  | { type: 'dismissOffer' }
  | { type: 'acceptOffer' }
  | { type: 'startOver' };

/**
 * Attempts are keyed by step index so typed work survives support-level changes. The
 * find-the-mistake rung answers a different question about the same step, so it gets its
 * own key (negative) and never shares text, reveals or ratings with the fade rungs.
 */
export function mistakeKey(stepIndex: number): number {
  return -(stepIndex + 1);
}

export function emptyAttempt(): Attempt {
  return {
    text: '',
    hintOpened: false,
    revealed: false,
    explanationRevealed: false,
  };
}

export function getAttempt(state: PlayerState, stepIndex: number): Attempt {
  return state.attempts[stepIndex] ?? emptyAttempt();
}

function clamp(n: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(Math.max(n, min), max);
}

/**
 * Keeps the student on the same logical step when switching rungs.
 * Falls back to 0 for the order rung or if the step is not found.
 */
export function reconcilePosition(prevRung: Rung, prevPosition: number, nextRung: Rung): number {
  if (nextRung.kind === 'order' || nextRung.steps.length === 0) return 0;
  const current = prevRung.steps[prevPosition];
  if (!current) return 0;
  const nextIndex = nextRung.steps.findIndex((s) => s.stepIndex === current.stepIndex);
  return nextIndex >= 0 ? nextIndex : 0;
}

function addVisited(visited: number[], stepIndices: number[]): number[] {
  let changed = false;
  const next = visited.slice();
  for (const idx of stepIndices) {
    if (!next.includes(idx)) {
      next.push(idx);
      changed = true;
    }
  }
  return changed ? next : visited;
}

function visitedForLocation(rung: Rung | undefined, position: number): number[] {
  if (!rung || rung.steps.length === 0) return [];
  if (rung.kind === 'order') {
    return rung.steps.map((s) => s.stepIndex);
  }
  const step = rung.steps[position];
  return step ? [step.stepIndex] : [];
}

export function createInitialState(data: PlayerData, saved?: SavedState | null): PlayerState {
  const maxRung = Math.max(0, data.rungs.length - 1);
  const rungIdx = saved ? clamp(saved.rung, 0, maxRung) : clamp(data.settings.startRung, 0, maxRung);
  const rung = data.rungs[rungIdx];
  const maxPos = rung ? Math.max(0, rung.steps.length - 1) : 0;
  const position = saved ? clamp(saved.position, 0, maxPos) : 0;

  const baseVisited = saved?.visited ? saved.visited.filter((n) => n >= 0 && n < data.steps.length) : [];
  const visited = addVisited(baseVisited, visitedForLocation(rung, position));

  return {
    rung: rungIdx,
    position,
    attempts: saved?.attempts ? { ...saved.attempts } : {},
    visited,
    streak: { correct: 0, misses: 0 },
    offer: null,
    dismissedOfferAt: null,
    lastResultStep: null,
    resultsCount: 0,
    order: saved?.order ? { ...saved.order } : {},
    orderChecked: {},
  };
}

export function isComplete(state: PlayerState, data: PlayerData): boolean {
  if (data.steps.length === 0) return false;
  for (let i = 0; i < data.steps.length; i++) {
    if (!state.visited.includes(i)) return false;
  }
  return true;
}

export function currentOrderForRung(state: PlayerState, data: PlayerData, rungIndex: number): number[] {
  const saved = state.order[rungIndex];
  const rung = data.rungs[rungIndex];
  if (!rung) return [];
  if (saved && saved.length === rung.steps.length) return saved;
  return rung.steps.map((s) => s.stepIndex);
}

function updateAttempt(
  state: PlayerState,
  stepIndex: number,
  patch: Partial<Attempt>,
): Record<number, Attempt> {
  const prev = state.attempts[stepIndex] ?? emptyAttempt();
  return {
    ...state.attempts,
    [stepIndex]: { ...prev, ...patch },
  };
}

export function reducePlayerState(state: PlayerState, action: PlayerAction, data: PlayerData): PlayerState {
  const curRung = data.rungs[state.rung];
  const maxPos = curRung ? Math.max(0, curRung.steps.length - 1) : 0;

  switch (action.type) {
    case 'next': {
      if (!curRung || curRung.kind === 'order') return state;
      const position = clamp(state.position + 1, 0, maxPos);
      const visited = addVisited(state.visited, visitedForLocation(curRung, position));
      return { ...state, position, visited };
    }

    case 'back': {
      if (!curRung || curRung.kind === 'order') return state;
      const position = clamp(state.position - 1, 0, maxPos);
      const visited = addVisited(state.visited, visitedForLocation(curRung, position));
      return { ...state, position, visited };
    }

    case 'goto': {
      if (!curRung) return state;
      const position = clamp(action.position, 0, maxPos);
      const visited = addVisited(state.visited, visitedForLocation(curRung, position));
      return { ...state, position, visited };
    }

    case 'setRung': {
      const maxRung = Math.max(0, data.rungs.length - 1);
      const nextRungIdx = clamp(action.index, 0, maxRung);
      const nextRung = data.rungs[nextRungIdx];
      if (!curRung || !nextRung) return state;
      const position = reconcilePosition(curRung, state.position, nextRung);
      const visited = addVisited(state.visited, visitedForLocation(nextRung, position));
      return {
        ...state,
        rung: nextRungIdx,
        position,
        visited,
        // Any change of support level, offered or manual, makes an open offer stale.
        offer: null,
        streak: { correct: 0, misses: 0 },
        lastResultStep: null,
      };
    }

    case 'typeAttempt': {
      return {
        ...state,
        attempts: updateAttempt(state, action.stepIndex, { text: action.text }),
      };
    }

    case 'recordResult': {
      const revealed = action.result.status === 'pass' ? true : (state.attempts[action.stepIndex]?.revealed ?? false);
      const nextState: PlayerState = {
        ...state,
        attempts: updateAttempt(state, action.stepIndex, {
          result: action.result,
          revealed,
        }),
      };
      if (action.result.status === 'error') {
        return nextState;
      }
      return updatePacing(
        nextState,
        { stepIndex: action.stepIndex, correct: action.result.status === 'pass' },
        data,
      );
    }

    case 'openHint': {
      return {
        ...state,
        attempts: updateAttempt(state, action.stepIndex, { hintOpened: true }),
      };
    }

    case 'reveal': {
      return {
        ...state,
        attempts: updateAttempt(state, action.stepIndex, { revealed: true }),
      };
    }

    case 'selfRate': {
      const nextState: PlayerState = {
        ...state,
        attempts: updateAttempt(state, action.stepIndex, {
          selfRating: action.rating,
          revealed: true,
        }),
      };
      return updatePacing(
        nextState,
        { stepIndex: action.stepIndex, correct: action.rating === 'got-it' },
        data,
      );
    }

    case 'typeExplanation': {
      return {
        ...state,
        attempts: updateAttempt(state, action.stepIndex, { explanation: action.text }),
      };
    }

    case 'revealExplanation': {
      return {
        ...state,
        attempts: updateAttempt(state, action.stepIndex, { explanationRevealed: true }),
      };
    }

    case 'reorder': {
      const nextChecked = { ...state.orderChecked };
      delete nextChecked[action.rungIndex];
      return {
        ...state,
        order: {
          ...state.order,
          [action.rungIndex]: action.order.slice(),
        },
        orderChecked: nextChecked,
      };
    }

    case 'checkOrder': {
      const order = currentOrderForRung(state, data, action.rungIndex);
      const total = order.length;
      let rightCount = 0;
      for (let i = 0; i < total; i++) {
        if (order[i] === i) rightCount++;
      }
      const correct = rightCount === total;
      return {
        ...state,
        orderChecked: {
          ...state.orderChecked,
          [action.rungIndex]: { correct, rightCount, total, revealed: false },
        },
      };
    }

    case 'revealOrder': {
      const prev = state.orderChecked[action.rungIndex];
      const order = currentOrderForRung(state, data, action.rungIndex);
      return {
        ...state,
        orderChecked: {
          ...state.orderChecked,
          [action.rungIndex]: {
            correct: prev?.correct ?? false,
            rightCount: prev?.rightCount ?? 0,
            total: prev?.total ?? order.length,
            revealed: true,
          },
        },
      };
    }

    case 'dismissOffer': {
      return {
        ...state,
        offer: null,
        dismissedOfferAt: state.resultsCount,
        streak: { correct: 0, misses: 0 },
      };
    }

    case 'acceptOffer': {
      if (!state.offer) return state;
      return reducePlayerState(
        state,
        { type: 'setRung', index: state.offer.toRung, fromOffer: true },
        data,
      );
    }

    case 'startOver': {
      return createInitialState(data, null);
    }
  }
}
