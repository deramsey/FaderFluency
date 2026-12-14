import type { Check, Lesson, Step, ExtraRung, Strategy, CheckKind } from '../core';
import { DEFAULT_PLAYER_SETTINGS } from '../player/data';
import type { PlayerSettings } from '../player/data';

export interface EditorStepItem { uid: string; step: Step }
export interface LessonSnapshot { lesson: Lesson; stepUids: string[]; selectedStepIndex: number }
export interface EditorState {
  lesson: Lesson;
  stepUids: string[];
  selectedStepIndex: number;
  exportSettings: PlayerSettings;
  layoutKind: 'auto' | 'text' | 'web';
  dirty: boolean;
  lastSavedAt: string | null;
  undoStack: LessonSnapshot[];
  redoStack: LessonSnapshot[];
}

let uidSeq = 0;
export function createUid(): string { return `step-${++uidSeq}-${Date.now().toString(36)}`; }

export function blankLesson(): Lesson {
  return { title: '', subject: '', strategy: 'backward', extras: [], problem: '', steps: [{ title: '', work: '', pin: false }], tests: {} };
}
export function createInitialState(lesson: Lesson = blankLesson(), exportSettings?: PlayerSettings, layoutKind: EditorState['layoutKind'] = 'auto'): EditorState {
  return { lesson, stepUids: lesson.steps.map(createUid), selectedStepIndex: 0,
    exportSettings: exportSettings ?? { ...DEFAULT_PLAYER_SETTINGS }, layoutKind, dirty: false,
    lastSavedAt: null, undoStack: [], redoStack: [] };
}
export function snapshot(state: EditorState): LessonSnapshot {
  return { lesson: structuredClone(state.lesson), stepUids: [...state.stepUids], selectedStepIndex: state.selectedStepIndex };
}
function withHistory(state: EditorState, lesson: Lesson, uids: string[], selected = state.selectedStepIndex): EditorState {
  return { ...state, lesson, stepUids: uids, selectedStepIndex: selected, dirty: true, redoStack: [],
    undoStack: [...state.undoStack, snapshot(state)].slice(-50) };
}
function updateStep(state: EditorState, patch: Partial<Step>, index = state.selectedStepIndex): EditorState {
  if (!state.lesson.steps[index]) return state;
  const steps = state.lesson.steps.map((s, i) => i === index ? { ...s, ...patch } : s);
  return withHistory(state, { ...state.lesson, steps }, state.stepUids);
}

export type EditorAction =
  /** `seedHint` supplies the random seed when strategy becomes 'random' (keeps this reducer pure). */
  | { type: 'setLessonField'; field: 'title'|'subject'|'problem'|'strategy'|'seed'|'maxRungs'; value: unknown; seedHint?: number }
  | { type: 'setTestName'; name: string; index?: number }
  | { type: 'setTestBody'; name: string; body: string }
  | { type: 'setExportSettings'; patch: Partial<PlayerSettings> }
  | { type: 'setLayout'; value: EditorState['layoutKind'] }
  | { type: 'setExtra'; extra: ExtraRung; on: boolean }
  | { type: 'selectStep'; index: number }
  | { type: 'setStep'; patch: Partial<Step>; index?: number }
  | { type: 'setCheckKind'; kind: CheckKind | undefined; index?: number }
  | { type: 'addStep' } | { type: 'duplicateStep'; index: number } | { type: 'deleteStep'; index: number }
  | { type: 'moveStep'; index: number; direction: -1 | 1 }
  | { type: 'openLesson'; lesson: Lesson }
  | { type: 'applyTemplate'; lesson: Lesson }
  | { type: 'undo' } | { type: 'redo' } | { type: 'markSaved'; at: string }
  | { type: 'markDirty'; dirty: boolean };

export function reduceEditorState(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case 'setLessonField': {
      const patch: Partial<Lesson> = { [action.field]: action.field === 'seed' || action.field === 'maxRungs'
        ? (action.value === '' ? undefined : Number(action.value)) : action.value } as Partial<Lesson>;
      if (action.field === 'strategy') patch.strategy = action.value as Strategy;
      if (action.field === 'strategy' && action.value === 'random' && state.lesson.seed === undefined) patch.seed = action.seedHint ?? 1000;
      return withHistory(state, { ...state.lesson, ...patch }, state.stepUids);
    }
    case 'setTestName': {
      const index = action.index ?? state.selectedStepIndex;
      const target = state.lesson.steps[index];
      if (!target?.check || target.check.kind !== 'test') return state;
      const from = target.check.values[0] ?? '';
      const to = action.name;
      if (from === to) return state;
      let tests = state.lesson.tests;
      // Renaming carries the body along, so editing the name never loses what was typed.
      if (from && to && Object.hasOwn(tests, from) && !Object.hasOwn(tests, to)) {
        const usedElsewhere = state.lesson.steps.some((s, i) => i !== index && s.check?.kind === 'test' && s.check.values[0] === from);
        tests = { ...tests, [to]: tests[from] as string };
        if (!usedElsewhere) delete tests[from];
      }
      const steps = state.lesson.steps.map((s, i) => (i === index ? { ...s, check: { ...(s.check as Check), values: [to] } } : s));
      return withHistory(state, { ...state.lesson, steps, tests }, state.stepUids);
    }
    case 'setTestBody': {
      if (!action.name || state.lesson.tests[action.name] === action.body) return state;
      return withHistory(state, { ...state.lesson, tests: { ...state.lesson.tests, [action.name]: action.body } }, state.stepUids);
    }
    case 'setExportSettings': return { ...state, exportSettings: { ...state.exportSettings, ...action.patch }, dirty: true };
    case 'setLayout': return { ...state, layoutKind: action.value, dirty: true };
    case 'setExtra': {
      const extras = action.on ? [...state.lesson.extras, action.extra].filter((v, i, a) => a.indexOf(v) === i)
        : state.lesson.extras.filter((v) => v !== action.extra);
      return withHistory(state, { ...state.lesson, extras }, [...state.stepUids]);
    }
    case 'selectStep': return { ...state, selectedStepIndex: Math.max(0, Math.min(action.index, state.lesson.steps.length - 1)) };
    case 'setStep': return updateStep(state, action.patch, action.index);
    case 'setCheckKind': {
      const index = action.index ?? state.selectedStepIndex;
      const check = action.kind ? { kind: action.kind, values: action.kind === 'test' ? [''] : [''] } : undefined;
      return updateStep(state, { check }, index);
    }
    case 'addStep': {
      const step: Step = { title: '', work: '', pin: false };
      const lesson = { ...state.lesson, steps: [...state.lesson.steps, step] };
      const uids = [...state.stepUids, createUid()];
      return withHistory(state, lesson, uids, lesson.steps.length - 1);
    }
    case 'duplicateStep': {
      const copy = structuredClone(state.lesson.steps[action.index] as Step);
      const steps = [...state.lesson.steps]; steps.splice(action.index + 1, 0, copy);
      const uids = [...state.stepUids]; uids.splice(action.index + 1, 0, createUid());
      return withHistory(state, { ...state.lesson, steps }, uids, action.index + 1);
    }
    case 'deleteStep': {
      if (state.lesson.steps.length <= 1) return state;
      const steps = state.lesson.steps.filter((_, i) => i !== action.index);
      const uids = state.stepUids.filter((_, i) => i !== action.index);
      return withHistory(state, { ...state.lesson, steps }, uids, Math.max(0, Math.min(action.index, steps.length - 1)));
    }
    case 'moveStep': {
      const to = action.index + action.direction;
      if (to < 0 || to >= state.lesson.steps.length) return state;
      const steps = [...state.lesson.steps]; const uids = [...state.stepUids];
      [steps[action.index], steps[to]] = [steps[to] as Step, steps[action.index] as Step];
      [uids[action.index], uids[to]] = [uids[to] as string, uids[action.index] as string];
      return withHistory(state, { ...state.lesson, steps }, uids, to);
    }
    case 'openLesson': return { ...createInitialState(action.lesson, state.exportSettings), dirty: false,
      undoStack: [...state.undoStack, snapshot(state)].slice(-50), redoStack: [] };
    case 'applyTemplate': return { ...createInitialState(action.lesson, state.exportSettings), dirty: true,
      undoStack: [...state.undoStack, snapshot(state)].slice(-50), redoStack: [] };
    case 'undo': {
      const prev = state.undoStack.at(-1); if (!prev) return state;
      return { ...state, lesson: structuredClone(prev.lesson), stepUids: [...prev.stepUids],
        selectedStepIndex: prev.selectedStepIndex, undoStack: state.undoStack.slice(0, -1),
        redoStack: [snapshot(state), ...state.redoStack].slice(0, 50), dirty: true };
    }
    case 'redo': {
      const next = state.redoStack[0]; if (!next) return state;
      return { ...state, lesson: structuredClone(next.lesson), stepUids: [...next.stepUids],
        selectedStepIndex: next.selectedStepIndex, redoStack: state.redoStack.slice(1),
        undoStack: [...state.undoStack, snapshot(state)].slice(-50), dirty: true };
    }
    case 'markSaved': return { ...state, dirty: false, lastSavedAt: action.at };
    case 'markDirty': return { ...state, dirty: action.dirty };
  }
}
