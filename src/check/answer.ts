import type { Check } from '../core';
import type { CheckResult } from './index';
import { MESSAGES } from './messages';
import { collapseSpaces, parseNumber, trimAttempt } from './normalize';

export function checkAnswer(check: Check, attempt: string): CheckResult {
  const normAttempt = collapseSpaces(trimAttempt(attempt));
  if (normAttempt === '') {
    return { status: 'fail', message: MESSAGES.EMPTY_ATTEMPT };
  }

  const hasTolerance = check.tolerance !== undefined;
  const attemptNum = hasTolerance ? parseNumber(normAttempt) : null;

  if (hasTolerance && attemptNum === null) {
    return { status: 'fail', message: MESSAGES.NOT_A_NUMBER };
  }

  for (const rawAccepted of check.values) {
    const normAccepted = collapseSpaces(trimAttempt(rawAccepted));

    if (hasTolerance && attemptNum !== null) {
      const acceptedNum = parseNumber(normAccepted);
      if (acceptedNum !== null) {
        const tol = check.tolerance as number;
        const diff = Math.abs(attemptNum - acceptedNum);
        const eps = tol === 0 ? 0 : Number.EPSILON * 4 * Math.max(1, Math.abs(attemptNum), Math.abs(acceptedNum));
        if (diff <= tol + eps) {
          return { status: 'pass', message: MESSAGES.PASS };
        }
        continue;
      }
    }

    if (check.caseSensitive) {
      if (normAttempt === normAccepted) {
        return { status: 'pass', message: MESSAGES.PASS };
      }
    } else if (normAttempt.toLowerCase() === normAccepted.toLowerCase()) {
      return { status: 'pass', message: MESSAGES.PASS };
    }
  }

  return { status: 'fail', message: MESSAGES.WRONG_ANSWER };
}
