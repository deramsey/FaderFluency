import type { Check } from '../core';
import type { CheckResult } from './index';
import { MESSAGES } from './messages';
import { trimAttempt } from './normalize';

const MAX_PATTERN_ATTEMPT_LENGTH = 10_000;

export function checkPattern(check: Check, attempt: string): CheckResult {
  if (attempt.length > MAX_PATTERN_ATTEMPT_LENGTH) {
    return { status: 'error', message: MESSAGES.CHECK_ERROR };
  }

  const trimmed = trimAttempt(attempt);
  if (trimmed === '') {
    return { status: 'fail', message: MESSAGES.EMPTY_ATTEMPT };
  }

  const source = check.values[0];
  if (source === undefined) {
    return { status: 'error', message: MESSAGES.CHECK_ERROR };
  }

  let re: RegExp;
  try {
    re = new RegExp(source, check.flags ?? '');
  } catch {
    return { status: 'error', message: MESSAGES.CHECK_ERROR };
  }

  try {
    return re.test(trimmed)
      ? { status: 'pass', message: MESSAGES.PASS }
      : { status: 'fail', message: MESSAGES.WRONG_ANSWER };
  } catch {
    return { status: 'error', message: MESSAGES.CHECK_ERROR };
  }
}

/**
 * Runs a pattern check in a short-lived worker in browsers so catastrophic
 * backtracking cannot block the player. Falls back to the bounded synchronous
 * check in Node or when Workers are unavailable.
 */
export async function checkPatternAsync(
  check: Check,
  attempt: string,
  timeoutMs = 200,
): Promise<CheckResult> {
  const immediate = checkPattern(check, attempt);
  if (immediate.status !== 'pass' && immediate.status !== 'fail') return immediate;

  if (typeof Worker === 'undefined' || typeof Blob === 'undefined') return immediate;

  const source = check.values[0];
  if (source === undefined) return { status: 'error', message: MESSAGES.CHECK_ERROR };
  const trimmed = trimAttempt(attempt);

  return await new Promise<CheckResult>((resolve) => {
    let worker: Worker | undefined;
    let settled = false;
    const finish = (result: CheckResult) => {
      if (settled) return;
      settled = true;
      worker?.terminate();
      resolve(result);
    };
    const workerSource = `
      self.onmessage = function(event) {
        try {
          var re = new RegExp(event.data.source, event.data.flags);
          self.postMessage({ ok: true, pass: re.test(event.data.attempt) });
        } catch (error) {
          self.postMessage({ ok: false });
        }
      };
    `;
    const blobUrl = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
    worker = new Worker(blobUrl);
    const timer = setTimeout(() => {
      URL.revokeObjectURL(blobUrl);
      finish({ status: 'error', message: MESSAGES.CHECK_ERROR });
    }, Math.max(50, timeoutMs));
    worker.onmessage = (event: MessageEvent<{ ok: boolean; pass: boolean }>) => {
      clearTimeout(timer);
      URL.revokeObjectURL(blobUrl);
      if (!event.data.ok) finish({ status: 'error', message: MESSAGES.CHECK_ERROR });
      else finish({ status: event.data.pass ? 'pass' : 'fail',
        message: event.data.pass ? MESSAGES.PASS : MESSAGES.WRONG_ANSWER });
    };
    worker.onerror = () => {
      clearTimeout(timer);
      URL.revokeObjectURL(blobUrl);
      finish({ status: 'error', message: MESSAGES.CHECK_ERROR });
    };
    worker.postMessage({ source, flags: check.flags ?? '', attempt: trimmed });
  });
}
