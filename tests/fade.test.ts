import { describe, expect, it } from 'vitest';
import { blankOrder, buildRungs, blanksAtLevel } from '../src/core';
import { blanks, lesson, n, step } from './helpers';

describe('backward (default)', () => {
  it('matches the 4-step table in the MVP document', () => {
    const rungs = buildRungs(lesson(n(4)));
    expect(rungs).toHaveLength(5);
    expect(rungs.map(blanks)).toEqual([[], [3], [2, 3], [1, 2, 3], [0, 1, 2, 3]]);
    expect(rungs.map((r) => r.index)).toEqual([0, 1, 2, 3, 4]);
    expect(rungs[0]?.kind).toBe('worked');
    expect(rungs[0]?.label).toBe('Fully worked');
    expect(rungs[4]?.label).toBe('Solve it yourself');
  });

  it('blank order runs last to first', () => {
    expect(blankOrder(lesson(n(4)))).toEqual([3, 2, 1, 0]);
  });
});

describe('forward', () => {
  it('blanks first step first', () => {
    const l = lesson(n(4), { strategy: 'forward' });
    expect(blankOrder(l)).toEqual([0, 1, 2, 3]);
    expect(buildRungs(l).map(blanks)).toEqual([[], [0], [0, 1], [0, 1, 2], [0, 1, 2, 3]]);
  });
});

describe('hardest-last', () => {
  it('blanks easiest first', () => {
    const steps = [3, 1, 5, 2].map((d, i) => step(`s${i}`, { difficulty: d }));
    expect(blankOrder(lesson(steps, { strategy: 'hardest-last' }))).toEqual([1, 3, 0, 2]);
  });

  it('breaks ties by blanking the later step first', () => {
    const steps = [2, 2, 2].map((d, i) => step(`s${i}`, { difficulty: d }));
    expect(blankOrder(lesson(steps, { strategy: 'hardest-last' }))).toEqual([2, 1, 0]);
  });

  it('treats unrated steps as difficulty 3', () => {
    const steps = [step('a', { difficulty: 4 }), step('b'), step('c', { difficulty: 2 })];
    expect(blankOrder(lesson(steps, { strategy: 'hardest-last' }))).toEqual([2, 1, 0]);
  });
});

describe('chunked', () => {
  const steps = [
    step('a', { chunk: 'setup' }),
    step('b', { chunk: 'setup' }),
    step('c'),
    step('d', { chunk: 'finish' }),
    step('e', { chunk: 'finish' }),
  ];
  const l = lesson(steps, { strategy: 'chunked' });

  it('blanks whole chunks together, last chunk first', () => {
    expect(blankOrder(l)).toEqual([3, 4, 2, 0, 1]);
    expect(buildRungs(l).map(blanks)).toEqual([[], [3, 4], [2, 3, 4], [0, 1, 2, 3, 4]]);
  });

  it('keeps non-adjacent steps of one chunk together', () => {
    const split = lesson([step('a', { chunk: 'x' }), step('b'), step('c', { chunk: 'x' })], { strategy: 'chunked' });
    expect(blankOrder(split)).toEqual([1, 0, 2]);
  });

  it('counts each chunk as one step for the rung cap', () => {
    const capped = lesson(steps, { strategy: 'chunked', maxRungs: 1 });
    expect(buildRungs(capped).map(blanks)).toEqual([[], [0, 1, 2, 3, 4]]);
  });
});

describe('random', () => {
  const steps = n(20);
  it('is repeatable for the same seed', () => {
    const a = blankOrder(lesson(steps, { strategy: 'random', seed: 42 }));
    const b = blankOrder(lesson(steps, { strategy: 'random', seed: 42 }));
    expect(a).toEqual(b);
  });

  it('differs for a different seed', () => {
    const a = blankOrder(lesson(steps, { strategy: 'random', seed: 42 }));
    const b = blankOrder(lesson(steps, { strategy: 'random', seed: 43 }));
    expect(a).not.toEqual(b);
  });

  it('is a permutation of every step', () => {
    const order = blankOrder(lesson(steps, { strategy: 'random', seed: 7 }));
    expect([...order].sort((x, y) => x - y)).toEqual(steps.map((_, i) => i));
  });

  it('produces identical rungs on every build', () => {
    const l = lesson(steps, { strategy: 'random', seed: 5 });
    expect(buildRungs(l)).toEqual(buildRungs(l));
  });
});

describe('ladder size', () => {
  it('one step gives two rungs', () => {
    expect(buildRungs(lesson(n(1))).map(blanks)).toEqual([[], [0]]);
  });

  it('20 steps give 21 rungs that blank one more step each', () => {
    const rungs = buildRungs(lesson(n(20)));
    expect(rungs).toHaveLength(21);
    rungs.forEach((r, k) => expect(blanks(r)).toHaveLength(k));
  });

  it('no steps gives only the worked rung', () => {
    expect(buildRungs(lesson([]))).toHaveLength(1);
  });
});

describe('pinned steps', () => {
  it('are never blanked', () => {
    const steps = [step('skeleton', { pin: true }), step('a'), step('b'), step('end', { pin: true })];
    const rungs = buildRungs(lesson(steps));
    expect(rungs).toHaveLength(3);
    expect(rungs.map(blanks)).toEqual([[], [2], [1, 2]]);
  });

  it('with every step pinned leaves only the worked rung', () => {
    const l = lesson(n(3, { pin: true }));
    expect(blankOrder(l)).toEqual([]);
    expect(buildRungs(l)).toHaveLength(1);
  });
});

describe('rung cap', () => {
  it('smaller than the step count spaces levels evenly with round(k*steps/rungs)', () => {
    const rungs = buildRungs(lesson(n(10), { maxRungs: 3 }));
    expect(rungs.map((r) => blanks(r).length)).toEqual([0, 3, 7, 10]);
  });

  it('larger than the step count changes nothing', () => {
    const rungs = buildRungs(lesson(n(4), { maxRungs: 10 }));
    expect(rungs.map((r) => blanks(r).length)).toEqual([0, 1, 2, 3, 4]);
  });

  it('always ends fully blank and strictly increases', () => {
    for (const steps of [5, 7, 13, 20]) {
      for (const cap of [1, 2, 3, 4, 6]) {
        const counts = buildRungs(lesson(n(steps), { maxRungs: cap })).map((r) => blanks(r).length);
        expect(counts.at(-1)).toBe(steps);
        counts.slice(1).forEach((c, i) => expect(c).toBeGreaterThan(counts[i] as number));
      }
    }
  });

  it('blanksAtLevel handles zero levels', () => {
    expect(blanksAtLevel(0, 0, 0)).toBe(0);
  });
});

describe('extra rungs', () => {
  const steps = [step('a'), step('b', { wrong: 'bad b' }), step('c'), step('d')];

  it('sit between the worked rung and the first blank rung', () => {
    const rungs = buildRungs(lesson(steps, { extras: ['mistake', 'order'] }));
    expect(rungs.map((r) => r.kind)).toEqual(['worked', 'mistake', 'order', 'fade', 'fade', 'fade', 'fade']);
    expect(rungs.map((r) => r.index)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('mistake rung shows flawed steps and everything else as shown', () => {
    const r = buildRungs(lesson(steps, { extras: ['mistake'] }))[1];
    expect(r?.steps.map((s) => s.mode)).toEqual(['shown', 'flawed', 'shown', 'shown']);
  });

  it('mistake rung is skipped when no step has a flawed version', () => {
    const kinds = buildRungs(lesson(n(3), { extras: ['mistake'] })).map((r) => r.kind);
    expect(kinds).not.toContain('mistake');
  });

  it('order rung shuffles repeatably and never shows the answer in order', () => {
    const l = lesson(n(6), { extras: ['order'], seed: 9 });
    const a = buildRungs(l)[1];
    expect(a?.kind).toBe('order');
    const order = a?.steps.map((s) => s.stepIndex) as number[];
    expect([...order].sort()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(order).not.toEqual([0, 1, 2, 3, 4, 5]);
    expect(buildRungs(l)[1]).toEqual(a);
  });

  it('order rung keeps pinned steps in place', () => {
    const l = lesson([step('top', { pin: true }), ...n(4)], { extras: ['order'], seed: 3 });
    const order = buildRungs(l)[1]?.steps.map((s) => s.stepIndex) as number[];
    expect(order[0]).toBe(0);
    expect([...order].sort()).toEqual([0, 1, 2, 3, 4]);
  });

  it('order rung is skipped with fewer than two unpinned steps', () => {
    const kinds = buildRungs(lesson(n(1), { extras: ['order'] })).map((r) => r.kind);
    expect(kinds).not.toContain('order');
  });

  it('two-step order rung is swapped, not left in order', () => {
    const order = buildRungs(lesson(n(2), { extras: ['order'] }))[1]?.steps.map((s) => s.stepIndex);
    expect(order).toEqual([1, 0]);
  });

  it('skips mistake rung when wrong is empty or whitespace', () => {
    const kinds = buildRungs(lesson([step('a', { wrong: '   ' }), step('b')], { extras: ['mistake'] })).map((r) => r.kind);
    expect(kinds).not.toContain('mistake');
  });

  it('handles fractional or NaN maxRungs safely', () => {
    const frac = buildRungs(lesson(n(4), { maxRungs: 1.5 })).map((r) => blanks(r).length);
    expect(frac).toEqual([0, 4]);
    const nan = buildRungs(lesson(n(4), { maxRungs: Number.NaN })).map((r) => blanks(r).length);
    expect(nan).toEqual([0, 1, 2, 3, 4]);
  });
});
