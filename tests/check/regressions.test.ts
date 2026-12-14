import { describe, expect, it } from 'vitest';
import { checkKeywords, parseMath, MathSyntaxError, areMathEquivalent } from '../../src/check';
import { parseLesson, validateLesson } from '../../src/core';
import type { Lesson } from '../../src/core';
import { lesson, step } from '../helpers';

describe('math tokenizer: function names without brackets', () => {
  it.each(['sinx', 'sqrtx', 'cosx', 'lnx', 'absx'])('rejects %s with a hint to use brackets', (src) => {
    expect(() => parseMath(src)).toThrow(MathSyntaxError);
    expect(() => parseMath(src)).toThrow(/with brackets/);
  });

  it('still reads ordinary products of letters', () => {
    expect(areMathEquivalent('xy', 'x*y')).toBe('equivalent');
    expect(areMathEquivalent('sin(x)', 'sin(x)')).toBe('equivalent');
  });

  it('knows that x = 3 and x + 1 = 4 are the same equation', () => {
    expect(areMathEquivalent('x=3', 'x+1=4')).toBe('equivalent');
    expect(areMathEquivalent('x=3', 'x+1=5')).toBe('not-equivalent');
  });
});

describe('validator: math answer keys are checked while authoring', () => {
  const withMath = (values: string[]): Lesson =>
    lesson([step('A', { check: { kind: 'math', values } })]);

  it('reports a broken accepted expression as an error', () => {
    const issues = validateLesson(withMath(['2x +']));
    expect(issues.some((i) => i.severity === 'error' && i.field === 'check' && i.message.includes('"2x +"'))).toBe(true);
  });

  it('accepts valid expressions and equations', () => {
    expect(validateLesson(withMath(['2(x+1)', '2x + 2'])).filter((i) => i.severity === 'error')).toEqual([]);
    expect(validateLesson(withMath(['2x + 2 = 8'])).filter((i) => i.severity === 'error')).toEqual([]);
  });

  it('shows up when a lesson file is parsed', () => {
    const r = parseLesson('@title T\n@problem\nP\n@step S\n@check math 2x +\n@work some work\n');
    expect(r.ok).toBe(false);
    expect(r.issues.some((i) => i.message.includes('not valid math'))).toBe(true);
  });
});

describe('sampled math domains', () => {
  it.each([
    ['x', 'sqrt(x)*sqrt(x)'],
    ['1', 'x/x'],
    ['x + 1', '(x^2 - 1)/(x - 1)'],
    ['1', '(x*y)/(x*y)'],
    ['x = 1', 'x*x/x = 1'],
  ])('distinguishes %s from %s when only one is defined', (a, b) => {
    expect(areMathEquivalent(a, b)).toBe('not-equivalent');
    expect(areMathEquivalent(b, a)).toBe('not-equivalent');
  });

  it('still compares expressions that share a restricted domain', () => {
    expect(areMathEquivalent('sqrt(4x)', '2sqrt(x)')).toBe('equivalent');
    expect(areMathEquivalent('sqrt(x) = 2', '2sqrt(x) = 4')).toBe('equivalent');
  });
});

describe('keywords with non-ASCII words', () => {
  const kw = (word: string) => ({ kind: 'keywords' as const, values: [word] });

  it('matches whole words in any script', () => {
    expect(checkKeywords(kw('café'), 'I went to the café today').status).toBe('pass');
    expect(checkKeywords(kw('café'), 'cafés are nice').status).toBe('fail');
    expect(checkKeywords(kw('mean'), 'the meaning of it').status).toBe('fail');
    expect(checkKeywords(kw('mean'), 'the MEAN is 4').status).toBe('pass');
    expect(checkKeywords(kw('über'), 'das ist über alles').status).toBe('pass');
  });

  it('respects case sensitivity', () => {
    expect(checkKeywords({ ...kw('Mean'), caseSensitive: true }, 'the mean').status).toBe('fail');
    expect(checkKeywords({ ...kw('Mean'), caseSensitive: true }, 'the Mean').status).toBe('pass');
  });
});
