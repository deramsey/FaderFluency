import { describe, expect, it } from 'vitest';
import { createInitialState, reduceEditorState } from '../../src/editor/state';
import { mapValidation } from '../../src/editor/validation';

describe('Phase 5 editor state', () => {
  it('adds, moves, duplicates, deletes, and keeps UIDs aligned', () => {
    let state = createInitialState();
    state = reduceEditorState(state, { type: 'addStep' });
    expect(state.lesson.steps).toHaveLength(2);
    expect(state.stepUids).toHaveLength(2);
    state = reduceEditorState(state, { type: 'duplicateStep', index: 0 });
    expect(state.lesson.steps).toHaveLength(3);
    expect(state.stepUids).toHaveLength(3);
    state = reduceEditorState(state, { type: 'moveStep', index: 2, direction: -1 });
    expect(state.selectedStepIndex).toBe(1);
    state = reduceEditorState(state, { type: 'deleteStep', index: 1 });
    expect(state.lesson.steps).toHaveLength(2);
    expect(state.stepUids).toHaveLength(2);
  });

  it('maps validation and random seed', () => {
    let state = createInitialState();
    expect(mapValidation(state.lesson).canExport).toBe(false);
    state = reduceEditorState(state, { type: 'setLessonField', field: 'strategy', value: 'random' });
    expect(state.lesson.strategy).toBe('random');
    expect(state.lesson.seed).toBeDefined();
  });

  it('undo and redo structural edits', () => {
    let state = createInitialState();
    state = reduceEditorState(state, { type: 'addStep' });
    state = reduceEditorState(state, { type: 'undo' });
    expect(state.lesson.steps).toHaveLength(1);
    state = reduceEditorState(state, { type: 'redo' });
    expect(state.lesson.steps).toHaveLength(2);
  });

  it('keeps templates and layout changes dirty for autosave', () => {
    let state = createInitialState();
    state = reduceEditorState(state, { type: 'setLayout', value: 'web' });
    expect(state.layoutKind).toBe('web');
    expect(state.dirty).toBe(true);
    state = reduceEditorState(state, { type: 'applyTemplate', lesson: state.lesson });
    expect(state.dirty).toBe(true);
  });
});
