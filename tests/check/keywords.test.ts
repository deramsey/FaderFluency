import { describe, expect, it } from 'vitest';
import { checkKeywords, MESSAGES } from '../../src/check';
import type { Check } from '../../src/core';

const kw = (values: string[], extra: Partial<Check> = {}): Check => ({
  kind: 'keywords',
  values,
  ...extra,
});

describe('checkKeywords', () => {
  it('passes when all required keywords are present', () => {
    const check = kw(['mean', 'variance']);
    expect(checkKeywords(check, 'Compute the mean before the variance.')).toEqual({
      status: 'pass',
      message: MESSAGES.PASS,
    });
  });

  it('fails and lists missing entries in detail.missing and message', () => {
    const check = kw(['mean', 'variance']);
    const res = checkKeywords(check, 'Find the mean first.');
    expect(res.status).toBe('fail');
    expect(res.message).toBe('Not quite. Your answer should mention: variance.');
    expect(res.detail).toEqual({ missing: ['variance'] });
  });

  it('enforces word boundaries for single words', () => {
    const check = kw(['mean']);
    expect(checkKeywords(check, 'The meaning of life').status).toBe('fail');
    expect(checkKeywords(check, 'The mean of the sample').status).toBe('pass');
  });

  it('matches phrases with spaces and entries with punctuation as substrings after collapsing spaces', () => {
    const check = kw(['null hypothesis', 'p < 0.05']);
    expect(checkKeywords(check, 'Reject the null\n  hypothesis when p < 0.05.').status).toBe('pass');
    expect(checkKeywords(check, 'Reject the null hypothesis.').detail).toEqual({ missing: ['p < 0.05'] });
  });

  it('respects case sensitivity on and off', () => {
    expect(checkKeywords(kw(['Variance']), 'compute the variance').status).toBe('pass');
    expect(checkKeywords(kw(['Variance'], { caseSensitive: true }), 'compute the variance').status).toBe('fail');
    expect(checkKeywords(kw(['Variance'], { caseSensitive: true }), 'compute the Variance').status).toBe('pass');
  });

  it('rejects empty attempts', () => {
    expect(checkKeywords(kw(['mean']), '   ')).toEqual({ status: 'fail', message: MESSAGES.EMPTY_ATTEMPT });
  });
});
