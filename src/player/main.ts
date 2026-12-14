import { runCheck } from '../check';
import { parsePlayerData } from './data';
import type { PlayerData } from './data';
import { createBrowserHost, toSavedState } from './host';
import type { PlayerHost } from './host';
import { el } from './render/dom';
import { createHeader, updateHeader } from './render/header';
import { renderMistakeStep } from './render/mistake';
import { renderNav } from './render/nav';
import { offerText, renderOffer } from './render/offer';
import { renderOrderRung } from './render/order';
import { renderShownStep } from './render/shown';
import { renderStudentStep } from './render/student';
import {
  assembleSandboxBase,
  assembleStudentCode,
  createWebWorkspace,
  isHtmlLesson,
} from './render/web-preview';
import type { WebWorkspaceElements } from './render/web-preview';
import {
  createInitialState,
  getAttempt,
  mistakeKey,
  reducePlayerState,
} from './state';
import type { PlayerAction, PlayerState } from './state';

declare global {
  interface Window {
    __FADER_HOST__?: PlayerHost;
  }
}

function isTextInputElement(target: Element | null): boolean {
  if (!target) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return (target as HTMLElement).isContentEditable === true;
}

export async function mountPlayer(
  container: HTMLElement,
  data: PlayerData,
  host: PlayerHost = window.__FADER_HOST__ ?? createBrowserHost(data),
): Promise<void> {
  const saved = await host.load(data.id);
  let state: PlayerState = createInitialState(data, saved);
  let checkingStep: number | null = null;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let dirty = false;

  const liveRegion = el('div', {
    className: 'sr-only',
    role: 'status',
    'aria-live': 'polite',
    'aria-atomic': 'true',
    'data-testid': 'live-region',
  });

  let announceSeq = 0;
  // A new pacing offer is appended to the next announcement. The offer box itself is rebuilt on
  // every render, and screen readers often ignore a live region that is created with its text.
  let offerNote = '';
  function announce(message: string): void {
    const seq = ++announceSeq;
    const text = offerNote ? `${message} ${offerNote}` : message;
    offerNote = '';
    liveRegion.textContent = '';
    setTimeout(() => {
      if (seq === announceSeq) {
        liveRegion.textContent = text;
      }
    }, 10);
  }

  // Remember which control had focus, so it can be given back after the step panel is rebuilt.
  let lastFocusId: string | undefined;
  container.addEventListener('focusin', (event) => {
    lastFocusId = (event.target as HTMLElement | null)?.dataset?.focusId;
  });

  function flushSave(): void {
    if (saveTimer !== undefined) {
      clearTimeout(saveTimer);
      saveTimer = undefined;
    }
    if (!dirty) return;
    dirty = false;
    host.save(data.id, toSavedState(state));
  }

  function scheduleSave(): void {
    dirty = true;
    if (saveTimer !== undefined) clearTimeout(saveTimer);
    saveTimer = setTimeout(flushSave, 300);
  }

  window.addEventListener('pagehide', (event) => {
    flushSave();
    if (!event.persisted) host.finish?.();
  });
  if (host.finish) {
    // Mobile browsers may hide the document without sending pagehide.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushSave();
    });
  }

  const stepSlot = el('div', { className: 'fader-step-slot' });
  const navSlot = el('div', { className: 'fader-nav-slot' });
  const offerSlot = el('div', { className: 'fader-offer-slot' });
  const webSlot = el('div', { className: 'fader-web-slot' });

  let webWorkspace: WebWorkspaceElements | null = null;

  function currentStepIndex(): number | undefined {
    const rung = data.rungs[state.rung];
    if (!rung || rung.kind === 'order') return undefined;
    return rung.steps[state.position]?.stepIndex;
  }

  function focusStepHeading(): void {
    const heading = stepSlot.querySelector<HTMLElement>('h2[tabindex="-1"]');
    heading?.focus();
  }

  function refreshWebWorkspace(reset = false): void {
    if (data.kind !== 'web') return;
    const stepIdx = currentStepIndex();
    const studentCode = assembleStudentCode(state, data, stepIdx);
    const display = isHtmlLesson(data) ? (studentCode.html ?? '') : (studentCode.js ?? '');
    if (!webWorkspace) {
      webWorkspace = createWebWorkspace(state, data, stepIdx);
      webSlot.replaceChildren(webWorkspace.root);
    } else if (reset) {
      webWorkspace.resetLive(studentCode, display);
    } else {
      webWorkspace.updateLive(studentCode, display);
    }
  }

  function reportVisitedDelta(prevVisited: number[], nextVisited: number[]): void {
    if (nextVisited.length <= prevVisited.length) return;
    for (const idx of nextVisited) {
      if (!prevVisited.includes(idx)) {
        host.report({
          type: 'visited',
          stepIndex: idx,
          visitedCount: nextVisited.length,
          totalSteps: data.steps.length,
        });
      }
    }
  }

  function shouldPersist(prev: PlayerState, next: PlayerState): boolean {
    return (
      prev.rung !== next.rung ||
      prev.position !== next.position ||
      prev.attempts !== next.attempts ||
      prev.visited !== next.visited ||
      prev.order !== next.order
    );
  }

  function dispatch(action: PlayerAction, opts: { rerender?: boolean; focusHeading?: boolean } = {}): void {
    const prev = state;
    state = reducePlayerState(state, action, data);
    if (state.offer && !prev.offer) offerNote = offerText(state.offer.direction);
    reportVisitedDelta(prev.visited, state.visited);
    if (shouldPersist(prev, state)) {
      scheduleSave();
    }
    if (opts.rerender !== false) {
      renderAll();
      if (opts.focusHeading) focusStepHeading();
    }
  }

  async function handleCheck(stepIndex: number): Promise<void> {
    const step = data.steps[stepIndex];
    if (!step?.check) return;
    const attempt = getAttempt(state, stepIndex);
    checkingStep = stepIndex;
    renderStepPanel();

    const env = {
      tests: data.tests,
      timeoutMs: 2000,
      ...(step.check.kind === 'test' ? { sandboxBase: assembleSandboxBase(state, data, stepIndex) } : {}),
    };

    const result = await runCheck(step.check, attempt.text, env);
    checkingStep = null;

    const latestAttempt = getAttempt(state, stepIndex);
    if (latestAttempt.text !== attempt.text) {
      renderStepPanel();
      announce('Your attempt changed while the check was running. Check the latest attempt again.');
      return;
    }

    dispatch({ type: 'recordResult', stepIndex, result });
    if (result.status === 'pass' || result.status === 'fail') {
      host.report({
        type: 'checked',
        stepIndex,
        correct: result.status === 'pass',
        autoChecked: true,
      });
    }

    if (step.check.kind === 'test') {
      refreshWebWorkspace(false);
    }

    const prefix =
      result.status === 'pass'
        ? result.message.startsWith('Correct')
          ? ''
          : 'Correct. '
        : result.status === 'error'
          ? 'Check unavailable: '
          : result.message.startsWith('Not quite')
            ? ''
            : 'Not quite. ';
    announce(`${prefix}${result.message}`);
  }

  const header = createHeader(data, {
    onStartOver() {
      if (saveTimer !== undefined) {
        clearTimeout(saveTimer);
        saveTimer = undefined;
      }
      dirty = false;
      host.clear(data.id);
      state = reducePlayerState(state, { type: 'startOver' }, data);
      if (host.finish) scheduleSave();
      renderAll();
      refreshWebWorkspace(true);
      focusStepHeading();
      announce('Started over.');
    },
    onChangeRung(nextRungIdx: number) {
      const prevRung = data.rungs[state.rung];
      const prevStepIdx = prevRung?.kind === 'order' ? undefined : prevRung?.steps[state.position]?.stepIndex;
      dispatch({ type: 'setRung', index: nextRungIdx }, { rerender: true, focusHeading: false });
      const nextRung = data.rungs[state.rung];
      const nextStepIdx = nextRung?.kind === 'order' ? undefined : nextRung?.steps[state.position]?.stepIndex;

      if (nextRung) {
        const stepChanged =
          prevRung?.kind === 'order' ||
          nextRung.kind === 'order' ||
          prevStepIdx !== nextStepIdx;
        if (stepChanged) {
          focusStepHeading();
        }
        if (nextRung.kind === 'order') {
          announce(`Support level changed to ${nextRung.label}. Reorder the steps.`);
        } else {
          announce(
            `Support level changed to ${nextRung.label}. You are on step ${state.position + 1} of ${nextRung.steps.length}.`,
          );
        }
      }
      refreshWebWorkspace(false);
    },
  });

  function renderStepPanel(): void {
    const rung = data.rungs[state.rung];
    if (!rung) {
      stepSlot.replaceChildren();
      return;
    }

    if (rung.kind === 'order') {
      const card = renderOrderRung(state, data, {
        onReorder(rungIdx, nextOrder, title, newPos, total, focusKey) {
          dispatch({ type: 'reorder', rungIndex: rungIdx, order: nextOrder });
          const target = stepSlot.querySelector<HTMLElement>(`[data-order-focus="${focusKey}"]`);
          target?.focus();
          announce(`'${title}' moved to position ${newPos} of ${total}.`);
        },
        onCheckOrder(rungIdx) {
          dispatch({ type: 'checkOrder', rungIndex: rungIdx });
          const res = state.orderChecked[rungIdx];
          if (res) {
            announce(
              res.correct
                ? `Correct. All ${res.total} steps are in the right order.`
                : `Not quite. ${res.rightCount} of ${res.total} steps are in the right place.`,
            );
          }
        },
        onRevealOrder(rungIdx) {
          dispatch({ type: 'revealOrder', rungIndex: rungIdx });
          announce('Correct order shown.');
        },
      });
      stepSlot.replaceChildren(card);
      return;
    }

    const rungStep = rung.steps[state.position];
    const step = rungStep ? data.steps[rungStep.stepIndex] : undefined;
    if (!rungStep || !step) {
      stepSlot.replaceChildren();
      return;
    }

    const stepIndex = rungStep.stepIndex;
    // The mistake rung keeps its own attempt so it never pre-fills or reveals a later fade rung.
    const attempt = getAttempt(state, rungStep.mode === 'flawed' ? mistakeKey(stepIndex) : stepIndex);

    let card: HTMLElement;
    if (rungStep.mode === 'shown') {
      card = renderShownStep(step, stepIndex, attempt, data, {
        onTypeExplanation(idx, text) {
          dispatch({ type: 'typeExplanation', stepIndex: idx, text }, { rerender: false });
        },
        onRevealExplanation(idx) {
          dispatch({ type: 'revealExplanation', stepIndex: idx });
          announce('Model answer shown.');
        },
      });
    } else if (rungStep.mode === 'flawed') {
      card = renderMistakeStep(step, stepIndex, attempt, data, {
        onTypeAttempt(idx, text) {
          dispatch({ type: 'typeAttempt', stepIndex: mistakeKey(idx), text }, { rerender: false });
        },
        onReveal(idx) {
          dispatch({ type: 'reveal', stepIndex: mistakeKey(idx) });
          announce('Corrected step revealed.');
        },
        onSelfRate(idx, rating) {
          dispatch({ type: 'selfRate', stepIndex: mistakeKey(idx), rating });
          host.report({
            type: 'checked',
            stepIndex: idx,
            correct: rating === 'got-it',
            autoChecked: false,
          });
          announce(rating === 'got-it' ? 'Marked as I got it.' : 'Marked as Not yet.');
        },
      });
    } else {
      card = renderStudentStep(
        step,
        stepIndex,
        attempt,
        data,
        {
          onTypeAttempt(idx, text) {
            dispatch({ type: 'typeAttempt', stepIndex: idx, text }, { rerender: false });
            if (data.kind === 'web' && webWorkspace) {
              const studentCode = assembleStudentCode(state, data, idx);
              const display = isHtmlLesson(data) ? (studentCode.html ?? '') : (studentCode.js ?? '');
              webWorkspace.codePreviewEl.textContent = display || '// Your code will appear here';
            }
          },
          onOpenHint(idx) {
            dispatch({ type: 'openHint', stepIndex: idx });
            stepSlot.querySelector<HTMLElement>('.fader-hint')?.focus();
            announce(`Hint: ${step.hint ?? ''}`);
          },
          onCheck(idx) {
            void handleCheck(idx);
          },
          onReveal(idx) {
            dispatch({ type: 'reveal', stepIndex: idx });
            announce('Original step revealed for comparison.');
          },
          onSelfRate(idx, rating) {
            dispatch({ type: 'selfRate', stepIndex: idx, rating });
            host.report({
              type: 'checked',
              stepIndex: idx,
              correct: rating === 'got-it',
              autoChecked: false,
            });
            announce(rating === 'got-it' ? 'Marked as I got it.' : 'Marked as Not yet.');
          },
          onRunPreview() {
            refreshWebWorkspace(false);
            announce('Live preview updated.');
          },
          onResetPreview() {
            refreshWebWorkspace(true);
            announce('Preview reset.');
          },
        },
        checkingStep === stepIndex,
      );
    }

    stepSlot.replaceChildren(card);
  }

  function stepMove(direction: 'next' | 'back'): void {
    const rung = data.rungs[state.rung];
    if (!rung || rung.kind === 'order') return;
    const prevPos = state.position;
    dispatch({ type: direction }, { rerender: true, focusHeading: true });
    if (state.position !== prevPos) {
      const rs = rung.steps[state.position];
      const step = rs ? data.steps[rs.stepIndex] : undefined;
      announce(`Step ${state.position + 1} of ${rung.steps.length}${step ? `: ${step.title}` : ''}`);
    }
  }

  /**
   * Rebuilding the panel destroys the focused button, which drops focus to the page body.
   * Put it back on the same control (or the thing that replaced it), unless a check is running.
   */
  function restoreFocus(): void {
    const id = lastFocusId;
    if (!id || checkingStep !== null) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const target = container.querySelector<HTMLElement>(`[data-focus-id="${id}"]`);
    if (target && !(target as HTMLButtonElement).disabled) {
      target.focus();
      return;
    }
    const replacement = container.querySelector<HTMLElement>(`[data-focus-after="${id}"]`);
    (replacement ?? stepSlot.querySelector<HTMLElement>('h2[tabindex="-1"]'))?.focus();
  }

  function renderAll(): void {
    updateHeader(header, state, data);
    renderStepPanel();
    navSlot.replaceChildren(
      renderNav(state, data, {
        onBack: () => stepMove('back'),
        onNext: () => stepMove('next'),
      }),
    );
    offerSlot.replaceChildren(
      renderOffer(state.offer, {
        onAccept() {
          const targetRung = state.offer ? data.rungs[state.offer.toRung] : undefined;
          dispatch({ type: 'acceptOffer' }, { rerender: true, focusHeading: true });
          refreshWebWorkspace(false);
          if (targetRung) {
            announce(
              `Support level changed to ${targetRung.label}. You are on step ${state.position + 1} of ${targetRung.steps.length}.`,
            );
          }
        },
        onDismiss() {
          dispatch({ type: 'dismissOffer' });
          announce('Offer dismissed.');
        },
      }),
    );
    restoreFocus();
  }

  document.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    if (isTextInputElement(document.activeElement)) return;
    const rung = data.rungs[state.rung];
    if (!rung || rung.kind === 'order') return;
    if (e.key === 'ArrowRight' && state.position < rung.steps.length - 1) {
      e.preventDefault();
      stepMove('next');
    } else if (e.key === 'ArrowLeft' && state.position > 0) {
      e.preventDefault();
      stepMove('back');
    }
  });

  const main = el(
    'main',
    { className: 'fader-player' },
    header.root,
    stepSlot,
    navSlot,
    offerSlot,
    data.kind === 'web' ? webSlot : null,
    liveRegion,
  );

  container.replaceChildren(main);
  renderAll();
  if (data.kind === 'web') {
    refreshWebWorkspace(false);
  }

  // Report initial visited step(s).
  for (const idx of state.visited) {
    host.report({
      type: 'visited',
      stepIndex: idx,
      visitedCount: state.visited.length,
      totalSteps: data.steps.length,
    });
  }
  if (host.finish) scheduleSave();
}

function boot(): void {
  const dataEl = document.getElementById('fader-data');
  if (!dataEl || !dataEl.textContent) return;
  let data: PlayerData;
  try {
    data = parsePlayerData(dataEl.textContent);
  } catch {
    return;
  }

  const staticEl = document.getElementById('fader-static');
  if (staticEl) staticEl.remove();

  let appEl = document.getElementById('fader-app');
  if (!appEl) {
    appEl = document.createElement('div');
    appEl.id = 'fader-app';
    document.body.appendChild(appEl);
  }

  void mountPlayer(appEl, data);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
}
