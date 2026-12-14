import type { PlayerData } from '../data';
import { createBrowserHost } from '../host';
import type { PlayerHost, SavedState } from '../host';
import { decodeScormState, encodeScormState } from './state';

export interface ScormApi {
  LMSInitialize(argument: ''): unknown;
  LMSGetValue(key: string): string;
  LMSSetValue(key: string, value: string): unknown;
  LMSCommit(argument: ''): unknown;
  LMSFinish(argument: ''): unknown;
}

function safelyRead<T>(read: () => T): T | undefined {
  try { return read(); } catch { return undefined; }
}

export function findScormApi(start: Window): ScormApi | undefined {
  for (const first of [start, safelyRead(() => start.opener as Window | null)]) {
    let current = first;
    for (let hop = 0; current && hop < 100; hop++) {
      const frame = current;
      const api = safelyRead(() => (frame as Window & { API?: ScormApi }).API);
      if (api && safelyRead(() => typeof api.LMSInitialize === 'function')) return api;
      const parent = safelyRead(() => frame.parent);
      if (parent === frame) break;
      current = parent;
    }
  }
  return undefined;
}

function succeeded(value: unknown): boolean {
  return value === true || value === 'true';
}

export function createScormHost(data: PlayerData, api: ScormApi | undefined): PlayerHost {
  if (!api || !succeeded(safelyRead(() => api.LMSInitialize('')))) return createBrowserHost(data);

  const status = safelyRead(() => api.LMSGetValue('cmi.core.lesson_status'));
  let completed = status === 'completed' || status === 'passed';
  const restored = decodeScormState(safelyRead(() => api.LMSGetValue('cmi.suspend_data')) ?? '', data);
  const scores = restored?.scores ?? new Map<number, boolean>();
  const autoChecked = data.steps.filter((step) => step.check).length;
  let pending: SavedState | undefined;
  let finished = false;

  const save = (state: SavedState): void => {
    pending = state;
    completed ||= new Set(state.visited).size === data.steps.length;
    const values: Record<string, string> = {
      'cmi.suspend_data': encodeScormState(data, state, scores),
      'cmi.core.lesson_location': String(state.position),
      'cmi.core.lesson_status': status === 'passed' ? 'passed' : completed ? 'completed' : 'incomplete',
      'cmi.core.exit': 'suspend',
    };
    if (scores.size && autoChecked > 0) {
      // Divide by every auto-checked step in the lesson, not just the ones attempted so far,
      // so answering one question correctly does not report 100%.
      const correct = [...scores.values()].filter(Boolean).length;
      values['cmi.core.score.min'] = '0';
      values['cmi.core.score.max'] = '100';
      values['cmi.core.score.raw'] = String(Math.round((100 * correct) / autoChecked));
    }
    const writes = Object.entries(values).map(([key, value]) => safelyRead(() => api.LMSSetValue(key, value)));
    const committed = safelyRead(() => api.LMSCommit(''));
    if (succeeded(committed) && writes.every(succeeded)) pending = undefined;
  };

  return {
    async load(id) {
      return id === data.id ? restored?.state ?? null : null;
    },
    save(id, state) {
      if (id === data.id && !finished) save(state);
    },
    clear(id) {
      if (id !== data.id || finished) return;
      save({ v: 1, rung: data.settings.startRung, position: 0, visited: [] });
    },
    report(event) {
      if (finished || event.type !== 'checked' || !event.autoChecked || !data.steps[event.stepIndex]?.check) return;
      scores.set(event.stepIndex, event.correct || scores.get(event.stepIndex) === true);
    },
    finish() {
      if (finished) return;
      if (pending) save(pending);
      finished = true;
      safelyRead(() => api.LMSFinish(''));
    },
  };
}
