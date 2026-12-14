import { shuffle } from './rng';
import { DEFAULT_DIFFICULTY } from './types';
import type { Lesson, Rung, RungStep } from './types';

/** Seed used when a lesson has none. The validator asks random lessons to save one. */
const FALLBACK_SEED = 1;
/** Offset so the order-rung shuffle differs from the random-strategy shuffle. */
const ORDER_SEED_OFFSET = 7919;

/**
 * Blank units, in the order they go blank. Each unit is a list of step indices
 * that blank together. Pinned steps never appear. Only `chunked` makes units
 * larger than one step.
 */
export function blankUnits(lesson: Lesson): number[][] {
  const free = lesson.steps.map((s, i) => ({ s, i })).filter(({ s }) => !s.pin);
  const indices = free.map(({ i }) => i);

  switch (lesson.strategy) {
    case 'forward':
      return indices.map((i) => [i]);

    case 'backward':
      return indices.slice().reverse().map((i) => [i]);

    case 'random':
      return shuffle(indices, lesson.seed ?? FALLBACK_SEED).map((i) => [i]);

    case 'hardest-last':
      // Easiest steps blank first. Ties: later step first, matching backward.
      return indices
        .slice()
        .sort((a, b) => {
          const da = lesson.steps[a]?.difficulty ?? DEFAULT_DIFFICULTY;
          const db = lesson.steps[b]?.difficulty ?? DEFAULT_DIFFICULTY;
          return da - db || b - a;
        })
        .map((i) => [i]);

    case 'chunked': {
      // Chunks in order of first appearance; an unchunked step is its own unit.
      const units: number[][] = [];
      const byChunk = new Map<string, number[]>();
      for (const i of indices) {
        const name = lesson.steps[i]?.chunk;
        if (name === undefined) {
          units.push([i]);
          continue;
        }
        let unit = byChunk.get(name);
        if (!unit) {
          unit = [];
          byChunk.set(name, unit);
          units.push(unit);
        }
        unit.push(i);
      }
      // Last chunk goes blank first, like backward fading.
      return units.reverse();
    }
  }
}

/** Step indices in blank order (units flattened). */
export function blankOrder(lesson: Lesson): number[] {
  return blankUnits(lesson).flat();
}

/**
 * Number of units blanked at fade level k, for B units and R levels:
 * round(k * B / R). With no cap, R = B and each level blanks one more unit.
 */
export function blanksAtLevel(k: number, units: number, levels: number): number {
  if (levels === 0) return 0;
  return Math.round((k * units) / levels);
}

function fadeRung(lesson: Lesson, index: number, blankedSteps: Set<number>, label: string): Rung {
  const steps: RungStep[] = lesson.steps.map((_, i) => ({
    stepIndex: i,
    mode: blankedSteps.has(i) ? 'student' : 'shown',
  }));
  return { index, kind: blankedSteps.size === 0 ? 'worked' : 'fade', label, blanked: blankedSteps.size, steps };
}

function orderRung(lesson: Lesson, index: number): Rung | undefined {
  const free = lesson.steps.map((s, i) => (s.pin ? -1 : i)).filter((i) => i >= 0);
  if (free.length < 2) return undefined;

  const seed = (lesson.seed ?? FALLBACK_SEED) + ORDER_SEED_OFFSET;
  let shuffled = shuffle(free, seed);
  if (shuffled.every((v, k) => v === free[k])) {
    // Never show the answer already in order.
    shuffled = free.slice(1).concat(free[0] as number);
  }

  // Pinned steps stay where they are; free steps fill the other slots.
  let next = 0;
  const steps: RungStep[] = lesson.steps.map((s, i) => ({
    stepIndex: s.pin ? i : (shuffled[next++] as number),
    mode: 'shown',
  }));
  return { index, kind: 'order', label: 'Put the steps in order', blanked: 0, steps };
}

function mistakeRung(lesson: Lesson, index: number): Rung | undefined {
  const hasWrong = (s: { wrong?: string }) => s.wrong !== undefined && s.wrong.trim() !== '';
  if (!lesson.steps.some(hasWrong)) return undefined;
  const steps: RungStep[] = lesson.steps.map((s, i) => ({
    stepIndex: i,
    mode: hasWrong(s) ? 'flawed' : 'shown',
  }));
  return { index, kind: 'mistake', label: 'Find the mistake', blanked: 0, steps };
}

/**
 * Build the whole ladder:
 *   rung 0 fully worked, then the optional extra rungs (find the mistake, put
 *   the steps in order), then fade levels 1..R.
 *
 * Units = blank units (steps, or chunks under `chunked`). R = number of fade
 * levels = units, or the lesson's maxRungs when that is smaller. Level k
 * blanks the first round(k * units / R) units, so the last level is always
 * fully blank and the ladder stays evenly spaced.
 */
export function buildRungs(lesson: Lesson): Rung[] {
  const units = blankUnits(lesson);
  const B = units.length;
  const R =
    lesson.maxRungs === undefined || !Number.isFinite(lesson.maxRungs)
      ? B
      : Math.min(Math.max(Math.floor(lesson.maxRungs), 0), B);

  const rungs: Rung[] = [];
  const push = (r: Rung | undefined) => {
    if (r) rungs.push({ ...r, index: rungs.length });
  };

  push(fadeRung(lesson, 0, new Set(), 'Fully worked'));
  if (lesson.extras.includes('mistake')) push(mistakeRung(lesson, 0));
  if (lesson.extras.includes('order')) push(orderRung(lesson, 0));

  for (let k = 1; k <= R; k++) {
    const n = blanksAtLevel(k, B, R);
    const blanked = new Set(units.slice(0, n).flat());
    const label = k === R && blanked.size === lesson.steps.filter((s) => !s.pin).length && B > 0
      ? (lesson.steps.some((s) => s.pin) ? 'Solve it yourself (pinned steps stay shown)' : 'Solve it yourself')
      : `You do ${blanked.size} of ${lesson.steps.length} steps`;
    push(fadeRung(lesson, 0, blanked, label));
  }
  return rungs;
}
