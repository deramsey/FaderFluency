import type { PlayerData } from '../data';
import type { SavedState } from '../host';
import { validateSavedState } from '../storage';

const SUSPEND_LIMIT = 4096;
const VISITED = 1;
const CHECKED = 2;
const PASSED = 4;

function encode(id: string, rung: number, position: number, flags: string): string {
  return JSON.stringify({ v: 1, id, rung, position, flags });
}

export function verifyScormResumeSize(data: PlayerData): void {
  const largest = encode(data.id, data.rungs.length - 1, data.steps.length - 1, '7'.repeat(data.steps.length));
  if (largest.length > SUSPEND_LIMIT) {
    throw new Error('This lesson has too many steps for SCORM resume. Split it into shorter lessons.');
  }
}

export function encodeScormState(data: PlayerData, state: SavedState, scores: ReadonlyMap<number, boolean>): string {
  const visited = new Set(state.visited);
  const flags = data.steps.map((_, index) => {
    const visit = visited.has(index) ? VISITED : 0;
    const result = scores.get(index);
    return visit | (result === undefined ? 0 : CHECKED | (result ? PASSED : 0));
  }).join('');
  return encode(data.id, state.rung, state.position, flags);
}

export function decodeScormState(raw: string, data: PlayerData): {
  state: SavedState;
  scores: Map<number, boolean>;
} | null {
  if (!raw || raw.length > SUSPEND_LIMIT) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.id !== data.id || typeof parsed.flags !== 'string' ||
      parsed.flags.length !== data.steps.length || !/^[0-367]+$/.test(parsed.flags)) return null;
    const visited: number[] = [];
    const scores = new Map<number, boolean>();
    for (let index = 0; index < parsed.flags.length; index++) {
      const flag = Number(parsed.flags[index]);
      if (flag & VISITED) visited.push(index);
      if ((flag & CHECKED) && data.steps[index]?.check) scores.set(index, Boolean(flag & PASSED));
    }
    const state = validateSavedState({ v: parsed.v, id: parsed.id, rung: parsed.rung, position: parsed.position, visited }, data);
    return state ? { state, scores } : null;
  } catch {
    return null;
  }
}
