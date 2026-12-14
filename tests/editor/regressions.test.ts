import { afterEach, describe, expect, it } from 'vitest';
import { coerceLesson, validateLesson } from '../../src/core';
import { createInitialState, reduceEditorState } from '../../src/editor/state';
import { loadDraft, STORAGE_KEY } from '../../src/editor/storage';
import { lesson, step } from '../helpers';

function stateWithTest() {
  const l = lesson([step('A', { check: { kind: 'test', values: ['first'] } }), step('B')], { tests: { first: 'return true;' } });
  return createInitialState(l);
}

describe('lesson edit history', () => {
  it('undoes a title edit before undoing the open action, and can redo the edit', () => {
    const original = lesson([step('First')], { title: 'Original' });
    let state = reduceEditorState(createInitialState(), { type: 'openLesson', lesson: original });
    state = reduceEditorState(state, { type: 'setLessonField', field: 'title', value: 'Edited' });
    state = reduceEditorState(state, { type: 'undo' });
    expect(state.lesson).toEqual(original);
    expect(reduceEditorState(state, { type: 'redo' }).lesson.title).toBe('Edited');
  });

  it('undoes step and test body edits and discards redo after a replacement edit', () => {
    const original = stateWithTest();
    let state = reduceEditorState(original, { type: 'setStep', patch: { work: 'New work' } });
    state = reduceEditorState(state, { type: 'setTestBody', name: 'first', body: 'return false;' });
    state = reduceEditorState(state, { type: 'undo' });
    expect(state.lesson.tests).toEqual(original.lesson.tests);
    expect(state.lesson.steps[0]?.work).toBe('New work');
    state = reduceEditorState(state, { type: 'undo' });
    expect(state.lesson).toEqual(original.lesson);
    state = reduceEditorState(state, { type: 'setStep', patch: { work: 'Replacement' } });
    expect(state.redoStack).toEqual([]);
  });
});

describe('editing test names and bodies', () => {
  it('writes a test body without mutating the previous state', () => {
    const before = stateWithTest();
    const frozenTests = before.lesson.tests;
    const after = reduceEditorState(before, { type: 'setTestBody', name: 'first', body: 'return false;' });
    expect(after.lesson.tests.first).toBe('return false;');
    expect(frozenTests.first).toBe('return true;');
    expect(before.lesson.tests.first).toBe('return true;');
    expect(after.dirty).toBe(true);
  });

  it('carries the body along when a test is renamed, so typing a name never loses it', () => {
    let s = stateWithTest();
    for (const name of ['f', 'fi', 'fin', 'final']) s = reduceEditorState(s, { type: 'setTestName', name });
    expect(s.lesson.steps[0]?.check?.values).toEqual(['final']);
    expect(s.lesson.tests).toEqual({ final: 'return true;' });
  });

  it('keeps the old body when another step still uses it', () => {
    let s = stateWithTest();
    s = reduceEditorState(s, { type: 'setCheckKind', kind: 'test', index: 1 });
    s = reduceEditorState(s, { type: 'setTestName', name: 'first', index: 1 });
    s = reduceEditorState(s, { type: 'setTestName', name: 'second', index: 0 });
    expect(s.lesson.tests.first).toBe('return true;');
    expect(s.lesson.tests.second).toBe('return true;');
  });

  it('never creates an empty-named test', () => {
    let s = stateWithTest();
    s = reduceEditorState(s, { type: 'setTestName', name: '' });
    s = reduceEditorState(s, { type: 'setTestBody', name: '', body: 'x' });
    expect(Object.keys(s.lesson.tests)).not.toContain('');
  });

  it('does nothing for a step that is not a code test', () => {
    const s = createInitialState(lesson([step('A')]));
    expect(reduceEditorState(s, { type: 'setTestName', name: 'x' })).toBe(s);
  });
});

describe('editor reducer stays pure', () => {
  it('takes the random seed from the action, so the same action always gives the same state', () => {
    const s = createInitialState(lesson([step('A'), step('B')]));
    const a = reduceEditorState(s, { type: 'setLessonField', field: 'strategy', value: 'random', seedHint: 4242 });
    const b = reduceEditorState(s, { type: 'setLessonField', field: 'strategy', value: 'random', seedHint: 4242 });
    expect(a.lesson.seed).toBe(4242);
    expect(b.lesson).toEqual(a.lesson);
    expect(validateLesson(a.lesson).filter((i) => i.severity === 'error')).toEqual([]);
  });

  it('keeps an existing seed when switching to random', () => {
    const s = createInitialState(lesson([step('A')], { seed: 7 }));
    expect(reduceEditorState(s, { type: 'setLessonField', field: 'strategy', value: 'random', seedHint: 9 }).lesson.seed).toBe(7);
  });

  it('holds the layout choice in the reducer and resets it when a new lesson opens', () => {
    let s = createInitialState(lesson([step('A')]), undefined, 'web');
    expect(s.layoutKind).toBe('web');
    s = reduceEditorState(s, { type: 'setLayout', value: 'text' });
    expect(s.layoutKind).toBe('text');
    s = reduceEditorState(s, { type: 'openLesson', lesson: lesson([step('B')]) });
    expect(s.layoutKind).toBe('auto');
  });
});

describe('a damaged or old draft cannot crash the editor', () => {
  const store = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  afterEach(() => store.clear());

  const save = (draft: unknown) => store.set(STORAGE_KEY, JSON.stringify(draft));

  it('rebuilds a draft from an older version that lacks newer fields', () => {
    save({ v: 1, lesson: { title: 'Old', strategy: 'backward', problem: 'P', steps: [{ title: 'S', work: 'w' }] }, exportSettings: { startRung: 0 } });
    const draft = loadDraft();
    expect(draft?.lesson.extras).toEqual([]);
    expect(draft?.lesson.tests).toEqual({});
    expect(draft?.lesson.steps[0]?.pin).toBe(false);
    expect(draft?.exportSettings.hintsEnabled).toBe(true);
    expect(draft?.layoutKind).toBe('auto');
  });

  it.each([
    ['not json', '{oops'],
    ['wrong version', JSON.stringify({ v: 2, lesson: {} })],
    ['no steps', JSON.stringify({ v: 1, lesson: { title: 'x', steps: [] }, exportSettings: {} })],
    ['steps not an array', JSON.stringify({ v: 1, lesson: { title: 'x', steps: 'nope' }, exportSettings: {} })],
    ['null', 'null'],
  ])('starts fresh instead of crashing on %s', (_label, raw) => {
    store.set(STORAGE_KEY, raw);
    expect(loadDraft()).toBeNull();
  });

  it('drops values of the wrong type instead of passing them on', () => {
    const l = coerceLesson({
      title: 42, strategy: 'sideways', extras: ['mistake', 'bogus', 'mistake'], problem: 'P', seed: 1.5, maxRungs: 'many',
      tests: { ok: 'return true;', bad: 7 },
      steps: [{ title: 'S', work: 'w', difficulty: 'hard', pin: 'yes', check: { kind: 'wizard', values: ['a'] } }, 'junk', null],
    });
    expect(l).toMatchObject({ title: '', strategy: 'backward', extras: ['mistake'], problem: 'P', tests: { ok: 'return true;' } });
    expect(l?.seed).toBeUndefined();
    expect(l?.maxRungs).toBeUndefined();
    expect(l?.steps).toHaveLength(1);
    expect(l?.steps[0]).toEqual({ title: 'S', work: 'w', pin: false });
  });

  it('keeps a well-formed lesson unchanged', () => {
    const original = lesson([step('A', { check: { kind: 'answer', values: ['x', 'y'], caseSensitive: true, tolerance: 0.5 }, difficulty: 3, chunk: 'c' })], {
      subject: 'S', seed: 3, maxRungs: 2, extras: ['order'],
    });
    expect(coerceLesson(JSON.parse(JSON.stringify(original)))).toEqual(original);
  });
});
