import { needsEscape } from './parser';
import type { Check, Lesson } from './types';

const escapeLines = (value: string): string[] => value.split('\n').map((l) => (needsEscape(l) ? `\\${l}` : l));

function textDirective(name: string, value: string | undefined, out: string[], always = false): void {
  if (value === undefined || (value === '' && !always)) return;
  const lines = escapeLines(value);
  // Inline form is only safe when the text needs no escaping (the parser unescapes block lines only).
  const inlineOk = lines.length === 1 && value !== '' && !/^\s/.test(value) && lines[0] === value;
  if (inlineOk) out.push(`@${name} ${lines[0]}`);
  else out.push(`@${name}`, ...lines);
}

function checkLine(c: Check): string {
  if (c.kind === 'pattern') return `@check pattern /${c.values[0]}/${c.flags ?? ''}`;
  if (c.kind === 'test') return `@check test ${c.values[0]}`;
  // Keep legacy @check lines readable and use an explicit format for ambiguous values.
  if (c.values.some((value) => value.trim() !== value || /\|\||[\r\n]/.test(value))) {
    return `@check ${c.kind}-json ${JSON.stringify(c.values)}`;
  }
  return `@check ${c.kind} ${c.values.join(' || ')}`;
}

/** Writes a lesson in the plain-text `@` format. `parseLesson(serializeLesson(x)).lesson` equals x. */
export function serializeLesson(lesson: Lesson): string {
  const out: string[] = [];
  out.push(`@title ${lesson.title}`);
  if (lesson.subject) out.push(`@subject ${lesson.subject}`);
  out.push(`@strategy ${lesson.strategy}`);
  if (lesson.seed !== undefined) out.push(`@seed ${lesson.seed}`);
  if (lesson.maxRungs !== undefined) out.push(`@maxrungs ${lesson.maxRungs}`);
  for (const e of lesson.extras) out.push(`@extra ${e}`);
  textDirective('problem', lesson.problem, out, true);

  for (const s of lesson.steps) {
    out.push('', `@step ${s.title}`);
    textDirective('why', s.why, out);
    textDirective('explain', s.explain, out);
    textDirective('hint', s.hint, out);
    if (s.difficulty !== undefined) out.push(`@difficulty ${s.difficulty}`);
    if (s.chunk) out.push(`@chunk ${s.chunk}`);
    if (s.pin) out.push('@pin');
    if (s.check) {
      out.push(checkLine(s.check));
      if (s.check.caseSensitive) out.push('@case');
      if (s.check.tolerance !== undefined) out.push(`@tolerance ${s.check.tolerance}`);
    }
    textDirective('wrong', s.wrong, out);
    textDirective('wrong-why', s.wrongWhy, out);
    textDirective('work', s.work, out, true);
  }

  for (const [name, body] of Object.entries(lesson.tests)) {
    out.push('', `@test ${name}`, ...escapeLines(body));
  }
  return out.join('\n') + '\n';
}
