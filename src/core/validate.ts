import { parseMath } from '../check/math/parse';
import { CHECK_KINDS, EXTRA_RUNGS, STRATEGIES } from './types';
import type { Issue, Lesson } from './types';

const LONG_STEP_LINES = 25;
const SHORT_STEP_CHARS = 3;

/**
 * Checks a lesson object. The parser runs this after reading a file, and the
 * editor runs it on the lesson it is building, so both report the same problems.
 */
export function validateLesson(lesson: Lesson): Issue[] {
  const issues: Issue[] = [];
  const err = (message: string, extra: Partial<Issue> = {}) =>
    issues.push({ severity: 'error', message, ...extra });
  const warn = (message: string, extra: Partial<Issue> = {}) =>
    issues.push({ severity: 'warning', message, ...extra });

  if (!lesson.title.trim()) err('Add a title for the lesson (@title).', { field: 'title' });
  if (!lesson.problem.trim()) err('Add the problem statement (@problem).', { field: 'problem' });
  if (lesson.steps.length === 0) err('Add at least one step (@step).', { field: 'steps' });

  if (!STRATEGIES.includes(lesson.strategy)) {
    err(`Unknown fading strategy "${lesson.strategy}". Use one of: ${STRATEGIES.join(', ')}.`, { field: 'strategy' });
  }
  if (lesson.seed !== undefined && !Number.isInteger(lesson.seed)) {
    err('The seed must be a whole number.', { field: 'seed' });
  }
  if (lesson.strategy === 'random' && lesson.seed === undefined) {
    err('Random fading needs a seed so every export fades the same way. Add a line such as "@seed 42".', {
      field: 'seed',
    });
  }
  if (lesson.maxRungs !== undefined && (!Number.isInteger(lesson.maxRungs) || lesson.maxRungs < 1)) {
    err('The maximum rung count must be a whole number of at least 1.', { field: 'maxRungs' });
  }

  const free = lesson.steps.filter((s) => !s.pin);
  if (lesson.steps.length > 0 && free.length === 0) {
    warn('Every step is pinned, so the lesson will have only the fully worked rung. Unpin at least one step.', {
      field: 'pin',
    });
  }
  if (lesson.strategy === 'chunked' && lesson.steps.length > 0 && !lesson.steps.some((s) => s.chunk)) {
    warn('Chunked fading is selected but no step has a @chunk name, so every step fades on its own.', {
      field: 'chunk',
    });
  }
  if (lesson.strategy === 'hardest-last' && lesson.steps.length > 0 && !lesson.steps.some((s) => s.difficulty !== undefined)) {
    warn('Hardest-last fading needs @difficulty ratings (1 to 5). Without them every step counts as equally hard.', {
      field: 'difficulty',
    });
  }
  for (const extra of lesson.extras) {
    if (!EXTRA_RUNGS.includes(extra)) {
      err(`Unknown extra rung "${extra}". Use one of: ${EXTRA_RUNGS.join(', ')}.`, { field: 'extras' });
    }
  }
  if (lesson.extras.includes('mistake') && !lesson.steps.some((s) => s.wrong !== undefined && s.wrong.trim() !== '')) {
    err('The find-the-mistake rung is on, but no step has a flawed version. Add @wrong to at least one step or remove "@extra mistake".', {
      field: 'extras',
    });
  }
  if (lesson.extras.includes('order') && free.length < 2) {
    warn('The put-the-steps-in-order rung needs at least two unpinned steps, so it will be skipped.', {
      field: 'extras',
    });
  }

  const usedTests = new Set<string>();

  lesson.steps.forEach((step, i) => {
    const label = `Step ${i + 1}${step.title.trim() ? ` ("${step.title.trim()}")` : ''}`;
    const at = { step: i };

    if (!step.title.trim()) err(`${label} needs a title. Write it after @step.`, { ...at, field: 'title' });
    if (!step.work.trim()) {
      err(`${label} has no work. Put the solution for this step under @work.`, { ...at, field: 'work' });
    } else {
      const lines = step.work.split('\n').length;
      if (lines > LONG_STEP_LINES) {
        warn(`${label} is ${lines} lines long. Consider splitting it into smaller steps so fading feels gradual.`, {
          ...at,
          field: 'work',
        });
      } else if (step.work.trim().length < SHORT_STEP_CHARS) {
        warn(`${label} has very little work. Merge it into a neighbouring step if it is too small to practise alone.`, {
          ...at,
          field: 'work',
        });
      }
    }

    if (step.difficulty !== undefined && (!Number.isInteger(step.difficulty) || step.difficulty < 1 || step.difficulty > 5)) {
      err(`${label}: difficulty must be a whole number from 1 to 5.`, { ...at, field: 'difficulty' });
    }
    const hasWrong = step.wrong !== undefined && step.wrong.trim() !== '';
    if (step.wrongWhy !== undefined && step.wrongWhy.trim() !== '' && !hasWrong) {
      warn(`${label} explains a flaw (@wrong-why) but has no flawed version (@wrong), so the note will never show.`, {
        ...at,
        field: 'wrong',
      });
    }
    if (hasWrong && (step.wrong as string).trim() === step.work.trim()) {
      warn(`${label}: the flawed version is identical to the correct work, so there is no mistake to find.`, {
        ...at,
        field: 'wrong',
      });
    }

    const c = step.check;
    if (c) {
      const f = { ...at, field: 'check' };
      if (!CHECK_KINDS.includes(c.kind)) {
        err(`${label}: unknown check type "${c.kind}". Use one of: ${CHECK_KINDS.join(', ')}.`, f);
      } else if (c.values.length === 0 || c.values.some((v) => !v.trim())) {
        err(`${label}: the ${c.kind} check needs a value. Write it after the check type; separate alternatives with ||.`, f);
      } else if (c.kind === 'pattern') {
        try {
          new RegExp(c.values[0] as string, c.flags);
        } catch (e) {
          err(`${label}: the pattern is not a valid regular expression (${(e as Error).message}).`, f);
        }
      } else if (c.kind === 'math') {
        for (const value of c.values) {
          try {
            parseMath(value);
          } catch (e) {
            err(`${label}: the accepted expression "${value}" is not valid math (${(e as Error).message}). Fix it so students are not marked wrong by a broken answer key.`, f);
          }
        }
      } else if (c.kind === 'test') {
        const name = c.values[0] as string;
        usedTests.add(name);
        if (!Object.hasOwn(lesson.tests, name)) {
          err(`${label}: the check refers to a test named "${name}", but no "@test ${name}" block exists. Add one at the end of the file.`, f);
        }
      }
      if (c.tolerance !== undefined) {
        if (!Number.isFinite(c.tolerance) || c.tolerance < 0) {
          err(`${label}: tolerance must be a number that is zero or more.`, f);
        } else if (c.kind !== 'answer') {
          warn(`${label}: tolerance only applies to "answer" checks and will be ignored.`, f);
        }
      }
      if (c.caseSensitive && c.kind !== 'answer' && c.kind !== 'keywords') {
        warn(`${label}: @case only applies to "answer" and "keywords" checks and will be ignored.`, f);
      }
    }
  });

  for (const name of Object.keys(lesson.tests)) {
    if (!usedTests.has(name)) warn(`The test "${name}" is defined but no step uses it.`, { field: 'tests' });
  }

  return issues;
}
