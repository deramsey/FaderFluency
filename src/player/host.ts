import type { PlayerData } from './data';
import type { PlayerState } from './state';
import { clearFromStorage, loadFromStorage, saveToStorage } from './storage';
import type { StorageLike } from './storage';

export interface SavedState {
  v: 1;
  rung: number;
  position: number;
  attempts?: PlayerState['attempts'];
  visited: number[];
  order?: PlayerState['order'];
}

export type HostEvent =
  | { type: 'visited'; stepIndex: number; visitedCount: number; totalSteps: number }
  | { type: 'checked'; stepIndex: number; correct: boolean; autoChecked: boolean };

export interface PlayerHost {
  /** Returns saved state, or null. Must never throw. */
  load(id: string): Promise<SavedState | null>;
  /** Saves state. Must never throw; failures are swallowed. */
  save(id: string, state: SavedState): void;
  /** Clears saved state (used by Start over). Must never throw. */
  clear(id: string): void;
  /** Called when the student passes or misses a step, and when a step is first visited. */
  report(event: HostEvent): void;
  /** Finalizes an external LMS session after the player flushes its state. */
  finish?(): void;
}

export function toSavedState(state: PlayerState): SavedState {
  return {
    v: 1,
    rung: state.rung,
    position: state.position,
    attempts: state.attempts,
    visited: state.visited,
    order: state.order,
  };
}

export function createBrowserHost(data: PlayerData, storage?: StorageLike | null): PlayerHost {
  return {
    async load(id: string): Promise<SavedState | null> {
      if (id !== data.id) return null;
      try {
        return loadFromStorage(data, storage);
      } catch {
        return null;
      }
    },
    save(id: string, state: SavedState): void {
      try {
        saveToStorage(id, state, storage);
      } catch {
        // Swallow storage failures.
      }
    },
    clear(id: string): void {
      try {
        clearFromStorage(id, storage);
      } catch {
        // Swallow storage failures.
      }
    },
    report(_event: HostEvent): void {
      // The standalone player has no LMS to report to.
    },
  };
}
