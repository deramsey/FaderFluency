/** Trims leading and trailing whitespace. */
export function trimAttempt(s: string): string {
  return s.trim();
}

/** Replaces runs of whitespace (including newlines and tabs) with a single space. */
export function collapseSpaces(s: string): string {
  return s.replace(/\s+/g, ' ');
}

const COMMA_NUMBER = /^[+-]?[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
const PLAIN_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

/**
 * Parses a decimal or scientific number with optional thousands commas grouped
 * strictly as 1,234,567. Rejects hex/binary/octal, non-finite numbers (e.g.
 * 1e999), and malformed comma groupings.
 */
export function parseNumber(s: string): number | null {
  const trimmed = trimAttempt(s);
  if (trimmed === '') return null;
  if (!COMMA_NUMBER.test(trimmed) && !PLAIN_NUMBER.test(trimmed)) return null;
  const cleaned = trimmed.replace(/,/g, '');
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}
