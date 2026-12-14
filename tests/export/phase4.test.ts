import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseLesson, serializeLesson } from '../../src/core';
import { exportPrintableHtml, exportStandaloneHtml, slugifyFilename } from '../../src/export';

describe('Phase 4 sample and exports', () => {
  for (const file of readdirSync(new URL('../../examples/', import.meta.url))) {
    if (!file.endsWith('.fader')) continue;
    it(`${file} parses, round-trips, and exports`, () => {
      const source = readFileSync(new URL(`../../examples/${file}`, import.meta.url), 'utf8');
      const parsed = parseLesson(source);
      expect(parsed.issues).toEqual([]);
      expect(parsed.ok).toBe(true);
      const roundTrip = parseLesson(serializeLesson(parsed.lesson));
      expect(roundTrip.issues).toEqual([]);
      expect(roundTrip.lesson).toEqual(parsed.lesson);
      const stand = exportStandaloneHtml(parsed.lesson);
      expect(stand.bytes).toBeLessThan(150 * 1024);
      expect(stand.content).not.toMatch(/https?:\/\/(?!www\.w3\.org)/i);
      const print = exportPrintableHtml(parsed.lesson);
      expect(print.content).toContain('print-rung');
    });
  }

  it('slugifies filenames and keeps printable export student copy only', () => {
    expect(slugifyFilename('Handle a form submit', '.html')).toBe('handle-a-form-submit.html');
    const source = `@title T
@problem P
@step A
@work
SUPER_SECRET_CORRECT
@wrong WRONG_LEAK
@wrong-why WRONG_WHY_LEAK
@check answer SECRET_ANSWER
`;
    const parsed = parseLesson(source);
    expect(parsed.ok).toBe(true);
    const printed = exportPrintableHtml(parsed.lesson).content as string;
    expect(printed.match(/SUPER_SECRET_CORRECT/g)).toHaveLength(1);
    expect(printed).not.toContain('WRONG_LEAK');
    expect(printed).not.toContain('WRONG_WHY_LEAK');
    expect(printed).not.toContain('SECRET_ANSWER');
  });

  it('does not reveal model answers and includes escaped work in order rungs', () => {
    const source = `@title T
@problem P
@extra order
@step A
@explain Explain A
@why SECRET_MODEL_ANSWER
@work
<b>VISIBLE_IN_ORDER</b>
@step B
@work
Second visible step
`;
    const parsed = parseLesson(source);
    expect(parsed.ok).toBe(true);
    const printed = exportPrintableHtml(parsed.lesson, { includeExplainPrompts: false }).content as string;
    expect(printed).not.toContain('SECRET_MODEL_ANSWER');
    expect(printed).toContain('&lt;b&gt;VISIBLE_IN_ORDER&lt;/b&gt;');
  });
});
