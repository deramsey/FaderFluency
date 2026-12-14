import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildRungs, parseLesson, serializeLesson, validateLesson } from '../src/core';
import type { Lesson } from '../src/core';
import { blanks, lesson, step } from './helpers';

const sample = readFileSync(new URL('../examples/handle-form-submit.fader', import.meta.url), 'utf8');
const errors = (src: string) => parseLesson(src).issues.filter((i) => i.severity === 'error');
const minimal = (body: string) => `@title T\n@problem\nP\n\n@step S\n${body}`;

describe('literal answer separators', () => {
  it('round-trips literal pipes, backslashes, and ordinary alternatives together', () => {
    const values = ['left || right', 'left \\|| right', 'plain'];
    const original = lesson([step('A', { check: { kind: 'answer', values, caseSensitive: true } })]);
    const reopened = parseLesson(serializeLesson(original));
    expect(reopened.issues).toEqual([]);
    expect(reopened.lesson).toEqual(original);
  });

  it('keeps reading legacy alternatives and backslashes literally', () => {
    const reopened = parseLesson(minimal('@check answer a\\ || b\n@work A worked step.'));
    expect(reopened.lesson.steps[0]?.check?.values).toEqual(['a\\', 'b']);
  });

  it('rejects malformed JSON alternatives and duplicate check directives', () => {
    expect(errors(minimal('@check answer-json [42]\n@work A worked step.'))[0]?.field).toBe('check');
    expect(errors(minimal('@check answer a\n@check answer-json ["b"]\n@work A worked step.'))[0]?.message).toContain('appears twice');
  });
});

describe('sample lesson from the MVP document', () => {
  const r = parseLesson(sample);

  it('parses with no errors or warnings', () => {
    expect(r.issues).toEqual([]);
    expect(r.ok).toBe(true);
  });

  it('reads header fields', () => {
    expect(r.lesson).toMatchObject({
      title: 'Handle a form submit',
      subject: 'JavaScript',
      strategy: 'backward',
      problem: 'Show an error message when the email field is empty.',
    });
    expect(r.lesson.steps).toHaveLength(4);
  });

  it('reads step fields', () => {
    const [s1, s2, s3, s4] = r.lesson.steps;
    expect(s1).toMatchObject({
      title: 'Select the form',
      why: 'The code needs a reference to the element before it can listen to it.',
      explain: 'Why select the form and not the submit button?',
      work: "const form = document.querySelector('#signup');",
    });
    expect(s2?.difficulty).toBe(2);
    expect(s2?.work).toBe("form.addEventListener('submit', (e) => {");
    expect(s3).toMatchObject({
      hint: 'What does the browser do with a form by default?',
      check: { kind: 'answer', values: ['e.preventDefault()'] },
      wrong: 'e.stopPropagation();',
      wrongWhy: 'stopPropagation does not stop the form from submitting.',
      work: '  e.preventDefault();',
    });
    expect(s4?.check).toEqual({ kind: 'test', values: ['emailEmptyShowsError'] });
    expect(s4?.work).toBe("  if (form.email.value === '') { showError(); }\n});");
    expect(Object.keys(r.lesson.tests)).toEqual(['emailEmptyShowsError']);
  });

  it('produces the five rungs in the document table', () => {
    expect(buildRungs(r.lesson).map(blanks)).toEqual([[], [3], [2, 3], [1, 2, 3], [0, 1, 2, 3]]);
  });

  it('round-trips through the serializer', () => {
    const again = parseLesson(serializeLesson(r.lesson));
    expect(again.issues).toEqual([]);
    expect(again.lesson).toEqual(r.lesson);
  });
});

describe('missing fields', () => {
  it('reports a missing title, problem and steps in plain language', () => {
    const msgs = errors('').map((i) => i.message);
    expect(msgs).toEqual([
      'Add a title for the lesson (@title).',
      'Add the problem statement (@problem).',
      'Add at least one step (@step).',
    ]);
  });

  it('reports a step with no work and gives its line number', () => {
    const r = parseLesson('@title T\n@problem\nP\n\n@step Lonely');
    const issue = r.issues.find((i) => i.field === 'work');
    expect(issue?.message).toContain('Step 1 ("Lonely") has no work');
    expect(issue?.line).toBe(5);
    expect(r.ok).toBe(false);
  });

  it('reports a step with no title', () => {
    expect(errors(minimal('@work\nx\n').replace('@step S', '@step')).map((i) => i.message)).toContain(
      'A step needs a title. Write it after @step.',
    );
  });
});

describe('directive errors', () => {
  it('rejects an unknown directive and suggests the nearest one', () => {
    const msgs = errors('@title T\n@probelm\nP').map((i) => i.message);
    expect(msgs).toContain('Unknown directive @probelm. Did you mean @problem?');
  });

  it('rejects text before the first directive', () => {
    expect(errors('hello\n@title T')[0]?.message).toContain('Text appears before the first directive');
  });

  it('rejects a step directive outside a step', () => {
    expect(errors('@title T\n@hint nope').map((i) => i.message)).toContain('@hint must come after a @step line.');
  });

  it('rejects a lesson directive after the first step', () => {
    expect(errors(minimal('@work\nx\n@subject Late')).map((i) => i.message)).toContain(
      '@subject belongs before the first @step. Move it to the top of the file.',
    );
  });

  it('rejects duplicate directives in one step', () => {
    expect(errors(minimal('@work a\n@work b')).map((i) => i.message)).toContain('@work appears twice in step 1. Keep only one.');
  });

  it('rejects stray text after a one-line directive', () => {
    const msgs = errors(minimal('@work x\n@difficulty 2\nextra words')).map((i) => i.message);
    expect(msgs.some((m) => m.startsWith('Unexpected text after @difficulty'))).toBe(true);
  });

  it('validates difficulty, strategy and numbers', () => {
    expect(errors(minimal('@work x\n@difficulty 9')).map((i) => i.message)).toContain('Difficulty must be a whole number from 1 to 5.');
    expect(errors('@strategy sideways\n').map((i) => i.message)).toContain(
      'Unknown fading strategy "sideways". Use one of: backward, forward, random, chunked, hardest-last.',
    );
    expect(errors('@seed abc').map((i) => i.message)).toContain('@seed needs a number, but found "abc".');
  });

  it('requires a seed for random fading', () => {
    const r = parseLesson(minimal('@work x').replace('@title T', '@title T\n@strategy random'));
    expect(r.issues.map((i) => i.message).join('\n')).toContain('Random fading needs a seed');
  });
});

describe('checks', () => {
  it('parses every check type', () => {
    const parse = (c: string) => parseLesson(minimal(`@work x\n${c}`)).lesson.steps[0]?.check;
    expect(parse('@check answer 4 || four')).toEqual({ kind: 'answer', values: ['4', 'four'] });
    expect(parse('@check math 2(x + 1) || 2x + 2')).toEqual({ kind: 'math', values: ['2(x + 1)', '2x + 2'] });
    expect(parse('@check keywords mean || variance')).toEqual({ kind: 'keywords', values: ['mean', 'variance'] });
    expect(parse('@check pattern /^\\d+$/i')).toEqual({ kind: 'pattern', values: ['^\\d+$'], flags: 'i' });
  });

  it('applies @case and @tolerance to the check, in either order', () => {
    const a = parseLesson(minimal('@work x\n@check answer 3.14\n@tolerance 0.01\n@case')).lesson.steps[0]?.check;
    const b = parseLesson(minimal('@work x\n@case\n@tolerance 0.01\n@check answer 3.14')).lesson.steps[0]?.check;
    expect(a).toEqual({ kind: 'answer', values: ['3.14'], caseSensitive: true, tolerance: 0.01 });
    expect(b).toEqual(a);
  });

  it('errors on bad checks', () => {
    expect(errors(minimal('@work x\n@check wizard abc')).map((i) => i.message)).toContain(
      'Unknown check type "wizard". Use one of: answer, math, keywords, pattern, test.',
    );
    expect(errors(minimal('@work x\n@check answer')).length).toBeGreaterThan(0);
    expect(errors(minimal('@work x\n@check pattern abc')).length).toBeGreaterThan(0);
    expect(errors(minimal('@work x\n@check pattern /(/')).map((i) => i.message).join()).toContain('not a valid regular expression');
    expect(errors(minimal('@work x\n@case')).map((i) => i.message)).toContain('@case needs a @check in the same step.');
  });

  it('errors when a test check has no @test block, warns when a block is unused', () => {
    const r = parseLesson(minimal('@work x\n@check test missing\n\n@test other\nreturn true'));
    expect(r.issues.map((i) => i.message).join('\n')).toContain('no "@test missing" block exists');
    expect(r.issues.map((i) => i.message).join('\n')).toContain('The test "other" is defined but no step uses it');
  });
});

describe('@ characters in content', () => {
  it('keeps unknown @words in code as plain text', () => {
    const r = parseLesson(minimal('@work\n@Component({ selector: "x" })\n  user@example.com\n@param foo\n'));
    expect(r.lesson.steps[0]?.work).toBe('@Component({ selector: "x" })\n  user@example.com\n@param foo');
    expect(r.issues.filter((i) => i.severity === 'error')).toEqual([]);
  });

  it('does not treat a mid-line @directive as a directive', () => {
    const r = parseLesson(minimal('@work a @step b'));
    expect(r.lesson.steps).toHaveLength(1);
    expect(r.lesson.steps[0]?.work).toBe('a @step b');
  });

  it('lets a backslash escape a line that looks like a directive', () => {
    const r = parseLesson(minimal('@work\n\\@work in a doc comment\n\\\\@hint'));
    expect(r.lesson.steps[0]?.work).toBe('@work in a doc comment\n\\@hint');
  });

  it('round-trips content that looks like directives', () => {
    const l: Lesson = lesson([step('S', { work: '@step fake\n\\@hint\n@Component\nplain' })], { problem: '@title nope' });
    const again = parseLesson(serializeLesson(l));
    expect(again.issues).toEqual([]);
    expect(again.lesson).toEqual(l);
  });

  it('warns about a probable typo inside a text block', () => {
    const r = parseLesson(minimal('@work\nok\n@wrok\nmore'));
    expect(r.issues.some((i) => i.severity === 'warning' && i.message.includes('@wrok'))).toBe(true);
    expect(r.ok).toBe(true);
  });
});

describe('whitespace and line endings', () => {
  it('ignores stray blank lines between and inside directives', () => {
    const r = parseLesson('\n\n@title T\n\n\n@problem\n\nP\n\n\n@step S\n\n@work\n\nwork text\n\n\n');
    expect(r.issues).toEqual([]);
    expect(r.lesson.problem).toBe('P');
    expect(r.lesson.steps[0]?.work).toBe('work text');
  });

  it('reads Windows line endings and a BOM exactly like Unix ones', () => {
    const win = '﻿' + sample.replace(/\n/g, '\r\n');
    expect(parseLesson(win)).toEqual(parseLesson(sample));
  });

  it('preserves indentation and blank lines inside work', () => {
    const r = parseLesson(minimal('@work\nif (a) {\n\n  b();\n}'));
    expect(r.lesson.steps[0]?.work).toBe('if (a) {\n\n  b();\n}');
  });

  it('accepts inline and block forms for text directives', () => {
    const a = parseLesson(minimal('@work one line'));
    const b = parseLesson(minimal('@work\none line'));
    expect(a.lesson).toEqual(b.lesson);
  });
});

describe('header options', () => {
  it('reads seed, maxrungs, extras, chunks and pin', () => {
    const r = parseLesson(
      '@title T\n@strategy chunked\n@seed 12\n@maxrungs 3\n@extra mistake\n@extra order\n@problem\nP\n\n@step A\n@chunk setup\n@pin\n@wrong bad\n@work a\n',
    );
    expect(r.ok).toBe(true);
    expect(r.lesson).toMatchObject({ strategy: 'chunked', seed: 12, maxRungs: 3, extras: ['mistake', 'order'] });
    expect(r.lesson.steps[0]).toMatchObject({ chunk: 'setup', pin: true, wrong: 'bad' });
  });

  it('rejects an unknown extra rung and a bad maxrungs', () => {
    expect(errors('@extra bonus').map((i) => i.message)).toContain('Unknown extra rung "bonus". Use one of: mistake, order.');
    expect(errors(minimal('@work x').replace('@title T', '@title T\n@maxrungs 0')).map((i) => i.message)).toContain(
      'The maximum rung count must be a whole number of at least 1.',
    );
  });

  it('errors when the mistake rung is on but no step is flawed', () => {
    const r = parseLesson(minimal('@work x').replace('@title T', '@title T\n@extra mistake'));
    expect(r.issues.map((i) => i.message).join()).toContain('no step has a flawed version');
  });

  it('warns about very long steps', () => {
    const long = Array.from({ length: 30 }, (_, i) => `line ${i}`).join('\n');
    const r = parseLesson(minimal(`@work\n${long}`));
    expect(r.issues.find((i) => i.severity === 'warning')?.message).toContain('30 lines long');
    expect(r.ok).toBe(true);
  });

  it('reports the exact line number for stray text after a skipped unknown directive', () => {
    const r = parseLesson('@title T\n@probelm\nP\n@problem\nReal\n@step S\n@work x');
    const stray = r.issues.find((i) => i.message.startsWith('Unexpected text after @title'));
    expect(stray?.line).toBe(3);
  });

  it('ignores empty optional text directives so round-trip stays lossless', () => {
    const r = parseLesson('@title T\n@subject\n@problem\nP\n\n@step S\n@hint\n@wrong\n@work x');
    expect(r.lesson.subject).toBeUndefined();
    expect(r.lesson.steps[0]?.hint).toBeUndefined();
    expect(r.lesson.steps[0]?.wrong).toBeUndefined();
    expect(parseLesson(serializeLesson(r.lesson)).lesson).toEqual(r.lesson);
  });

  it('validates unknown extra rungs when validateLesson is called directly', () => {
    const bad = lesson([step('A')], { extras: ['bogus' as never] });
    expect(validateLesson(bad).some((i) => i.severity === 'error' && i.message.includes('Unknown extra rung'))).toBe(true);
  });
});
