import type { Check } from '../core';
import { checkAnswer } from './answer';
import { checkKeywords } from './keywords';
import { checkMath } from './math/equivalent';
import { MESSAGES } from './messages';
import { trimAttempt } from './normalize';
import { checkPattern, checkPatternAsync } from './pattern';
import { runInSandbox, splitAttemptCode } from './sandbox/frame';
import type { SandboxCode } from './sandbox/frame';

export type CheckStatus = 'pass' | 'fail' | 'error';

export interface CheckResult {
  status: CheckStatus;
  /** One short plain-language sentence for the student. */
  message: string;
  /** Optional structured detail for the player to render (e.g. missing keywords or console output). */
  detail?: Record<string, unknown>;
}

export interface CheckEnv {
  /** Lesson-level test bodies, keyed by name (lesson.tests). */
  tests: Record<string, string>;
  /** Wall-clock limit for code/page tests. Default 2000 ms. */
  timeoutMs?: number;
  /** Optional base HTML/CSS/JS scaffolding for code/page tests. */
  sandboxBase?: SandboxCode;
}

export async function runCheck(check: Check, attempt: string, env: CheckEnv): Promise<CheckResult> {
  try {
    if (check.kind === 'pattern') {
      return await checkPatternAsync(check, attempt, env.timeoutMs ?? 200);
    }

    if (trimAttempt(attempt) === '') {
      return { status: 'fail', message: MESSAGES.EMPTY_ATTEMPT };
    }

    switch (check.kind) {
      case 'answer':
        return checkAnswer(check, attempt);
      case 'keywords':
        return checkKeywords(check, attempt);
      case 'math':
        return checkMath(check, attempt);
      case 'test': {
        const testName = check.values[0];
        if (!testName || !Object.hasOwn(env.tests, testName)) {
          return { status: 'error', message: MESSAGES.CHECK_ERROR };
        }
        const testBody = env.tests[testName] as string;
        const code = splitAttemptCode(attempt, env.sandboxBase);
        return await runInSandbox({
          ...code,
          testBody,
          timeoutMs: env.timeoutMs ?? 2000,
        });
      }
      default:
        return { status: 'error', message: MESSAGES.CHECK_ERROR };
    }
  } catch {
    return { status: 'error', message: MESSAGES.CHECK_ERROR };
  }
}

export { MESSAGES, missingKeywordsMessage } from './messages';
export { trimAttempt, collapseSpaces, parseNumber } from './normalize';
export { checkAnswer } from './answer';
export { checkKeywords } from './keywords';
export { checkPattern, checkPatternAsync } from './pattern';
export { tokenizeMath, MathSyntaxError } from './math/tokenize';
export { parseMath, parseMathExpression } from './math/parse';
export { evaluateMath, collectVariables } from './math/evaluate';
export { areMathEquivalent, compareParsedMath, checkMath } from './math/equivalent';
export {
  SANDBOX_CSP,
  instrumentLoopGuard,
  extractFixture,
  buildSandboxDocument,
  splitAttemptCode,
  runInSandbox,
  createPreviewFrame,
  resetFrame,
} from './sandbox/frame';
export type { SandboxCode, SandboxRunOptions } from './sandbox/frame';
export { buildHarnessScript } from './sandbox/harness';
export { runInWorker } from './sandbox/worker';
export type { WorkerRunOptions } from './sandbox/worker';
