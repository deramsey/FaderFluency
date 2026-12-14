import type { PlayerData } from './data';
import type { SavedState } from './host';
import type { Attempt } from './state';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const KEY_PREFIX = 'fader-fluency:v1:';

export function storageKey(id: string): string {
  return `${KEY_PREFIX}${id}`;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

interface StoredPayload extends SavedState {
  id?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeAttempts(raw: unknown, stepCount: number): Record<number, Attempt> {
  if (!isRecord(raw)) return {};
  const out: Record<number, Attempt> = {};
  for (const [k, v] of Object.entries(raw)) {
    const idx = Number(k);
    // Negative keys belong to the find-the-mistake rung (see mistakeKey in state.ts).
    if (!Number.isInteger(idx) || idx < -stepCount || idx >= stepCount) continue;
    if (!isRecord(v)) continue;
    const attempt: Attempt = {
      text: typeof v.text === 'string' ? v.text : '',
      hintOpened: Boolean(v.hintOpened),
      revealed: Boolean(v.revealed),
      explanationRevealed: Boolean(v.explanationRevealed),
    };
    if (typeof v.explanation === 'string') attempt.explanation = v.explanation;
    if (v.selfRating === 'got-it' || v.selfRating === 'not-yet') attempt.selfRating = v.selfRating;
    if (
      isRecord(v.result) &&
      (v.result.status === 'pass' || v.result.status === 'fail' || v.result.status === 'error') &&
      typeof v.result.message === 'string'
    ) {
      attempt.result = {
        status: v.result.status,
        message: v.result.message,
        ...(isRecord(v.result.detail) ? { detail: v.result.detail } : {}),
      };
    }
    out[idx] = attempt;
  }
  return out;
}

function sanitizeOrder(raw: unknown, data: PlayerData): Record<number, number[]> {
  if (!isRecord(raw)) return {};
  const out: Record<number, number[]> = {};
  for (const [k, v] of Object.entries(raw)) {
    const rungIdx = Number(k);
    const rung = data.rungs[rungIdx];
    if (!Number.isInteger(rungIdx) || !rung) continue;
    if (!Array.isArray(v) || v.length !== rung.steps.length) continue;
    if (v.every((n) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < data.steps.length)) {
      out[rungIdx] = v.slice();
    }
  }
  return out;
}

export function validateSavedState(raw: unknown, data: PlayerData): SavedState | null {
  if (!isRecord(raw)) return null;
  if (raw.v !== 1) return null;
  if (raw.id !== undefined && raw.id !== data.id) return null;
  if (typeof raw.rung !== 'number' || !Number.isInteger(raw.rung)) return null;
  if (raw.rung < 0 || raw.rung >= data.rungs.length) return null;

  const rung = data.rungs[raw.rung];
  if (!rung) return null;
  const maxPos = Math.max(0, rung.steps.length - 1);
  if (typeof raw.position !== 'number' || !Number.isInteger(raw.position)) return null;
  if (raw.position < 0 || raw.position > maxPos) return null;

  const visited = Array.isArray(raw.visited)
    ? raw.visited.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < data.steps.length)
    : [];

  // Phase 6 compatibility: treat missing `attempts` as {}.
  const attempts = raw.attempts === undefined ? {} : sanitizeAttempts(raw.attempts, data.steps.length);
  const order = raw.order === undefined ? {} : sanitizeOrder(raw.order, data);

  return {
    v: 1,
    rung: raw.rung,
    position: raw.position,
    attempts,
    visited,
    order,
  };
}

export function loadFromStorage(data: PlayerData, storage?: StorageLike | null): SavedState | null {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return null;
  try {
    const raw = store.getItem(storageKey(data.id));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return validateSavedState(parsed, data);
  } catch {
    return null;
  }
}

export function saveToStorage(id: string, state: SavedState, storage?: StorageLike | null): void {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return;
  try {
    const payload: StoredPayload = { ...state, id };
    store.setItem(storageKey(id), JSON.stringify(payload));
  } catch {
    // Storage can throw in private browsing or when quota is exceeded; swallow safely.
  }
}

export function clearFromStorage(id: string, storage?: StorageLike | null): void {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return;
  try {
    store.removeItem(storageKey(id));
  } catch {
    // Ignore storage failures.
  }
}
