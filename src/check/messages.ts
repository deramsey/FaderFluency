export const MESSAGES = {
  EMPTY_ATTEMPT: 'Type an answer first.',
  WRONG_ANSWER: 'Not quite. Check your answer and try again.',
  NOT_A_NUMBER: 'Enter a number.',
  BAD_EXPRESSION: 'That does not look like a valid expression. Check your brackets.',
  NOT_EQUIVALENT: 'That is a valid expression, but it does not match the step.',
  PASS: 'Correct.',
  CHECK_ERROR: 'This check could not run. Use Check my work instead.',
  EXPRESSION_UNCOMPARABLE: 'This expression could not be compared.',
  CODE_TIMEOUT: 'Your code took too long to run (possible infinite loop). Check your loops and try again.',
} as const;

export function missingKeywordsMessage(missing: readonly string[]): string {
  return `Not quite. Your answer should mention: ${missing.join(', ')}.`;
}
