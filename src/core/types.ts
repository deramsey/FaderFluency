export const STRATEGIES = ['backward', 'forward', 'random', 'chunked', 'hardest-last'] as const;
export type Strategy = (typeof STRATEGIES)[number];

export const CHECK_KINDS = ['answer', 'math', 'keywords', 'pattern', 'test'] as const;
export type CheckKind = (typeof CHECK_KINDS)[number];

export const EXTRA_RUNGS = ['mistake', 'order'] as const;
export type ExtraRung = (typeof EXTRA_RUNGS)[number];

/** Difficulty used by hardest-last when a step has no @difficulty. */
export const DEFAULT_DIFFICULTY = 3;

export interface Check {
  kind: CheckKind;
  /**
   * answer: accepted answers. math: accepted expressions. keywords: required
   * words/phrases (all must appear). pattern: [regex source]. test: [test name].
   */
  values: string[];
  /** answer/keywords only. */
  caseSensitive?: boolean;
  /** answer only: numeric tolerance. */
  tolerance?: number;
  /** pattern only: regex flags. */
  flags?: string;
}

export interface Step {
  title: string;
  work: string;
  why?: string;
  /** Self-explanation prompt; `why` doubles as the model answer when present. */
  explain?: string;
  hint?: string;
  /** 1 (easy) to 5 (hard). */
  difficulty?: number;
  /** Chunk name; steps sharing a name fade together under `chunked`. */
  chunk?: string;
  /** Pinned steps are never blanked. */
  pin: boolean;
  /** Flawed version for the find-the-mistake rung. */
  wrong?: string;
  wrongWhy?: string;
  check?: Check;
}

export interface Lesson {
  title: string;
  subject?: string;
  strategy: Strategy;
  /** Saved so random fading and shuffles are repeatable across exports. */
  seed?: number;
  /** Maximum number of fading levels (see fade.ts). */
  maxRungs?: number;
  extras: ExtraRung[];
  problem: string;
  steps: Step[];
  /** Named code/page tests referenced by `@check test <name>`. */
  tests: Record<string, string>;
}

export type Severity = 'error' | 'warning';

export interface Issue {
  severity: Severity;
  /** Plain-language message that says how to fix the problem. */
  message: string;
  /** 1-based line in the lesson file, when known. */
  line?: number;
  /** 0-based step index, when the problem belongs to a step. */
  step?: number;
  /** Editor field the problem belongs to, e.g. "title", "check". */
  field?: string;
}

export type StepMode = 'shown' | 'student' | 'flawed';
export type RungKind = 'worked' | 'mistake' | 'order' | 'fade';

export interface RungStep {
  /** Index into lesson.steps. */
  stepIndex: number;
  mode: StepMode;
}

export interface Rung {
  /** Position in the ladder, 0-based. */
  index: number;
  kind: RungKind;
  label: string;
  /** Number of steps handed to the student (fade rungs only; 0 otherwise). */
  blanked: number;
  /** Steps in display order. Differs from lesson order on the `order` rung. */
  steps: RungStep[];
}
