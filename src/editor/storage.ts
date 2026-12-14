import { coerceLesson } from '../core';
import type { Lesson } from '../core';
import { DEFAULT_PLAYER_SETTINGS } from '../player/data';
import type { PlayerSettings } from '../player/data';
import type { EditorState } from './state';

export const STORAGE_KEY = 'fader-fluency:editor:v1';
export interface StoredDraft { v: 1; lesson: Lesson; exportSettings: PlayerSettings; layoutKind: EditorState['layoutKind']; savedAt: string }

export function saveDraft(draft: Omit<StoredDraft, 'v' | 'savedAt'>): boolean {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, ...draft, savedAt: new Date().toISOString() })); return true; }
  catch { return false; }
}

function coerceSettings(raw: unknown): PlayerSettings {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const startRung = typeof r.startRung === 'number' && Number.isInteger(r.startRung) && r.startRung >= 0 ? r.startRung : DEFAULT_PLAYER_SETTINGS.startRung;
  return {
    startRung,
    hintsEnabled: typeof r.hintsEnabled === 'boolean' ? r.hintsEnabled : DEFAULT_PLAYER_SETTINGS.hintsEnabled,
    adaptiveEnabled: typeof r.adaptiveEnabled === 'boolean' ? r.adaptiveEnabled : DEFAULT_PLAYER_SETTINGS.adaptiveEnabled,
    revealMode: r.revealMode === 'after-attempt' ? 'after-attempt' : 'immediate',
  };
}

/**
 * Reads the saved draft. The data came from browser storage and may be from an older version or
 * hand-edited, so it is rebuilt into a safe shape. Anything unusable returns null (start fresh)
 * instead of crashing the editor on every load.
 */
export function loadDraft(): StoredDraft | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<StoredDraft> | null;
    if (!data || data.v !== 1) return null;
    const lesson = coerceLesson(data.lesson);
    if (!lesson) return null;
    return {
      v: 1,
      lesson,
      exportSettings: coerceSettings(data.exportSettings),
      layoutKind: data.layoutKind === 'text' || data.layoutKind === 'web' ? data.layoutKind : 'auto',
      savedAt: typeof data.savedAt === 'string' ? data.savedAt : '',
    };
  } catch {
    return null;
  }
}
