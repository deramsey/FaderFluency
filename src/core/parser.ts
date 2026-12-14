import { CHECK_KINDS, EXTRA_RUNGS, STRATEGIES } from './types';
import type { Check, CheckKind, ExtraRung, Issue, Lesson, Step, Strategy } from './types';
import { validateLesson } from './validate';

type Scope = 'lesson' | 'step' | 'step-start' | 'test';
type Shape = 'text' | 'line' | 'flag' | 'test';
interface Spec {
  scope: Scope;
  shape: Shape;
  /** May appear more than once in the same scope. */
  repeatable?: boolean;
}

/**
 * Every directive the format knows. Only these, at the start of a line, are
 * read as directives; any other line (including `@Component` or `@param`) is
 * ordinary text inside the block above it.
 */
export const DIRECTIVES: Readonly<Record<string, Spec>> = {
  title: { scope: 'lesson', shape: 'line' },
  subject: { scope: 'lesson', shape: 'line' },
  strategy: { scope: 'lesson', shape: 'line' },
  seed: { scope: 'lesson', shape: 'line' },
  maxrungs: { scope: 'lesson', shape: 'line' },
  extra: { scope: 'lesson', shape: 'line', repeatable: true },
  problem: { scope: 'lesson', shape: 'text' },
  test: { scope: 'test', shape: 'test', repeatable: true },
  step: { scope: 'step-start', shape: 'line', repeatable: true },
  why: { scope: 'step', shape: 'text' },
  explain: { scope: 'step', shape: 'text' },
  hint: { scope: 'step', shape: 'text' },
  work: { scope: 'step', shape: 'text' },
  wrong: { scope: 'step', shape: 'text' },
  'wrong-why': { scope: 'step', shape: 'text' },
  difficulty: { scope: 'step', shape: 'line' },
  chunk: { scope: 'step', shape: 'line' },
  pin: { scope: 'step', shape: 'flag' },
  check: { scope: 'step', shape: 'line' },
  case: { scope: 'step', shape: 'flag' },
  tolerance: { scope: 'step', shape: 'line' },
};

const NAME = '([a-z][a-z-]*)(?=$|[ \\t])';
export const DIRECTIVE_LINE = new RegExp(`^@${NAME}(.*)$`);
const ESCAPED_LINE = new RegExp(`^\\\\(\\\\*@${NAME}.*)$`);
const NEEDS_ESCAPE = new RegExp(`^\\\\*@${NAME}`);

const isKnown = (name: string) => Object.hasOwn(DIRECTIVES, name);

/** True when a content line would be mistaken for a directive and needs a leading backslash. */
export function needsEscape(line: string): boolean {
  const m = NEEDS_ESCAPE.exec(line);
  return m !== null && isKnown(m[1] as string);
}

type Classified =
  | { type: 'directive'; name: string; rest: string }
  | { type: 'unknown'; name: string }
  | { type: 'content'; text: string };

function classify(raw: string): Classified {
  const esc = ESCAPED_LINE.exec(raw);
  if (esc && isKnown(esc[2] as string)) return { type: 'content', text: esc[1] as string };
  const m = DIRECTIVE_LINE.exec(raw);
  if (m) {
    const name = m[1] as string;
    return isKnown(name) ? { type: 'directive', name, rest: m[2] as string } : { type: 'unknown', name };
  }
  return { type: 'content', text: raw };
}

function distance(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0] as number;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j] as number;
      prev[j] = Math.min(tmp + 1, (prev[j - 1] as number) + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length] as number;
}

function nearestDirective(name: string): string | undefined {
  let best: string | undefined;
  let bestD = 3;
  for (const known of Object.keys(DIRECTIVES)) {
    const d = distance(name, known);
    if (d < bestD) {
      bestD = d;
      best = known;
    }
  }
  return best;
}

interface BodyLine {
  text: string;
  line: number;
}

interface Rec {
  name: string;
  rest: string;
  line: number;
  body: BodyLine[];
}

export interface ParseResult {
  lesson: Lesson;
  issues: Issue[];
  /** True when there are no errors (warnings are allowed). */
  ok: boolean;
}

const blank = (s: string) => s.trim() === '';

function trimBlankLines(lines: string[]): string[] {
  let a = 0;
  let b = lines.length;
  while (a < b && blank(lines[a] as string)) a++;
  while (b > a && blank(lines[b - 1] as string)) b--;
  return lines.slice(a, b);
}

/** Reads the plain-text `@` lesson format. Never throws; problems come back as issues. */
export function parseLesson(source: string): ParseResult {
  const issues: Issue[] = [];
  const err = (message: string, line?: number, field?: string) =>
    issues.push({ severity: 'error', message, ...(line !== undefined && { line }), ...(field && { field }) });
  const warn = (message: string, line?: number) =>
    issues.push({ severity: 'warning', message, ...(line !== undefined && { line }) });

  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const rawLines = text.split('\n');

  // Pass 1: group lines into directive records.
  const recs: Rec[] = [];
  let cur: Rec | undefined;
  rawLines.forEach((raw, idx) => {
    const lineNo = idx + 1;
    const c = classify(raw);
    if (c.type === 'directive') {
      cur = { name: c.name, rest: c.rest, line: lineNo, body: [] };
      recs.push(cur);
      return;
    }
    if (c.type === 'unknown') {
      const multi = cur && (DIRECTIVES[cur.name] as Spec).shape !== 'line' && (DIRECTIVES[cur.name] as Spec).shape !== 'flag';
      if (!multi) {
        const near = nearestDirective(c.name);
        err(`Unknown directive @${c.name}.${near ? ` Did you mean @${near}?` : ''}`, lineNo);
        return;
      }
      // Inside a text block it is ordinary content, but flag likely typos.
      const near = nearestDirective(c.name);
      if (near) warn(`"@${c.name}" is read as plain text, not a directive. If you meant @${near}, fix the spelling; otherwise ignore this.`, lineNo);
      (cur as Rec).body.push({ text: raw, line: lineNo });
      return;
    }
    if (cur) cur.body.push({ text: c.text, line: lineNo });
    else if (!blank(c.text)) err('Text appears before the first directive. Start with @title.', lineNo);
  });

  const lesson: Lesson = { title: '', strategy: 'backward', extras: [], problem: '', steps: [], tests: {} };
  const stepLines: number[] = [];

  const textOf = (rec: Rec): string => {
    const first = blank(rec.rest) ? [] : [rec.rest.replace(/^[ \t]/, '')];
    return trimBlankLines([...first, ...rec.body.map((b) => b.text)]).join('\n');
  };
  const inlineOf = (rec: Rec): string => {
    const stray = rec.body.find((l) => !blank(l.text));
    if (stray) {
      err(`Unexpected text after @${rec.name}: "${stray.text.trim()}". Remove it, or move it to the line that should hold it.`, stray.line);
    }
    return rec.rest.trim();
  };

  let step: Step | undefined;
  let stepSeen = new Set<string>();
  let pendingCase: number | undefined;
  let pendingTol: { line: number; value: number } | undefined;
  const headerSeen = new Set<string>();

  const closeStep = () => {
    if (!step) return;
    if (pendingCase !== undefined) {
      if (step.check) step.check.caseSensitive = true;
      else err('@case needs a @check in the same step.', pendingCase);
    }
    if (pendingTol) {
      if (step.check) step.check.tolerance = pendingTol.value;
      else err('@tolerance needs a @check in the same step.', pendingTol.line);
    }
    pendingCase = undefined;
    pendingTol = undefined;
  };

  const num = (v: string, rec: Rec): number | undefined => {
    if (v !== '' && Number.isFinite(Number(v))) return Number(v);
    err(`@${rec.name} needs a number, but found "${v}".`, rec.line);
    return undefined;
  };

  for (const rec of recs) {
    const spec = DIRECTIVES[rec.name] as Spec;

    if (spec.scope === 'test') {
      closeStep();
      step = undefined;
      const name = rec.rest.trim();
      if (!name) err('@test needs a name, for example "@test emailEmptyShowsError".', rec.line);
      else if (Object.hasOwn(lesson.tests, name)) err(`There are two @test blocks named "${name}". Rename one.`, rec.line);
      else lesson.tests[name] = trimBlankLines(rec.body.map((b) => b.text)).join('\n');
      continue;
    }

    if (spec.scope === 'step-start') {
      closeStep();
      stepSeen = new Set();
      const title = inlineOf(rec);
      if (!title) err('A step needs a title. Write it after @step.', rec.line);
      step = { title, work: '', pin: false };
      lesson.steps.push(step);
      stepLines.push(rec.line);
      continue;
    }

    if (spec.scope === 'lesson') {
      if (lesson.steps.length > 0) {
        err(`@${rec.name} belongs before the first @step. Move it to the top of the file.`, rec.line);
        continue;
      }
      if (!spec.repeatable && headerSeen.has(rec.name)) {
        err(`@${rec.name} appears more than once. Keep only one.`, rec.line);
        continue;
      }
      headerSeen.add(rec.name);
      switch (rec.name) {
        case 'title': lesson.title = inlineOf(rec); break;
        case 'subject': {
          const v = inlineOf(rec);
          if (v) lesson.subject = v;
          break;
        }
        case 'problem': lesson.problem = textOf(rec); break;
        case 'strategy': {
          const v = inlineOf(rec);
          if ((STRATEGIES as readonly string[]).includes(v)) lesson.strategy = v as Strategy;
          else err(`Unknown fading strategy "${v}". Use one of: ${STRATEGIES.join(', ')}.`, rec.line, 'strategy');
          break;
        }
        case 'seed': {
          const n = num(inlineOf(rec), rec);
          if (n !== undefined) lesson.seed = n;
          break;
        }
        case 'maxrungs': {
          const n = num(inlineOf(rec), rec);
          if (n !== undefined) lesson.maxRungs = n;
          break;
        }
        case 'extra': {
          const v = inlineOf(rec);
          if (!(EXTRA_RUNGS as readonly string[]).includes(v)) err(`Unknown extra rung "${v}". Use one of: ${EXTRA_RUNGS.join(', ')}.`, rec.line);
          else if (!lesson.extras.includes(v as ExtraRung)) lesson.extras.push(v as ExtraRung);
          break;
        }
      }
      continue;
    }

    // Step-level directive.
    if (!step) {
      err(`@${rec.name} must come after a @step line.`, rec.line);
      continue;
    }
    if (stepSeen.has(rec.name)) {
      err(`@${rec.name} appears twice in step ${lesson.steps.length}. Keep only one.`, rec.line);
      continue;
    }
    stepSeen.add(rec.name);

    switch (rec.name) {
      case 'work': step.work = textOf(rec); break;
      case 'why': { const v = textOf(rec); if (v) step.why = v; break; }
      case 'explain': { const v = textOf(rec); if (v) step.explain = v; break; }
      case 'hint': { const v = textOf(rec); if (v) step.hint = v; break; }
      case 'wrong': { const v = textOf(rec); if (v) step.wrong = v; break; }
      case 'wrong-why': { const v = textOf(rec); if (v) step.wrongWhy = v; break; }
      case 'chunk': {
        const v = inlineOf(rec);
        if (v) step.chunk = v;
        else err('@chunk needs a name, for example "@chunk setup".', rec.line);
        break;
      }
      case 'difficulty': {
        const n = num(inlineOf(rec), rec);
        if (n !== undefined) {
          if (Number.isInteger(n) && n >= 1 && n <= 5) step.difficulty = n;
          else err('Difficulty must be a whole number from 1 to 5.', rec.line);
        }
        break;
      }
      case 'pin': {
        if (inlineOf(rec)) err('@pin takes no value. Write it on a line by itself.', rec.line);
        step.pin = true;
        break;
      }
      case 'case': {
        if (inlineOf(rec)) err('@case takes no value. Write it on a line by itself.', rec.line);
        pendingCase = rec.line;
        break;
      }
      case 'tolerance': {
        const n = num(inlineOf(rec), rec);
        if (n !== undefined) pendingTol = { line: rec.line, value: n };
        break;
      }
      case 'check': {
        const c = parseCheck(inlineOf(rec), rec.line, err);
        if (c) step.check = c;
        break;
      }
    }
  }
  closeStep();

  for (const issue of validateLesson(lesson)) {
    const line = issue.step !== undefined ? stepLines[issue.step] : undefined;
    issues.push(line !== undefined ? { ...issue, line } : issue);
  }

  return { lesson, issues, ok: !issues.some((i) => i.severity === 'error') };
}

function parseCheck(value: string, line: number, err: (m: string, l?: number, f?: string) => void): Check | undefined {
  const m = /^(\S+)(?:\s+([\s\S]*))?$/.exec(value);
  if (!m) {
    err(`@check needs a type and a value, for example "@check answer 42". Types: ${CHECK_KINDS.join(', ')}.`, line, 'check');
    return undefined;
  }
  const kind = m[1] as string;
  const rest = (m[2] ?? '').trim();
  const jsonKind = /^(answer|math|keywords)-json$/.exec(kind)?.[1] as CheckKind | undefined;
  if (jsonKind) {
    const values = parseJsonValues(rest);
    if (values) return { kind: jsonKind, values };
    err(`The ${kind} check needs a JSON array of strings, for example @check answer-json ["left || right"].`, line, 'check');
    return undefined;
  }
  if (!(CHECK_KINDS as readonly string[]).includes(kind)) {
    err(`Unknown check type "${kind}". Use one of: ${CHECK_KINDS.join(', ')}.`, line, 'check');
    return undefined;
  }
  if (!rest) {
    err(`The ${kind} check needs a value after the type.`, line, 'check');
    return undefined;
  }
  if (kind === 'pattern') {
    const p = /^\/([\s\S]+)\/([a-z]*)$/.exec(rest);
    if (!p) {
      err('A pattern check is written between slashes, for example "@check pattern /^\\d+$/i".', line, 'check');
      return undefined;
    }
    const check: Check = { kind: 'pattern', values: [p[1] as string] };
    if (p[2]) check.flags = p[2];
    return check;
  }
  if (kind === 'test') return { kind: 'test', values: [rest] };
  const values = rest.split('||').map((v) => v.trim()).filter(Boolean);
  return { kind: kind as CheckKind, values };
}

function parseJsonValues(value: string): string[] | undefined {
  try {
    const values: unknown = JSON.parse(value);
    if (Array.isArray(values) && values.every((entry) => typeof entry === 'string')) return values;
  } catch {
    // The caller reports a line-numbered lesson error.
  }
  return undefined;
}
