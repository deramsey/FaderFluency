import type { Lesson, Step } from '../src/core';

export function step(title: string, extra: Partial<Step> = {}): Step {
  return { title, work: `work of ${title}`, pin: false, ...extra };
}

export function lesson(steps: Step[], extra: Partial<Lesson> = {}): Lesson {
  return {
    title: 'T',
    strategy: 'backward',
    extras: [],
    problem: 'P',
    steps,
    tests: {},
    ...extra,
  };
}

export function n(count: number, extra: Partial<Step> = {}): Step[] {
  return Array.from({ length: count }, (_, i) => step(`s${i + 1}`, extra));
}

/** Student-step indices of a rung, for compact assertions. */
export function blanks(rung: { steps: { stepIndex: number; mode: string }[] }): number[] {
  return rung.steps.filter((s) => s.mode === 'student').map((s) => s.stepIndex);
}
