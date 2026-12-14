import type { Check } from '../core';
import type { CheckResult } from './index';
import { MESSAGES, missingKeywordsMessage } from './messages';
import { collapseSpaces, trimAttempt } from './normalize';

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** True when the entry is a single word (letters, digits or underscore, in any script). */
const SINGLE_WORD = /^[\p{L}\p{N}_]+$/u;

/**
 * Word-boundary match that also works for non-ASCII words ("café"), where `\b` does
 * not. Uses explicit neighbours instead of lookbehind so older Safari versions work.
 */
function containsWord(text: string, word: string, caseSensitive: boolean): boolean {
  const re = new RegExp(`(?:^|[^\\p{L}\\p{N}_])${escapeRegExp(word)}(?![\\p{L}\\p{N}_])`, caseSensitive ? 'u' : 'iu');
  return re.test(text);
}

export function checkKeywords(check: Check, attempt: string): CheckResult {
  const normAttempt = collapseSpaces(trimAttempt(attempt));
  if (normAttempt === '') {
    return { status: 'fail', message: MESSAGES.EMPTY_ATTEMPT };
  }

  const haystack = check.caseSensitive ? normAttempt : normAttempt.toLowerCase();
  const missing: string[] = [];

  for (const rawKeyword of check.values) {
    const kw = collapseSpaces(trimAttempt(rawKeyword));
    if (kw === '') continue;

    let found: boolean;
    if (SINGLE_WORD.test(kw)) {
      found = containsWord(normAttempt, kw, Boolean(check.caseSensitive));
    } else {
      const needle = check.caseSensitive ? kw : kw.toLowerCase();
      found = haystack.includes(needle);
    }

    if (!found) {
      missing.push(kw);
    }
  }

  if (missing.length === 0) {
    return { status: 'pass', message: MESSAGES.PASS };
  }

  return {
    status: 'fail',
    message: missingKeywordsMessage(missing),
    detail: { missing },
  };
}
