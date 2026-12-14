import { describe, expect, it } from 'vitest';
import {
  areMathEquivalent,
  checkMath,
  evaluateMath,
  MathSyntaxError,
  MESSAGES,
  parseMathExpression,
} from '../../src/check';
import type { Check } from '../../src/core';

const mathCheck = (values: string[]): Check => ({ kind: 'math', values });

describe('math parser and evaluator', () => {
  const evalExpr = (src: string, vars: Record<string, number> = {}) =>
    evaluateMath(parseMathExpression(src), vars);

  it('respects operator precedence and right-associative power', () => {
    expect(evalExpr('2 + 3 * 4')).toBe(14);
    expect(evalExpr('(2 + 3) * 4')).toBe(20);
    expect(evalExpr('2 ^ 3 ^ 2')).toBe(512);
    expect(evalExpr('2 ^ -1')).toBe(0.5);
  });

  it('handles unary minus correctly with powers', () => {
    expect(evalExpr('-x^2', { x: 3 })).toBe(-9);
    expect(evalExpr('(-x)^2', { x: 3 })).toBe(9);
    expect(evalExpr('--5')).toBe(5);
  });

  it('supports implicit multiplication in all common forms', () => {
    expect(evalExpr('2x', { x: 5 })).toBe(10);
    expect(evalExpr('2(x + 1)', { x: 3 })).toBe(8);
    expect(evalExpr('(x + 1)(x - 1)', { x: 4 })).toBe(15);
    expect(evalExpr('3sqrt(x)', { x: 9 })).toBe(9);
    expect(evalExpr('xy', { x: 3, y: 4 })).toBe(12);
    expect(evalExpr('x y', { x: 3, y: 4 })).toBe(12);
    expect(evalExpr('2pi')).toBeCloseTo(2 * Math.PI, 10);
    expect(evalExpr('2e')).toBeCloseTo(2 * Math.E, 10);
  });

  it('accepts ×, ·, ÷, and ** aliases and decimals like .5', () => {
    expect(evalExpr('6 × .5 ÷ 3')).toBe(1);
    expect(evalExpr('2 · 3 ** 2')).toBe(18);
  });

  it('evaluates built-in functions and constants', () => {
    expect(evalExpr('abs(-7)')).toBe(7);
    expect(evalExpr('ln(e)')).toBeCloseTo(1, 10);
    expect(evalExpr('log(100)')).toBeCloseTo(2, 10);
    expect(evalExpr('exp(0)')).toBe(1);
    expect(evalExpr('sin(pi / 2)')).toBeCloseTo(1, 10);
    expect(evalExpr('cos(0)')).toBe(1);
    expect(evalExpr('tan(0)')).toBe(0);
  });

  it('rejects unbalanced brackets and unknown functions with MathSyntaxError', () => {
    expect(() => parseMathExpression('2 * (x + 1')).toThrow(MathSyntaxError);
    expect(() => parseMathExpression('2 * x + 1)')).toThrow(MathSyntaxError);
    expect(() => parseMathExpression('foo(x)')).toThrow(MathSyntaxError);
    expect(() => parseMathExpression('sqrt()')).toThrow(MathSyntaxError);
    expect(() => parseMathExpression('sqrt 4')).toThrow(MathSyntaxError);
  });
});

describe('math equivalence', () => {
  it('accepts algebraically equivalent expressions', () => {
    expect(areMathEquivalent('2(x + 1)', '2x + 2')).toBe('equivalent');
    expect(areMathEquivalent('(x + 1)^2', 'x^2 + 2x + 1')).toBe('equivalent');
    expect(areMathEquivalent('sqrt(4x)', '2sqrt(x)')).toBe('equivalent');
  });

  it('rejects small real differences', () => {
    expect(areMathEquivalent('x', 'x + 0.001')).toBe('not-equivalent');
    expect(areMathEquivalent('x^2', 'x * abs(x)')).toBe('not-equivalent');
  });

  it('handles two variables and cancelling extra variables', () => {
    expect(areMathEquivalent('(x + y)^2', 'x^2 + 2xy + y^2')).toBe('equivalent');
    expect(areMathEquivalent('x + y - y', 'x')).toBe('equivalent');
    expect(areMathEquivalent('x + y', 'x')).toBe('not-equivalent');
  });

  it('returns error when fewer than 6 usable samples exist', () => {
    const res = checkMath(mathCheck(['sqrt(-x^2 - 1)']), 'sqrt(-x^2 - 1)');
    expect(res).toEqual({ status: 'error', message: MESSAGES.EXPRESSION_UNCOMPARABLE });
  });
});

describe('math equations', () => {
  it('accepts proportional equations and rejects non-equivalent ones', () => {
    expect(areMathEquivalent('2x + 2 = 8', 'x + 1 = 4')).toBe('equivalent');
    expect(areMathEquivalent('x = 3', 'x + 1 = 4')).toBe('equivalent');
    expect(areMathEquivalent('x = 2', 'x + 1 = 4')).toBe('not-equivalent');
    expect(areMathEquivalent('x + 1 = 5', 'x + 1 = 4')).toBe('not-equivalent');
    expect(areMathEquivalent('x + 1 = 1 + x', '2x = x + x')).toBe('equivalent');
    expect(areMathEquivalent('x = x', 'x = 3')).toBe('not-equivalent');
  });

  it('never treats an expression as equivalent to an equation', () => {
    expect(areMathEquivalent('x + 1', 'x + 1 = 0')).toBe('not-equivalent');
    expect(areMathEquivalent('x + 1 = 4', 'x + 1')).toBe('not-equivalent');
  });

  it('returns fail with BAD_EXPRESSION on syntax errors and NOT_EQUIVALENT on wrong valid expressions', () => {
    expect(checkMath(mathCheck(['2x + 2']), '2(x + 1')).toEqual({
      status: 'fail',
      message: MESSAGES.BAD_EXPRESSION,
    });
    expect(checkMath(mathCheck(['2x + 2']), '2x + 3')).toEqual({
      status: 'fail',
      message: MESSAGES.NOT_EQUIVALENT,
    });
    expect(checkMath(mathCheck(['2x + 2']), '2(x + 1)')).toEqual({
      status: 'pass',
      message: MESSAGES.PASS,
    });
  });
});
