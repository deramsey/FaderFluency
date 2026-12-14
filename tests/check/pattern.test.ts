import { describe, expect, it } from 'vitest';
import { checkPattern, MESSAGES } from '../../src/check';
import type { Check } from '../../src/core';

const pat = (source: string, flags?: string): Check => ({
  kind: 'pattern',
  values: [source],
  ...(flags ? { flags } : {}),
});

describe('checkPattern', () => {
  it('matches anchored and unanchored patterns as written', () => {
    expect(checkPattern(pat('^\\d+$'), '  1234  ').status).toBe('pass');
    expect(checkPattern(pat('^\\d+$'), 'abc 1234').status).toBe('fail');
    expect(checkPattern(pat('\\d+'), 'abc 1234').status).toBe('pass');
  });

  it('applies regex flags', () => {
    expect(checkPattern(pat('^debit$', 'i'), 'DEBIT').status).toBe('pass');
    expect(checkPattern(pat('^debit$'), 'DEBIT').status).toBe('fail');
  });

  it('returns error for an invalid regular expression', () => {
    expect(checkPattern(pat('('), 'abc')).toEqual({
      status: 'error',
      message: MESSAGES.CHECK_ERROR,
    });
  });

  it('returns error for attempts over 10,000 characters', () => {
    const huge = 'a'.repeat(10_001);
    expect(checkPattern(pat('^a+$'), huge)).toEqual({
      status: 'error',
      message: MESSAGES.CHECK_ERROR,
    });
  });

  it('rejects empty attempts', () => {
    expect(checkPattern(pat('.*'), '   ')).toEqual({
      status: 'fail',
      message: MESSAGES.EMPTY_ATTEMPT,
    });
  });
});
