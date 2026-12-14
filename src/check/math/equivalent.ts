import { mulberry32 } from '../../core/rng';
import type { Check } from '../../core';
import type { CheckResult } from '../index';
import { MESSAGES } from '../messages';
import { trimAttempt } from '../normalize';
import { collectVariables, evaluateMath } from './evaluate';
import { parseMath } from './parse';
import type { MathNode, ParsedMath } from './parse';
import { MathSyntaxError } from './tokenize';

const REL_TOL = 1e-9;
const MIN_USABLE_SAMPLES = 6;
const SAMPLE_SEED = 20260417;

/** Deterministic pool covering small integers, negatives, non-integers, and zero. */
const SINGLE_VAR_SAMPLES = [
  0,
  -3, -2, -1.5, -0.5, -0.25, -4.1,
  0.25, 0.5, 0.75, 1, 1.3, 1.7, 2, 2.5, 3, 3.7, 4.2, 5.1, 6.3, 7.5, 0.125, 2.25, 8.4, 9.2,
] as const;

const POSITIVE_SAMPLES = SINGLE_VAR_SAMPLES.filter((v) => v > 0);

function valuesMatch(a: number, b: number): boolean {
  return Math.abs(a - b) <= REL_TOL * Math.max(1, Math.abs(a), Math.abs(b));
}

function buildSampleAssignments(vars: string[]): Record<string, number>[] {
  if (vars.length === 0) return [{}];
  if (vars.length === 1) {
    const v = vars[0] as string;
    return SINGLE_VAR_SAMPLES.map((x) => ({ [v]: x }));
  }

  const rand = mulberry32(SAMPLE_SEED + vars.length * 97);
  const assignments: Record<string, number>[] = [];

  // Check coordinate axes explicitly so cancellation at zero is not hidden by sampling.
  assignments.push(Object.fromEntries(vars.map((v) => [v, 0])));
  for (const zero of vars) {
    assignments.push(Object.fromEntries(vars.map((v) => [v, v === zero ? 0 : 1])));
  }

  // 20 all-positive points (ensures sqrt/ln domains have >= 6 usable points)
  for (let i = 0; i < 20; i++) {
    const point: Record<string, number> = {};
    for (const v of vars) {
      const idx = Math.floor(rand() * POSITIVE_SAMPLES.length);
      point[v] = POSITIVE_SAMPLES[idx] as number;
    }
    assignments.push(point);
  }

  // 16 mixed-sign points (distinguishes abs, even/odd powers, etc.)
  for (let i = 0; i < 16; i++) {
    const point: Record<string, number> = {};
    for (const v of vars) {
      const idx = Math.floor(rand() * SINGLE_VAR_SAMPLES.length);
      point[v] = SINGLE_VAR_SAMPLES[idx] as number;
    }
    assignments.push(point);
  }

  return assignments;
}

export type CompareOutcome = 'equivalent' | 'not-equivalent' | 'uncomparable';

function compareExprNodes(a: MathNode, b: MathNode): CompareOutcome {
  const vars = [...collectVariables(b, collectVariables(a))].sort();
  const points = buildSampleAssignments(vars);

  let usable = 0;
  for (const pt of points) {
    const va = evaluateMath(a, pt);
    const vb = evaluateMath(b, pt);
    const aDefined = Number.isFinite(va);
    const bDefined = Number.isFinite(vb);
    if (aDefined !== bDefined) return 'not-equivalent';
    if (!aDefined) continue;
    usable++;
    if (!valuesMatch(va, vb)) return 'not-equivalent';
  }

  if (usable < (vars.length === 0 ? 1 : MIN_USABLE_SAMPLES)) return 'uncomparable';
  return 'equivalent';
}

function compareEquationNodes(
  a: { lhs: MathNode; rhs: MathNode },
  b: { lhs: MathNode; rhs: MathNode },
): CompareOutcome {
  const diffA: MathNode = { kind: 'binary', op: '-', left: a.lhs, right: a.rhs };
  const diffB: MathNode = { kind: 'binary', op: '-', left: b.lhs, right: b.rhs };
  const vars = [...collectVariables(diffB, collectVariables(diffA))].sort();
  const points = buildSampleAssignments(vars);

  if (vars.length === 0) {
    const va = evaluateMath(diffA, {});
    const vb = evaluateMath(diffB, {});
    const aDefined = Number.isFinite(va);
    const bDefined = Number.isFinite(vb);
    if (aDefined !== bDefined) return 'not-equivalent';
    if (!aDefined) return 'uncomparable';
    const aZero = Math.abs(va) <= REL_TOL;
    const bZero = Math.abs(vb) <= REL_TOL;
    return aZero === bZero ? 'equivalent' : 'not-equivalent';
  }

  let usable = 0;
  let k: number | null = null;
  let allZero = true;

  for (const pt of points) {
    const fa = evaluateMath(diffA, pt);
    const fb = evaluateMath(diffB, pt);
    const aDefined = Number.isFinite(fa);
    const bDefined = Number.isFinite(fb);
    if (aDefined !== bDefined) return 'not-equivalent';
    if (!aDefined) continue;
    usable++;

    const aZero = Math.abs(fa) <= REL_TOL;
    const bZero = Math.abs(fb) <= REL_TOL;

    if (aZero && bZero) continue;
    if (aZero !== bZero) return 'not-equivalent';

    allZero = false;
    if (k === null) {
      k = fa / fb;
      if (!Number.isFinite(k) || Math.abs(k) <= REL_TOL) return 'not-equivalent';
    } else if (!valuesMatch(fa, k * fb)) {
      return 'not-equivalent';
    }
  }

  if (usable < MIN_USABLE_SAMPLES) return 'uncomparable';
  return allZero || k !== null ? 'equivalent' : 'not-equivalent';
}

export function compareParsedMath(attempt: ParsedMath, accepted: ParsedMath): CompareOutcome {
  if (attempt.kind !== accepted.kind) return 'not-equivalent';
  if (attempt.kind === 'expr' && accepted.kind === 'expr') {
    return compareExprNodes(attempt.ast, accepted.ast);
  }
  return compareEquationNodes(
    attempt as { lhs: MathNode; rhs: MathNode },
    accepted as { lhs: MathNode; rhs: MathNode },
  );
}

export function areMathEquivalent(attempt: string, accepted: string): CompareOutcome {
  return compareParsedMath(parseMath(attempt), parseMath(accepted));
}

export function checkMath(check: Check, attempt: string): CheckResult {
  const trimmed = trimAttempt(attempt);
  if (trimmed === '') {
    return { status: 'fail', message: MESSAGES.EMPTY_ATTEMPT };
  }

  let parsedAttempt: ParsedMath;
  try {
    parsedAttempt = parseMath(trimmed);
  } catch (e) {
    if (e instanceof MathSyntaxError) {
      return { status: 'fail', message: MESSAGES.BAD_EXPRESSION };
    }
    return { status: 'error', message: MESSAGES.CHECK_ERROR };
  }

  let sawComparable = false;
  let sawUncomparable = false;

  for (const accepted of check.values) {
    let parsedAccepted: ParsedMath;
    try {
      parsedAccepted = parseMath(accepted);
    } catch {
      return { status: 'error', message: MESSAGES.CHECK_ERROR };
    }

    const outcome = compareParsedMath(parsedAttempt, parsedAccepted);
    if (outcome === 'equivalent') {
      return { status: 'pass', message: MESSAGES.PASS };
    }
    if (outcome === 'uncomparable') {
      sawUncomparable = true;
    } else {
      sawComparable = true;
    }
  }

  if (!sawComparable && sawUncomparable) {
    return { status: 'error', message: MESSAGES.EXPRESSION_UNCOMPARABLE };
  }

  return { status: 'fail', message: MESSAGES.NOT_EQUIVALENT };
}
