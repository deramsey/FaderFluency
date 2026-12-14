import { describe, expect, it } from 'vitest';
import { collapseSpaces, parseNumber, trimAttempt } from '../../src/check';

describe('normalize helpers', () => {
  it('trims leading and trailing whitespace', () => {
    expect(trimAttempt('  hello \t\n ')).toBe('hello');
    expect(trimAttempt('   ')).toBe('');
  });

  it('collapses runs of spaces, newlines, and tabs into one space', () => {
    expect(collapseSpaces('a   b\t\tc\n\nd')).toBe('a b c d');
    expect(collapseSpaces('no-change')).toBe('no-change');
  });

  describe('parseNumber', () => {
    it('accepts integers, decimals, exponents, signs, and valid thousands commas', () => {
      expect(parseNumber('42')).toBe(42);
      expect(parseNumber('-3.5e2')).toBe(-350);
      expect(parseNumber('+0.25')).toBe(0.25);
      expect(parseNumber('.5')).toBe(0.5);
      expect(parseNumber('1,234')).toBe(1234);
      expect(parseNumber('1,234,567.89')).toBe(1234567.89);
      expect(parseNumber('  -1,000  ')).toBe(-1000);
    });

    it('rejects hex, overflow, bad comma groupings, and non-numeric strings', () => {
      expect(parseNumber('0x10')).toBeNull();
      expect(parseNumber('1e999')).toBeNull();
      expect(parseNumber('1,23')).toBeNull();
      expect(parseNumber('1,2345')).toBeNull();
      expect(parseNumber('0,123')).toBeNull();
      expect(parseNumber('')).toBeNull();
      expect(parseNumber('   ')).toBeNull();
      expect(parseNumber('NaN')).toBeNull();
      expect(parseNumber('Infinity')).toBeNull();
      expect(parseNumber('abc')).toBeNull();
    });
  });
});
