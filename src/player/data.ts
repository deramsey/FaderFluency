import { buildRungs, parseLesson, serializeLesson } from '../core';
import type { Check, Lesson, Rung, RungStep } from '../core';

export interface PlayerSettings {
  startRung: number;
  hintsEnabled: boolean;
  adaptiveEnabled: boolean;
  revealMode: 'immediate' | 'after-attempt';
}

export const DEFAULT_PLAYER_SETTINGS: PlayerSettings = {
  startRung: 0,
  hintsEnabled: true,
  adaptiveEnabled: true,
  revealMode: 'immediate',
};

export interface PlayerStep {
  title: string;
  work: string;
  why?: string;
  explain?: string;
  hint?: string;
  wrong?: string;
  wrongWhy?: string;
  check?: Check;
  difficulty?: number;
}

export interface PlayerData {
  version: 1;
  id: string;
  title: string;
  subject?: string;
  lang: string;
  problem: string;
  kind: 'text' | 'web';
  steps: PlayerStep[];
  rungs: Rung[];
  tests: Record<string, string>;
  settings: PlayerSettings;
}

/**
 * Compact form of a rung for embedding in the page. A full rung lists every step,
 * so a ladder of N steps would grow with N squared. The wire form stores one
 * character per step ("s" shown, "x" student, "f" flawed) plus the display order
 * only when it differs from lesson order (the put-in-order rung).
 */
export interface WireRung {
  i: number;
  k: Rung['kind'];
  l: string;
  b: number;
  m: string;
  o?: number[];
}

export type WirePlayerData = Omit<PlayerData, 'rungs'> & { rungs: WireRung[] };

const MODE_TO_CHAR: Record<RungStep['mode'], string> = { shown: 's', student: 'x', flawed: 'f' };
const CHAR_TO_MODE: Record<string, RungStep['mode']> = { s: 'shown', x: 'student', f: 'flawed' };

export function toWireRung(rung: Rung): WireRung {
  const inLessonOrder = rung.steps.every((s, pos) => s.stepIndex === pos);
  return {
    i: rung.index,
    k: rung.kind,
    l: rung.label,
    b: rung.blanked,
    m: rung.steps.map((s) => MODE_TO_CHAR[s.mode]).join(''),
    ...(inLessonOrder ? {} : { o: rung.steps.map((s) => s.stepIndex) }),
  };
}

export function fromWireRung(wire: WireRung): Rung {
  const steps: RungStep[] = wire.m.split('').map((c, pos) => ({
    stepIndex: wire.o?.[pos] ?? pos,
    mode: CHAR_TO_MODE[c] ?? 'shown',
  }));
  return { index: wire.i, kind: wire.k, label: wire.l, blanked: wire.b, steps };
}

export function toWirePlayerData(data: PlayerData): WirePlayerData {
  return { ...data, rungs: data.rungs.map(toWireRung) };
}

/** Reads the JSON embedded in the page (compact or full rungs) back into PlayerData. */
export function parsePlayerData(json: string): PlayerData {
  const raw = JSON.parse(json) as WirePlayerData | PlayerData;
  const rungs = (raw.rungs as Array<WireRung | Rung>).map((r) => ('steps' in r ? r : fromWireRung(r)));
  return { ...raw, rungs } as PlayerData;
}

/** Deterministic, zero-dependency 64-bit hex hash (two FNV-1a lanes). */
export function hashString(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + ((i & 0xff) << 1);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const a = (h1 >>> 0).toString(16).padStart(8, '0');
  const b = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${a}${b}`;
}

/** Escapes JSON for safe embedding inside a `<script type="application/json">` tag. */
export function escapeJsonForHtml(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/-->/g, '--\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function buildPlayerData(lessonSource: string, settings?: Partial<PlayerSettings>): PlayerData {
  const parsed = parseLesson(lessonSource);
  if (!parsed.ok) {
    const errs = parsed.issues
      .filter((i) => i.severity === 'error')
      .map((i) => (i.line !== undefined ? `Line ${i.line}: ${i.message}` : i.message));
    throw new Error(`Could not build player data because the lesson has errors:\n${errs.join('\n')}`);
  }

  return buildPlayerDataFromLesson(parsed.lesson, settings);
}

/** Builds player data directly from a Lesson object. Used by browser exports and previews. */
export function buildPlayerDataFromLesson(
  lesson: Lesson,
  settings?: Partial<PlayerSettings>,
  overrides?: { lang?: string; kind?: 'text' | 'web' },
): PlayerData {
  const rungs = buildRungs(lesson);
  const rawSettings: PlayerSettings = {
    ...DEFAULT_PLAYER_SETTINGS,
    ...settings,
  };
  const maxRungIdx = Math.max(0, rungs.length - 1);
  const clampedStart = Number.isInteger(rawSettings.startRung)
    ? Math.min(Math.max(rawSettings.startRung, 0), maxRungIdx)
    : 0;
  const resolvedSettings: PlayerSettings = {
    ...rawSettings,
    startRung: clampedStart,
  };

  const canonical = serializeLesson(lesson);
  const id = hashString(`${canonical}\n${JSON.stringify(resolvedSettings)}`);
  const kind: 'text' | 'web' =
    overrides?.kind ?? (lesson.steps.some((s) => s.check?.kind === 'test') ? 'web' : 'text');

  const steps: PlayerStep[] = lesson.steps.map((s) => ({
    title: s.title,
    work: s.work,
    ...(s.why !== undefined && { why: s.why }),
    ...(s.explain !== undefined && { explain: s.explain }),
    ...(s.hint !== undefined && { hint: s.hint }),
    ...(s.wrong !== undefined && { wrong: s.wrong }),
    ...(s.wrongWhy !== undefined && { wrongWhy: s.wrongWhy }),
    ...(s.check !== undefined && { check: s.check }),
    ...(s.difficulty !== undefined && { difficulty: s.difficulty }),
  }));

  return {
    version: 1,
    id,
    title: lesson.title,
    ...(lesson.subject !== undefined && { subject: lesson.subject }),
    lang: overrides?.lang ?? 'en',
    problem: lesson.problem,
    kind,
    steps,
    rungs,
    tests: { ...lesson.tests },
    settings: resolvedSettings,
  };
}
