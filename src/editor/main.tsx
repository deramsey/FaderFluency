import React, { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { STRATEGIES, buildRungs } from '../core';
import type { Check, CheckKind, Step } from '../core';
import { runCheck } from '../check';
import { exportPrintableHtml, exportScormZip, exportStandaloneHtml } from '../export';
import type { StandaloneExportOptions } from '../export';
import { downloadArtifact, downloadLesson, readLessonFile } from './download';
import { BrandLockup, Icon, Illustration, SpriteHost } from './graphics';
import { createInitialState, reduceEditorState } from './state';
import { mapValidation } from './validation';
import { loadDraft, saveDraft } from './storage';
import { annotatedProceduralTemplate, annotatedWebTemplate, getBlankLesson, sampleLessons } from './templates';
import '../../graphics/palette.css';
import './styles.css';

const strategyHelp: Record<string, string> = {
  backward: 'Blanks the last step first so students always see how the solution starts.',
  forward: 'Blanks the first step first for procedures where setup is the hard part.',
  random: 'Blanks steps in a repeatable shuffled order.',
  chunked: 'Blanks steps with the same chunk name together.',
  'hardest-last': 'Blanks easier steps first using difficulty ratings.',
};

const strategyIcon: Record<string, string> = {
  backward: 'ff-fade-backward',
  forward: 'ff-fade-forward',
  random: 'ff-fade-random',
  chunked: 'ff-fade-chunked',
  'hardest-last': 'ff-fade-hardest-last',
};

const checkIcon: Record<string, string> = {
  '': 'ff-answer-self-check',
  answer: 'ff-answer-text',
  math: 'ff-answer-math',
  keywords: 'ff-answer-keywords',
  pattern: 'ff-answer-pattern',
  test: 'ff-answer-code',
};

function sampleIconFor(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes('blank')) return 'ff-lesson-new';
  if (lower.includes('journal') || lower.includes('account')) return 'ff-sample-accounting';
  if (lower.includes('stat') || lower.includes('deviation')) return 'ff-sample-statistics';
  if (lower.includes('equation') || lower.includes('linear')) return 'ff-sample-equations';
  if (lower.includes('scientific') || lower.includes('method')) return 'ff-sample-scientific-method';
  if (lower.includes('contact') || lower.includes('web')) return 'ff-sample-web-design';
  if (lower.includes('form') || lower.includes('code')) return 'ff-answer-code';
  return 'ff-sample-library';
}

function App() {
  const draft = useMemo(() => loadDraft(), []);
  const [state, dispatch] = useReducer(reduceEditorState, draft, (d) =>
    createInitialState(d?.lesson, d?.exportSettings, d?.layoutKind),
  );
  const layoutKind = state.layoutKind;
  const setLayoutKind = (value: 'auto' | 'text' | 'web') => dispatch({ type: 'setLayout', value });
  const [previewMode, setPreviewMode] = useState<'edit' | 'preview'>('edit');
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewNonce, setPreviewNonce] = useState(0);
  const [previewError, setPreviewError] = useState('');
  const [notice, setNotice] = useState(
    draft ? 'Restored your last draft from this browser · Download a .fader file to keep a permanent copy.' : '',
  );
  const [modal, setModal] = useState<'templates' | 'export' | 'help' | null>(null);
  const [openFileError, setOpenFileError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const validation = mapValidation(state.lesson);
  // A brand-new lesson is empty by definition; hold the error banners back until there is something to check.
  const pristine = !state.lesson.title.trim() && !state.lesson.problem.trim() &&
    state.lesson.steps.every((s) => !s.title.trim() && !s.work.trim());
  const selected = state.lesson.steps[state.selectedStepIndex] ?? (state.lesson.steps[0] as Step);

  useEffect(() => {
    if (!state.dirty) return;
    const timer = setTimeout(() => {
      const ok = saveDraft({ lesson: state.lesson, exportSettings: state.exportSettings, layoutKind });
      if (!ok) setNotice('Autosave is unavailable in this browser. Download your lesson file to keep your work.');
    }, 500);
    return () => clearTimeout(timer);
  }, [state.lesson, state.exportSettings, layoutKind, state.dirty]);

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (state.dirty) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [state.dirty]);

  useEffect(() => {
    if (!validation.canExport) return;
    const timer = setTimeout(() => {
      try {
        const kind = layoutKind === 'auto' ? undefined : layoutKind;
        setPreviewHtml(exportStandaloneHtml(state.lesson, { settings: state.exportSettings, kind }).content as string);
        setPreviewError('');
      } catch (error) {
        // Keep the last good preview, but say why it is out of date.
        setPreviewError(error instanceof Error ? error.message : 'The preview could not be updated.');
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [state.lesson, state.exportSettings, layoutKind, previewNonce, validation.canExport]);

  async function openFile(file: File) {
    const result = await readLessonFile(file);
    if (result.lesson) {
      dispatch({ type: 'openLesson', lesson: result.lesson });
      setOpenFileError('');
      setNotice(result.issues.length
        ? `Opened ${file.name} with warnings:\n${result.issues.join('\n')}`
        : `Opened ${file.name}`);
    } else setOpenFileError(result.issues.join('\n'));
  }

  function jumpToIssue(issue: (typeof validation.issues)[number]) {
    if (issue.step !== undefined) dispatch({ type: 'selectStep', index: issue.step });
    setTimeout(() => {
      const field = issue.field ?? 'title';
      const selector = issue.step === undefined
        ? `[data-field="${field}"]`
        : `[data-step="${issue.step}"][data-field="${field}"]`;
      document.querySelector<HTMLElement>(selector)?.focus();
    }, 0);
  }

  return (
    <div className="editor-shell">
      <SpriteHost />
      <header className="topbar">
        <div className="topbar-brand">
          <BrandLockup />
          {state.lastSavedAt && (
            <span className="save-pill">
              <Icon name="ff-autosaved" size={16} />
              Saved {state.lastSavedAt}
            </span>
          )}
        </div>
        <div className="top-actions">
          <div className="action-group">
          <button type="button" onClick={() => setModal('templates')}>
            <Icon name="ff-sample-library" size={17} />
            Templates
          </button>
          <button type="button" onClick={() => fileRef.current?.click()}>
            <Icon name="ff-lesson-open" size={17} />
            Open .fader
          </button>
          <button
            type="button"
            onClick={() => {
              downloadLesson(state.lesson);
              dispatch({ type: 'markSaved', at: new Date().toLocaleTimeString() });
              setNotice('Downloaded .fader lesson file.');
            }}
          >
            <Icon name="ff-lesson-download" size={17} />
            Save .fader
          </button>
          </div>
          <div className="action-group">
          <button type="button" className="quiet" onClick={() => dispatch({ type: 'undo' })} disabled={!state.undoStack.length}>
            <Icon name="ff-back" size={17} />
            Undo
          </button>
          <button type="button" className="quiet" onClick={() => dispatch({ type: 'redo' })} disabled={!state.redoStack.length}>
            <Icon name="ff-next" size={17} />
            Redo
          </button>
          <button type="button" className="quiet" onClick={() => setModal('help')}>
            <Icon name="ff-why" size={17} />
            Help
          </button>
          </div>
          <button type="button" className="primary" onClick={() => setModal('export')}>
            <Icon name="ff-download" size={17} />
            Export
          </button>
          <input
            ref={fileRef}
            hidden
            type="file"
            accept=".fader,.txt,text/plain"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = ''; // lets the same file be opened again after it changes on disk
              if (file) void openFile(file);
            }}
          />
        </div>
      </header>
      {notice && (
        <div className="notice" role="status">
          <Icon name="ff-autosaved" size={17} />
          <span>{notice}</span>
        </div>
      )}
      {openFileError && (
        <div className="validation-banner error" role="alert">
          <strong>
            <Icon name="ff-validation" size={17} /> Could not open that file
          </strong>
          <pre>{openFileError}</pre>
        </div>
      )}
      <nav className="mobile-tabs" role="tablist" aria-label="Workspace">
        <button type="button" role="tab" aria-selected={previewMode === 'edit'} onClick={() => setPreviewMode('edit')}>
          <Icon name="ff-step-your-turn" size={17} />
          Edit
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={previewMode === 'preview'}
          onClick={() => setPreviewMode('preview')}
        >
          <Icon name="ff-live-preview" size={17} />
          Preview
        </button>
      </nav>
      {!pristine && validation.issues.length > 0 && (
        <aside className="validation-summary" aria-label="Validation summary">
          <strong className="inline-heading">
            <Icon name="ff-validation" size={18} />
            {validation.errors.length} error(s), {validation.warnings.length} warning(s)
          </strong>
          <ul>
            {validation.issues.map((issue, i) => (
              <li key={i}>
                <button type="button" onClick={() => jumpToIssue(issue)}>
                  {issue.message}
                </button>
              </li>
            ))}
          </ul>
        </aside>
      )}
      {!pristine && !validation.canExport && (
        <div className="preview-warning">
          <Icon name="ff-validation" size={17} />
          <span>Fix validation errors to refresh the preview. The last valid preview remains visible.</span>
        </div>
      )}
      {validation.canExport && previewError && (
        <div className="preview-warning" role="alert">
          <Icon name="ff-validation" size={17} />
          <span>The preview is out of date: {previewError}</span>
        </div>
      )}
      <main className={`workspace mode-${previewMode}`}>
        <section className="editor-pane" aria-label="Editor">
          <LessonDetails
            state={state}
            dispatch={dispatch}
            validation={validation}
            layoutKind={layoutKind}
            setLayoutKind={setLayoutKind}
          />
          <div className="step-workspace">
            <StepList state={state} dispatch={dispatch} validation={validation} />
            {selected && (
              <StepEditor
                key={state.stepUids[state.selectedStepIndex]}
                state={state}
                dispatch={dispatch}
                validation={validation}
                step={selected}
              />
            )}
          </div>
        </section>
        <section className="preview-pane" aria-label="Live preview">
          <div className="preview-toolbar">
            <strong className="inline-heading">
              <Icon name="ff-live-preview" size={18} />
              {previewHtml ? `${buildRungs(state.lesson).length} rungs · ${state.lesson.strategy} fading` : 'No valid preview yet'}
            </strong>
            <button type="button" onClick={() => setPreviewNonce((n) => n + 1)}>
              <Icon name="ff-start-over" size={16} />
              Reset preview
            </button>
          </div>
          {previewHtml ? (
            <iframe key={previewNonce} title="Interactive player preview" sandbox="allow-scripts" srcDoc={previewHtml} />
          ) : (
            <div className="preview-empty">
              <Illustration name="compare-output" className="preview-empty-art" />
              <p>Add a title, problem statement, and at least one step with work to preview the interactive player.</p>
            </div>
          )}
        </section>
      </main>
      {modal && (
        <Modal
          title={modal === 'templates' ? 'Choose a template' : modal === 'export' ? 'Export lesson' : 'Fader Fluency help'}
          onClose={() => setModal(null)}
        >
          {modal === 'templates' && (
            <TemplatePicker
              onChoose={(lesson) => {
                dispatch({ type: 'applyTemplate', lesson });
                setModal(null);
              }}
            />
          )}
          {modal === 'export' && (
            <ExportPanel
              state={state}
              layoutKind={layoutKind}
              dispatch={dispatch}
              canExport={validation.canExport}
              onJump={() => {
                setModal(null);
                if (validation.issues[0]) jumpToIssue(validation.issues[0]);
              }}
            />
          )}
          {modal === 'help' && <HelpPanel />}
        </Modal>
      )}
    </div>
  );
}

function InlineIssues({ issues, id }: { issues: Array<{ message: string; severity?: string }>; id: string }) {
  return issues.length ? (
    <div className="inline-issues" id={id}>
      {issues.map((i, n) => (
        <p key={n}>
          <Icon name="ff-validation" size={15} /> {i.severity === 'error' ? 'Error' : 'Warning'}: {i.message}
        </p>
      ))}
    </div>
  ) : null;
}

function LessonDetails({ state, dispatch, validation, layoutKind, setLayoutKind }: any) {
  const lesson = state.lesson;
  return (
    <details className="lesson-details" open>
      <summary className="inline-heading">
        <Icon name="ff-settings" size={17} />
        Lesson details
      </summary>
      <div className="form-grid">
        <label>
          Lesson title
          <input
            data-field="title"
            aria-invalid={validation.lessonField('title').some((i: any) => i.severity === 'error')}
            aria-describedby={validation.lessonField('title').length ? 'lesson-title-issues' : undefined}
            value={lesson.title}
            onChange={(e) => dispatch({ type: 'setLessonField', field: 'title', value: e.target.value })}
          />
          <InlineIssues id="lesson-title-issues" issues={validation.lessonField('title')} />
        </label>
        <label>
          Subject
          <input
            value={lesson.subject ?? ''}
            placeholder="Accounting, Statistics, JavaScript"
            onChange={(e) => dispatch({ type: 'setLessonField', field: 'subject', value: e.target.value })}
          />
        </label>
        <label className="wide">
          Problem statement
          <textarea
            data-field="problem"
            aria-invalid={validation.lessonField('problem').length > 0}
            aria-describedby={validation.lessonField('problem').length ? 'lesson-problem-issues' : undefined}
            value={lesson.problem}
            onChange={(e) => dispatch({ type: 'setLessonField', field: 'problem', value: e.target.value })}
          />
          <InlineIssues id="lesson-problem-issues" issues={validation.lessonField('problem')} />
        </label>
        <label>
          <span className="label-row">
            <Icon name={strategyIcon[lesson.strategy] ?? 'ff-fade-backward'} size={16} />
            Fading strategy
          </span>
          <select
            data-field="strategy"
            value={lesson.strategy}
            onChange={(e) =>
              dispatch({
                type: 'setLessonField',
                field: 'strategy',
                value: e.target.value,
                seedHint: 1000 + Math.floor(Math.random() * 8000),
              })
            }
          >
            {STRATEGIES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <p className="help">{strategyHelp[lesson.strategy]}</p>
        </label>
        {lesson.strategy === 'random' && (
          <label>
            <span className="label-row">
              <Icon name="ff-fade-random" size={16} />
              Random seed
            </span>
            <input
              data-field="seed"
              type="number"
              value={lesson.seed ?? ''}
              onChange={(e) => dispatch({ type: 'setLessonField', field: 'seed', value: e.target.value })}
            />
          </label>
        )}
        <label>
          <span className="label-row">
            <Icon name="ff-rung-cap" size={16} />
            Maximum rungs
          </span>
          <input
            data-field="maxRungs"
            type="number"
            min="1"
            value={lesson.maxRungs ?? ''}
            onChange={(e) => dispatch({ type: 'setLessonField', field: 'maxRungs', value: e.target.value })}
          />
          <p className="help">Leave blank to create one rung per step.</p>
        </label>
        <label>
          <span className="label-row">
            <Icon name="ff-compare-preview" size={16} />
            Lesson layout
          </span>
          <select value={layoutKind} onChange={(e) => setLayoutKind(e.target.value as any)}>
            <option value="auto">Automatic</option>
            <option value="text">Text / math / prose</option>
            <option value="web">Web design</option>
          </select>
        </label>
        <fieldset className="wide extras-fieldset">
          <legend>Extra practice rungs</legend>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={lesson.extras.includes('mistake')}
              onChange={(e) => dispatch({ type: 'setExtra', extra: 'mistake', on: e.target.checked })}
            />
            <Icon name="ff-rung-mistake" size={16} />
            Find the mistake
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={lesson.extras.includes('order')}
              onChange={(e) => dispatch({ type: 'setExtra', extra: 'order', on: e.target.checked })}
            />
            <Icon name="ff-rung-order" size={16} />
            Put the steps in order
          </label>
        </fieldset>
      </div>
    </details>
  );
}

function StepList({ state, dispatch, validation }: any) {
  return (
    <aside className="step-list" aria-label="Steps">
      <ol>
        {state.lesson.steps.map((step: Step, i: number) => (
          <li key={state.stepUids[i]} className={state.selectedStepIndex === i ? 'selected' : ''}>
            <button type="button" className="step-select" onClick={() => dispatch({ type: 'selectStep', index: i })}>
              <span className="step-select-title">
                {step.title || 'Untitled step'}
              </span>
              <span className="step-badges">
                {step.pin && (
                  <small className="step-pill">
                    <Icon name="ff-step-pin" size={13} /> Pinned
                  </small>
                )}
                {validation.stepHasError(i) && (
                  <small className="step-pill-warn">
                    <Icon name="ff-validation" size={13} /> Needs attention
                  </small>
                )}
                {validation.stepHasWarning(i) && <small className="step-pill-warn">Warning</small>}
              </span>
            </button>
            <div className="step-buttons">
              <button
                type="button"
                aria-label={`Move up: ${step.title || 'Untitled step'}`}
                disabled={i === 0}
                onClick={() => dispatch({ type: 'moveStep', index: i, direction: -1 })}
              >
                <Icon name="ff-move-up" size={15} />
              </button>
              <button
                type="button"
                aria-label={`Move down: ${step.title || 'Untitled step'}`}
                disabled={i === state.lesson.steps.length - 1}
                onClick={() => dispatch({ type: 'moveStep', index: i, direction: 1 })}
              >
                <Icon name="ff-move-down" size={15} />
              </button>
              <button
                type="button"
                aria-label={`Duplicate: ${step.title || 'Untitled step'}`}
                onClick={() => dispatch({ type: 'duplicateStep', index: i })}
              >
                Duplicate
              </button>
              <button
                type="button"
                aria-label={`Delete: ${step.title || 'Untitled step'}`}
                disabled={state.lesson.steps.length === 1}
                onClick={() => dispatch({ type: 'deleteStep', index: i })}
              >
                <Icon name="ff-step-delete" size={15} />
                Delete
              </button>
            </div>
          </li>
        ))}
      </ol>
      <button type="button" className="add-step" onClick={() => dispatch({ type: 'addStep' })}>
        <Icon name="ff-step-add" size={17} />
        Add step
      </button>
    </aside>
  );
}

function StepEditor({ state, dispatch, validation, step }: any) {
  const index = state.selectedStepIndex;
  return (
    <div className="step-editor">
      <label>
        Step title
        <input
          data-step={index}
          data-field="title"
          aria-invalid={validation.stepField(index, 'title').some((i: any) => i.severity === 'error')}
          aria-describedby={validation.stepField(index, 'title').length ? `step-${index}-title-issues` : undefined}
          value={step.title}
          onChange={(e) => dispatch({ type: 'setStep', patch: { title: e.target.value } })}
        />
        <InlineIssues id={`step-${index}-title-issues`} issues={validation.stepField(index, 'title')} />
      </label>
      <label>
        Step work
        <textarea
          data-step={index}
          data-field="work"
          aria-invalid={validation.stepField(index, 'work').some((i: any) => i.severity === 'error')}
          aria-describedby={validation.stepField(index, 'work').length ? `step-${index}-work-issues` : undefined}
          rows={8}
          value={step.work}
          onChange={(e) => dispatch({ type: 'setStep', patch: { work: e.target.value } })}
        />
        <InlineIssues id={`step-${index}-work-issues`} issues={validation.stepField(index, 'work')} />
      </label>
      <label>
        <span className="label-row">
          <Icon name="ff-why" size={16} />
          Why this step works
        </span>
        <textarea
          value={step.why ?? ''}
          onChange={(e) => dispatch({ type: 'setStep', patch: { why: e.target.value || undefined } })}
        />
      </label>
      <label>
        <span className="label-row">
          <Icon name="ff-hint" size={16} />
          Hint
        </span>
        <textarea
          value={step.hint ?? ''}
          onChange={(e) => dispatch({ type: 'setStep', patch: { hint: e.target.value || undefined } })}
        />
      </label>
      <CheckEditor step={step} lesson={state.lesson} dispatch={dispatch} />
      <details className="scaffolding-details">
        <summary>Additional scaffolding</summary>
        <div className="scaffolding-grid">
          <label>
            <span className="label-row">
              <Icon name="ff-self-explain" size={16} />
              Self-explanation prompt
            </span>
            <input
              value={step.explain ?? ''}
              onChange={(e) => dispatch({ type: 'setStep', patch: { explain: e.target.value || undefined } })}
            />
          </label>
          <label>
            <span className="label-row">
              <Icon name="ff-rung-mistake" size={16} />
              Find-the-mistake version
            </span>
            <textarea
              value={step.wrong ?? ''}
              onChange={(e) => dispatch({ type: 'setStep', patch: { wrong: e.target.value || undefined } })}
            />
          </label>
          <label>
            Explanation of the flaw
            <textarea
              value={step.wrongWhy ?? ''}
              onChange={(e) => dispatch({ type: 'setStep', patch: { wrongWhy: e.target.value || undefined } })}
            />
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={step.pin}
              onChange={(e) => dispatch({ type: 'setStep', patch: { pin: e.target.checked } })}
            />
            <Icon name="ff-step-pin" size={16} />
            Pin this step
          </label>
          <label>
            <span className="label-row">
              <Icon name="ff-step-difficulty" size={16} />
              Difficulty
            </span>
            <select
              value={step.difficulty ?? ''}
              onChange={(e) =>
                dispatch({ type: 'setStep', patch: { difficulty: e.target.value ? Number(e.target.value) : undefined } })
              }
            >
              <option value="">Not rated</option>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="label-row">
              <Icon name="ff-fade-chunked" size={16} />
              Chunk name
            </span>
            <input
              value={step.chunk ?? ''}
              list="chunk-names"
              onChange={(e) => dispatch({ type: 'setStep', patch: { chunk: e.target.value || undefined } })}
            />
            <datalist id="chunk-names">
              {(
                [
                  ...new Set(
                    state.lesson.steps
                      .map((s: Step) => s.chunk)
                      .filter((name: string | undefined): name is string => Boolean(name)),
                  ),
                ] as string[]
              ).map((name: string) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </label>
        </div>
      </details>
    </div>
  );
}

function CheckEditor({ step, lesson, dispatch }: any) {
  const [attempt, setAttempt] = useState('');
  const [result, setResult] = useState('');
  const check = step.check as Check | undefined;
  async function testCheck() {
    if (!check) return;
    const r = await runCheck(check, attempt, { tests: lesson.tests });
    setResult(r.message);
  }
  function setCheckValue(patch: Partial<Check>) {
    dispatch({ type: 'setStep', patch: { check: { kind: check?.kind ?? 'answer', values: check?.values ?? [''], ...patch } } });
  }
  return (
    <fieldset className="check-editor">
      <legend className="inline-heading">
        <Icon name={checkIcon[check?.kind ?? ''] ?? 'ff-check-answer'} size={17} />
        Answer checking
      </legend>
      <label>
        Check type
        <select
          value={check?.kind ?? ''}
          onChange={(e) => dispatch({ type: 'setCheckKind', kind: (e.target.value || undefined) as CheckKind | undefined })}
        >
          <option value="">Self-check</option>
          <option value="answer">Short answer</option>
          <option value="math">Math expression or equation</option>
          <option value="keywords">Required keywords</option>
          <option value="pattern">Regular expression pattern</option>
          <option value="test">Code or page test</option>
        </select>
      </label>
      {check && check.kind !== 'test' && check.kind !== 'pattern' && (
        <>
          <label>
            Accepted value(s)
            <input
              value={check.values.join(' || ')}
              onChange={(e) =>
                setCheckValue({
                  values: e.target.value
                    .split('||')
                    .map((v) => v.trim())
                    .filter(Boolean),
                })
              }
            />
          </label>
          <p className="help">
            {check.kind === 'math'
              ? 'Use single-letter variables and supported functions.'
              : check.kind === 'keywords'
                ? 'Every required word or phrase must appear.'
                : 'Extra spaces between words are ignored automatically.'}
          </p>
        </>
      )}
      {check?.kind === 'answer' && (
        <>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={Boolean(check.caseSensitive)}
              onChange={(e) => setCheckValue({ caseSensitive: e.target.checked })}
            />
            Case-sensitive
          </label>
          <label>
            Numeric tolerance
            <input
              type="number"
              min="0"
              value={check.tolerance ?? ''}
              onChange={(e) => setCheckValue({ tolerance: e.target.value ? Number(e.target.value) : undefined })}
            />
          </label>
        </>
      )}
      {check?.kind === 'keywords' && (
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={Boolean(check.caseSensitive)}
            onChange={(e) => setCheckValue({ caseSensitive: e.target.checked })}
          />
          Case-sensitive
        </label>
      )}
      {check?.kind === 'pattern' && (
        <label>
          Regex source
          <input
            value={check.values[0] ?? ''}
            onChange={(e) => setCheckValue({ values: [e.target.value], flags: check.flags })}
          />
        </label>
      )}
      {check?.kind === 'test' && (
        <>
          <label>
            Test name
            <input
              value={check.values[0] ?? ''}
              onChange={(e) => dispatch({ type: 'setTestName', name: e.target.value.replace(/\s+/g, '') })}
            />
          </label>
          <label>
            Test body
            <textarea
              rows={5}
              disabled={!check.values[0]}
              placeholder={check.values[0] ? '' : 'Enter a test name first'}
              value={lesson.tests[check.values[0] ?? ''] ?? ''}
              onChange={(e) => dispatch({ type: 'setTestBody', name: check.values[0] ?? '', body: e.target.value })}
            />
          </label>
        </>
      )}
      {check && (
        <details>
          <summary>Try this check</summary>
          <label>
            Sample attempt
            <input value={attempt} onChange={(e) => setAttempt(e.target.value)} />
          </label>
          <button type="button" onClick={() => void testCheck()}>
            <Icon name="ff-run-code" size={16} />
            Test attempt
          </button>
          {result && <p role="status">{result}</p>}
        </details>
      )}
    </fieldset>
  );
}

const FOCUSABLE =
  'button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])';

function Modal({ title, onClose, children }: { title: string; onClose(): void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Move focus into the dialog, and give it back to whatever opened it when the dialog closes.
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    return () => {
      opener?.focus?.();
    };
  }, []);
  function key(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key !== 'Tab') return;
    // The dialog is modal, so Tab must not reach the page behind it.
    const items = [...(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    if (items.length === 0) {
      e.preventDefault();
      return;
    }
    const first = items[0] as HTMLElement;
    const last = items[items.length - 1] as HTMLElement;
    const active = document.activeElement;
    const outside = !ref.current?.contains(active);
    if (e.shiftKey && (active === first || outside)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || outside)) {
      e.preventDefault();
      first.focus();
    }
  }
  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={ref} className="modal" role="dialog" aria-modal="true" aria-label={title} onKeyDown={key}>
        <header>
          <h2>{title}</h2>
          <button type="button" aria-label="Close dialog" onClick={onClose}>
            <Icon name="ff-dismiss" size={16} />
            Close
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}

function TemplatePicker({ onChoose }: { onChoose(l: any): void }) {
  const templates = [
    { name: 'Blank lesson', lesson: getBlankLesson() },
    { name: 'Annotated procedural example', lesson: annotatedProceduralTemplate() },
    { name: 'Annotated code/web example', lesson: annotatedWebTemplate() },
    ...sampleLessons().map((s) => ({ name: s.name, lesson: s.lesson })),
  ];
  return (
    <div className="template-picker">
      <Illustration name="new-lesson" className="modal-hero-art" />
      <div className="template-grid">
        {templates.map((t) => (
          <button type="button" key={t.name} className="template-card" onClick={() => onChoose(t.lesson)}>
            <Icon name={sampleIconFor(t.name)} size={20} />
            <span>{t.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function ExportPanel({ state, layoutKind, dispatch, canExport, onJump }: any) {
  const rungLabels = buildRungs(state.lesson).map((r, i) => ({ i, label: r.label }));
  const settings = state.exportSettings;
  const playerOptions: StandaloneExportOptions = { settings, kind: layoutKind === 'auto' ? undefined : layoutKind };
  const [scormBusy, setScormBusy] = useState(false);
  const [exportStatus, setExportStatus] = useState('');
  const [exported, setExported] = useState(false);

  function standalone() {
    if (!canExport) return;
    try {
      const artifact = exportStandaloneHtml(state.lesson, playerOptions);
      downloadArtifact(artifact);
      setExported(true);
      setExportStatus(`Downloaded ${artifact.filename} (${(artifact.bytes / 1024).toFixed(1)} KB).`);
    } catch (error) {
      setExportStatus(error instanceof Error ? error.message : 'Could not create the player.');
    }
  }

  function printable() {
    if (!canExport) return;
    try {
      const artifact = exportPrintableHtml(state.lesson, {
        startRung: settings.startRung,
        includeHints: settings.hintsEnabled,
        includeExplainPrompts: true,
      });
      downloadArtifact(artifact);
      setExported(true);
      setExportStatus(`Downloaded ${artifact.filename}.`);
    } catch (error) {
      setExportStatus(error instanceof Error ? error.message : 'Could not create the worksheets.');
    }
  }

  async function scorm() {
    if (!canExport || scormBusy) return;
    setScormBusy(true);
    setExportStatus('Preparing the SCORM package…');
    try {
      const artifact = await exportScormZip(state.lesson, playerOptions);
      downloadArtifact(artifact);
      setExported(true);
      setExportStatus(`Downloaded ${artifact.filename}.`);
    } catch (error) {
      setExportStatus(error instanceof Error ? error.message : 'Could not create the SCORM package.');
    } finally {
      setScormBusy(false);
    }
  }

  return (
    <div className="export-panel">
      {!canExport && (
        <div className="export-blocked">
          <p>
            <Icon name="ff-validation" size={16} /> The lesson has validation errors.
          </p>
          <button type="button" onClick={onJump}>
            Jump to first error
          </button>
        </div>
      )}
      <label>
        <span className="label-row">
          <Icon name="ff-support-level" size={16} />
          Starting support level
        </span>
        <select
          value={Math.min(settings.startRung, Math.max(0, rungLabels.length - 1))}
          onChange={(e) => dispatch({ type: 'setExportSettings', patch: { startRung: Number(e.target.value) } })}
        >
          {rungLabels.map((r) => (
            <option key={r.i} value={r.i}>
              {r.label}
            </option>
          ))}
        </select>
      </label>
      <label className="checkbox-row">
        <input
          type="checkbox"
          checked={settings.hintsEnabled}
          onChange={(e) => dispatch({ type: 'setExportSettings', patch: { hintsEnabled: e.target.checked } })}
        />
        <Icon name="ff-hint" size={16} />
        Allow hints
      </label>
      <label className="checkbox-row">
        <input
          type="checkbox"
          checked={settings.adaptiveEnabled}
          onChange={(e) => dispatch({ type: 'setExportSettings', patch: { adaptiveEnabled: e.target.checked } })}
        />
        <Icon name="ff-support-less" size={16} />
        Adaptive pacing offers
      </label>
      <fieldset>
        <legend>When Check reveals the answer</legend>
        <label className="checkbox-row">
          <input
            type="radio"
            name="reveal"
            checked={settings.revealMode === 'immediate'}
            onChange={() => dispatch({ type: 'setExportSettings', patch: { revealMode: 'immediate' } })}
          />
          Immediately
        </label>
        <label className="checkbox-row">
          <input
            type="radio"
            name="reveal"
            checked={settings.revealMode === 'after-attempt'}
            onChange={() => dispatch({ type: 'setExportSettings', patch: { revealMode: 'after-attempt' } })}
          />
          Only after an attempt
        </label>
      </fieldset>
      <p className="practice-notice">
        <strong>Practice only:</strong> checks run in the student&apos;s browser and accepted answers live in the
        exported page source.
      </p>
      <button type="button" className="primary" disabled={!canExport} onClick={standalone}>
        <Icon name="ff-export-html" size={18} />
        Download Standalone HTML Player
      </button>
      <button type="button" disabled={!canExport} onClick={printable}>
        <Icon name="ff-export-print" size={18} />
        Download Printable Worksheets
      </button>
      <button type="button" disabled={!canExport || scormBusy} onClick={() => void scorm()}>
        <Icon name="ff-export-scorm" size={18} />
        Download SCORM 1.2 Package (Canvas)
      </button>
      <p className="help">
        Canvas can restore the learner&apos;s step and support level. Learners re-enter typed answers after reopening.
      </p>
      {exportStatus && (
        <div className="export-status" role="status">
          {exported && <Illustration name="lesson-complete" className="export-complete-art" />}
          <p>{exportStatus}</p>
        </div>
      )}
      <div className="disabled-exports">
        <button type="button" disabled>
          <Icon name="ff-export-h5p" size={18} />
          H5P package (.h5p) — Coming in Phase 7
        </button>
      </div>
    </div>
  );
}

function HelpPanel() {
  return (
    <div className="help-panel">
      <h3>How fading works</h3>
      <p>Backward fading blanks the last step first so novices always see how the solution begins. Extra rungs provide mistake and ordering practice.</p>
      <Illustration name="fading-ladder" className="help-art" />
      <h3>Step boundaries</h3>
      <p>Aim for one idea or action per step. Split steps over 25 lines and merge very small steps.</p>
      <h3>Web design live preview</h3>
      <p>Lessons with code or page tests automatically display the student&apos;s code, live preview, and target result side by side.</p>
      <Illustration name="compare-output" className="help-art" />
      <h3>Math expressions</h3>
      <p>Use single-letter variables; adjacent letters mean multiplication. Supported functions: sqrt, abs, ln, log, sin, cos, tan, exp.</p>
      <p>Math checks compare values at sampled inputs. If only one expression is defined at a sample, the answers do not match.</p>
      <p className="practice-notice">
        <strong>Practice-only disclosure:</strong> accepted answers and tests are visible in exported page source; use
        Fader Fluency for formative practice, not graded high-stakes exams. Code running in the student&rsquo;s browser can
        also report its own result, so treat a SCORM score as practice credit, not a secure grade.
      </p>
      <h3>Code and page tests</h3>
      <p>
        A test can call a student&rsquo;s function with <code>t.call(&apos;name&apos;, args)</code> when it was written as a
        function declaration. For a function written as <code>const name = ...</code>, call it directly by name in the test.
      </p>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
