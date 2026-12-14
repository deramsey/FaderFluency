import { CHECK_KINDS, EXTRA_RUNGS, STRATEGIES } from './types';
import type { Check, ExtraRung, Lesson, Step, Strategy } from './types';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
const int = (v: unknown): number | undefined => (typeof v === 'number' && Number.isInteger(v) ? v : undefined);

function coerceCheck(raw: unknown): Check | undefined {
  if (!isRecord(raw)) return undefined;
  const kind = raw.kind;
  if (typeof kind !== 'string' || !(CHECK_KINDS as readonly string[]).includes(kind)) return undefined;
  const values = Array.isArray(raw.values) ? raw.values.filter((v): v is string => typeof v === 'string') : [];
  const check: Check = { kind: kind as Check['kind'], values };
  if (raw.caseSensitive === true) check.caseSensitive = true;
  if (typeof raw.tolerance === 'number' && Number.isFinite(raw.tolerance)) check.tolerance = raw.tolerance;
  if (typeof raw.flags === 'string' && raw.flags) check.flags = raw.flags;
  return check;
}

function coerceStep(raw: unknown): Step | undefined {
  if (!isRecord(raw)) return undefined;
  const step: Step = { title: str(raw.title) ?? '', work: str(raw.work) ?? '', pin: raw.pin === true };
  for (const key of ['why', 'explain', 'hint', 'chunk', 'wrong', 'wrongWhy'] as const) {
    const value = str(raw[key]);
    if (value !== undefined) step[key] = value;
  }
  const difficulty = int(raw.difficulty);
  if (difficulty !== undefined) step.difficulty = difficulty;
  const check = coerceCheck(raw.check);
  if (check) step.check = check;
  return step;
}

/**
 * Turns untrusted data (a saved draft, a file from an older version) into a Lesson that is
 * safe to render and validate: wrong types are dropped or defaulted, unknown fields ignored.
 * Returns null when there is nothing usable (no steps).
 */
export function coerceLesson(raw: unknown): Lesson | null {
  if (!isRecord(raw) || !Array.isArray(raw.steps)) return null;
  const steps = raw.steps.map(coerceStep).filter((s): s is Step => s !== undefined);
  if (steps.length === 0) return null;

  const strategy = (STRATEGIES as readonly string[]).includes(raw.strategy as string)
    ? (raw.strategy as Strategy)
    : 'backward';
  const extras = Array.isArray(raw.extras)
    ? [...new Set(raw.extras.filter((e): e is ExtraRung => (EXTRA_RUNGS as readonly string[]).includes(e as string)))]
    : [];
  const tests: Record<string, string> = {};
  if (isRecord(raw.tests)) {
    for (const [name, body] of Object.entries(raw.tests)) if (typeof body === 'string') tests[name] = body;
  }

  const lesson: Lesson = {
    title: str(raw.title) ?? '',
    strategy,
    extras,
    problem: str(raw.problem) ?? '',
    steps,
    tests,
  };
  const subject = str(raw.subject);
  if (subject !== undefined) lesson.subject = subject;
  const seed = int(raw.seed);
  if (seed !== undefined) lesson.seed = seed;
  const maxRungs = int(raw.maxRungs);
  if (maxRungs !== undefined) lesson.maxRungs = maxRungs;
  return lesson;
}
