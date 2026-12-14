import { describe, expect, it } from 'vitest';
import { checkAnswer, MESSAGES } from '../../src/check';
import type { Check } from '../../src/core';

const ans = (values: string[], extra: Partial<Check> = {}): Check => ({
  kind: 'answer',
  values,
  ...extra,
});

describe('checkAnswer', () => {
  it('matches any of several accepted answers', () => {
    const check = ans(['4', 'four']);
    expect(checkAnswer(check, '4')).toEqual({ status: 'pass', message: MESSAGES.PASS });
    expect(checkAnswer(check, 'four')).toEqual({ status: 'pass', message: MESSAGES.PASS });
    expect(checkAnswer(check, 'five').status).toBe('fail');
  });

  it('respects case sensitivity on and off', () => {
    expect(checkAnswer(ans(['Debit']), 'debit').status).toBe('pass');
    expect(checkAnswer(ans(['Debit'], { caseSensitive: true }), 'debit').status).toBe('fail');
    expect(checkAnswer(ans(['Debit'], { caseSensitive: true }), 'Debit').status).toBe('pass');
  });

  it('trims and collapses internal whitespace', () => {
    expect(checkAnswer(ans(['a b']), '  a \n\t b  ').status).toBe('pass');
    expect(checkAnswer(ans(['e.preventDefault()']), 'e.preventDefault( )').status).toBe('fail');
  });

  it('checks numeric tolerance accurately at the boundary', () => {
    const check = ans(['3.14'], { tolerance: 0.1 });
    expect(checkAnswer(check, '3.14').status).toBe('pass');
    expect(checkAnswer(check, '3.24').status).toBe('pass');
    expect(checkAnswer(check, '3.04').status).toBe('pass');
    expect(checkAnswer(check, '3.241').status).toBe('fail');
    expect(checkAnswer(check, '3.039').status).toBe('fail');
  });

  it('handles zero tolerance as exact numeric equality', () => {
    const check = ans(['1000'], { tolerance: 0 });
    expect(checkAnswer(check, '1,000').status).toBe('pass');
    expect(checkAnswer(check, '1000.0001').status).toBe('fail');
  });

  it('fails with "Enter a number." on non-numeric attempt when tolerance is set', () => {
    const check = ans(['3.14'], { tolerance: 0.01 });
    expect(checkAnswer(check, 'pi')).toEqual({ status: 'fail', message: MESSAGES.NOT_A_NUMBER });
  });

  it('fails empty or whitespace-only attempts', () => {
    expect(checkAnswer(ans(['x']), '')).toEqual({ status: 'fail', message: MESSAGES.EMPTY_ATTEMPT });
    expect(checkAnswer(ans(['x']), '   \n\t ')).toEqual({ status: 'fail', message: MESSAGES.EMPTY_ATTEMPT });
  });
});
