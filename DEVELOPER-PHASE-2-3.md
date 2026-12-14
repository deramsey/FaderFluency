# Fader Fluency: developer guide for Phases 2 and 3

Phase 2 builds the **check runner**. Phase 3 builds the **step-through player**.
Both are plain TypeScript with no UI framework, and both ship inside the exported player, so everything here must run in a browser with no network.

Companion documents: `Worked-Example Fader MVP.md` (the product spec) and the code in `src/core/` (Phase 1).

---

## 0. Assumptions this guide makes

This guide was written on the assumption that every Phase 0 spike passed. **Re-check each assumption against the real spike results before starting.** If one failed, the section named in the right-hand column changes.

| Spike | Assumed result | If it failed, revisit |
| --- | --- | --- |
| SCORM 1.2 | The LMS exposes `window.API`. `LMSInitialize`, `LMSSetValue`, `LMSCommit` and `LMSFinish` succeed. Completion, score and `cmi.suspend_data` come back on reopen. | 3.8 (host adapter) |
| Sandbox, test A | A Web Worker running `while(true){}` is terminated after 1 s and the page stays responsive. | 2.6 |
| Sandbox, test B | An iframe with `sandbox="allow-scripts"` running `while(true){}` does not freeze the page, and removing the iframe ends it. | 2.6, fallback in 2.6.4 |
| Sandbox, test C | The iframe cannot read the parent DOM, storage or cookies, and cannot reach the network. | 2.6 |
| H5P | An export from the college host was inspected and the library list is known. | Not needed until Phase 7 |

Phase 1 is done and its contract is fixed: `parseLesson`, `serializeLesson`, `validateLesson`, `buildRungs`, and the types in `src/core/types.ts`. Do not change Phase 1 behaviour without updating its tests.

---

## 1. Conventions that apply to both phases

- **Language and tooling.** TypeScript (strict, `noUncheckedIndexedAccess` already on), Vitest for unit tests, Playwright for browser tests.
- **No runtime dependencies in the player bundle.** The check runner and player must not import Node APIs, React or any library that is not inlined into the bundle. The final player is one self-contained HTML file.
- **Pure logic first, DOM second.** Anything that can be a pure function or a reducer is one, so it is testable in Vitest without a browser.
- **Nothing leaves the browser.** No `fetch`, no `XMLHttpRequest`, no external fonts or scripts, anywhere in `src/check` or `src/player`.
- **Plain-language user text.** Every message a student or instructor can see is written to say what to do next, in the style of the Phase 1 validator messages.
- **Accessibility is a requirement, not a polish pass.** Every UI task below has its accessibility criteria listed in its own acceptance criteria.

### New dependencies (dev only)

```
npm i -D esbuild playwright @axe-core/playwright
npx playwright install chromium
```

### New directory layout

```
src/
  core/                 (Phase 1, unchanged)
  check/                (Phase 2)
    index.ts            runCheck() and the public types
    normalize.ts        whitespace and number helpers
    answer.ts           short answer, numeric tolerance
    keywords.ts
    pattern.ts
    math/
      tokenize.ts
      parse.ts          expression -> AST
      evaluate.ts       AST + variable values -> number
      equivalent.ts     compares two expressions or equations
    sandbox/
      frame.ts          runs HTML/CSS/JS in a sandboxed iframe
      harness.ts        the script injected into the frame (test API)
      worker.ts         JS-only fallback (see 2.6.4)
  player/               (Phase 3)
    data.ts             PlayerData type and builder
    state.ts            reducer, actions, selectors (pure)
    adaptive.ts         pacing rules (pure)
    storage.ts          safe localStorage wrapper
    host.ts             PlayerHost interface and the browser-only host
    render/             DOM views, one file per view
    static.ts           pre-rendered fully worked page (no-JS fallback)
    template.html       page shell with inlined CSS and script slots
    styles.css
    main.ts             entry point, wires state + views + host
  build/
    player.mjs          esbuild script: bundles main.ts to one IIFE
    dev-page.mjs        builds a player page from any examples/*.fader
tests/
  check/…               Vitest, one file per module
  player/…              Vitest for state and adaptive
e2e/
  player.spec.ts        Playwright
  a11y.spec.ts          axe scans
```

---

# Phase 2: check runner

## 2.1 Goal

Given a step's `Check` and what the student typed, decide whether it is right, and say why in plain language. Every check runs in the student's browser.

**Gate for Phase 2:** every check type passes its tests, including an infinite-loop test that times out (section 2.8).

## 2.2 Public API

```ts
// src/check/index.ts
import type { Check } from '../core';

export type CheckStatus = 'pass' | 'fail' | 'error';

export interface CheckResult {
  status: CheckStatus;
  /** One short plain-language sentence for the student, e.g. "Not quite: you are missing 'variance'". */
  message: string;
  /** Optional structured detail for the player to render (e.g. which keywords are missing). */
  detail?: Record<string, unknown>;
}

export interface CheckEnv {
  /** Lesson-level test bodies, keyed by name (lesson.tests). */
  tests: Record<string, string>;
  /** Wall-clock limit for code/page tests. Default 2000 ms. */
  timeoutMs?: number;
}

export function runCheck(check: Check, attempt: string, env: CheckEnv): Promise<CheckResult>;
```

Design rules:

- `runCheck` is **always async**, even for checks that could be synchronous. The player has one code path.
- `status: 'error'` means the check itself could not run (a test threw, a pattern is invalid, a test timed out). It is never shown as "wrong". The student sees "This check could not run. Use Check my work instead." and the step falls back to compare-with-original.
- An empty or whitespace-only attempt returns `fail` with the message "Type an answer first." for every check type. It never counts as a pass.
- `runCheck` never throws.

## 2.3 Normalisation helpers (`normalize.ts`)

- `trimAttempt(s)`: trims leading and trailing whitespace.
- `collapseSpaces(s)`: replaces runs of whitespace (including newlines and tabs) with one space. Used for `answer` and `keywords`, not for `pattern` or code.
- `parseNumber(s): number | null`: accepts an optional sign, digits, an optional decimal part, an optional exponent, and thousands commas only when grouped as `1,234,567`. Returns `null` for anything else. No `eval`, no `Number()` on arbitrary strings (so `"0x10"` and `"1e999"` are rejected).

## 2.4 Check types

### 2.4.1 Short answer (`kind: 'answer'`)

Judgement, in order:

1. `trimAttempt` and `collapseSpaces` on the attempt and on each accepted value.
2. If `check.tolerance` is set **and** the attempt and the accepted value both parse as numbers, pass when `|a - b| <= tolerance`.
3. Otherwise compare strings. Case-insensitive unless `check.caseSensitive`.
4. Pass if any accepted value matches.

Notes:
- Tolerance with a non-numeric attempt is a `fail` with "Enter a number."
- Collapsing internal whitespace is a decision this guide makes (the MVP only says "trimming spaces"). It means `e.preventDefault( )` is still different from `e.preventDefault()`, but `a  b` equals `a b`. If an instructor needs exact spacing, they should use a `pattern` check.

### 2.4.2 Keywords (`kind: 'keywords'`)

- Every entry in `values` must appear in the attempt.
- Case-insensitive unless `caseSensitive`.
- An entry that starts and ends with a word character matches on **word boundaries** (`mean` does not match `meaning`). An entry that contains punctuation or spaces matches as a plain substring after `collapseSpaces`.
- Pass only when all are present. On `fail`, `detail.missing` lists the missing entries, and the message names them: "Not quite. Your answer should mention: variance."
- Do not reveal missing entries when `detail`-revealing is turned off by the instructor (future setting). For the MVP always name them, because the hint behaviour is controlled by the reveal setting, not here.

### 2.4.3 Pattern (`kind: 'pattern'`)

- `new RegExp(values[0], flags)`, tested against the trimmed attempt with `.test`.
- The pattern is used as written. Authors anchor with `^` and `$` themselves. The editor (Phase 5) should offer a "match the whole answer" toggle that adds the anchors.
- An invalid pattern returns `status: 'error'`. `validateLesson` already catches this at authoring time, so this is a safety net.
- Attempts longer than 10,000 characters are rejected with `error` to limit pathological backtracking. This only affects the student's own tab, so it is a courtesy and not a security boundary.

### 2.4.4 Math expression (`kind: 'math'`)

Accept any expression equivalent to an accepted one, such as `2(x + 1)` and `2x + 2`. Equivalence is decided by **comparing values at test inputs**, never by symbolic algebra.

**Grammar** (hand-written recursive descent, no `eval` or `Function`):

```
expr     := term (('+' | '-') term)*
term     := unary ((('*' | '/') unary) | implicit)*
implicit := a factor directly following another factor with no operator:
            2x, 2(x+1), (x+1)(x-1), x y, 3sqrt(x)
unary    := ('+' | '-') unary | power
power    := primary ('^' unary)?          // right-associative, so 2^-1 works
primary  := number | variable | constant | call | '(' expr ')'
call     := name '(' expr (',' expr)* ')'
```

- Numbers: integers, decimals, and `.5`.
- Variables: single letters `a`-`z` (case-sensitive), plus multi-letter names are **not** supported, which keeps `xy` meaning `x*y`. Say this in the editor help.
- Constants: `pi`, `e`.
- Functions: `sqrt`, `abs`, `ln`, `log` (base 10), `sin`, `cos`, `tan`, `exp`.
- Accept `×`, `·` and `÷` as aliases for `*` and `/`, and `**` as an alias for `^`.
- Syntax errors return `fail` (not `error`) with a message such as "That does not look like a valid expression. Check your brackets."

**Equivalence (`equivalent.ts`):**

- Collect the variables used by both expressions. If the variable sets differ, they are not equivalent unless the extra variable cancels out. Evaluate over the union.
- Evaluate both at deterministic sample points that include zero, positive and negative integers, and non-integers. Include points where individual variables are zero in multivariable checks.
- Reject a match when one side is finite and the other is undefined or non-finite at the same sample. Skip samples where both sides are non-finite. Require at least six usable samples for expressions or equations with variables. Otherwise return the comparison error.
- Two values match when `|a - b| <= 1e-9 * max(1, |a|, |b|)`.
- Pass only if **every** usable sample matches.

**Equations.** If the attempt and an accepted value each contain exactly one `=`, treat each as `lhs - rhs` and call two equations equivalent when their difference functions are **proportional**: there is a single nonzero constant `k` with `f1 = k * f2` at every usable sample. This accepts `2x + 2 = 8`, `x + 1 = 4` and `x = 3` as one equation (they all reduce to the same solution), and rejects `x = 4`. An expression compared with an equation is never equivalent.

The checker tests numerical values and domains at its sample points. Domain differences between sample points can go undetected.

### 2.4.5 Code or page test (`kind: 'test'`)

Covered by the sandbox in 2.6 and the test API in 2.7.

### 2.4.6 No check

Not handled in `runCheck`. A step with no `check` is self-assessed by the player (section 3.7).

## 2.5 Messages

Keep a single `messages.ts` so wording is consistent and easy to change. Every `fail` message must tell the student something useful without revealing the answer:

| Situation | Message |
| --- | --- |
| Empty attempt | "Type an answer first." |
| Wrong answer | "Not quite. Check your answer and try again." |
| Missing keywords | "Not quite. Your answer should mention: {list}." |
| Not a number (tolerance) | "Enter a number." |
| Bad expression | "That does not look like a valid expression. Check your brackets." |
| Not equivalent | "That is a valid expression, but it does not match the step." |
| Pass | "Correct." |
| Check could not run | "This check could not run. Use Check my work instead." |

## 2.6 Sandbox for code and page tests

### 2.6.1 What runs where

- Student code (HTML, CSS, JavaScript) runs in an `<iframe sandbox="allow-scripts">` created from `srcdoc`.
- **Never** add `allow-same-origin`. Without it the frame has an opaque origin, so it cannot read the player page, `localStorage` or cookies.
- The `srcdoc` begins with `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:">`. That blocks network requests, external scripts and external images. This is the same policy the sandbox spike used.
- The frame is hidden for tests and visible for live preview (Phase 3).
- Communication is `postMessage` only. The parent accepts a message only when `event.source === frame.contentWindow`, and it ignores everything else.

### 2.6.2 Flow for one test

1. Build the document: CSP meta, the student's HTML, the student's CSS in a `<style>`, the harness script (2.7), then the student's JS in a `<script>`.
2. Create the iframe, attach it, start a timer (`env.timeoutMs`, default 2000 ms).
3. The harness runs the student JS, waits for `DOMContentLoaded` plus one `requestAnimationFrame`, runs the lesson's test body, and posts `{ type: 'fader-result', pass, message, output }`.
4. On result or timeout, remove the iframe and resolve. On timeout resolve `error` with "Your code took too long to run (possible infinite loop). Check your loops and try again."
5. Always remove the iframe, on every path.

### 2.6.3 Reset

Expose `resetFrame(frame)` for the "Reset" button: it removes the frame and rebuilds it from the student's current code, so a stuck or messy run never persists.

### 2.6.4 Fallback if the iframe cannot be stopped

The spike showed an infinite loop in the sandboxed iframe did not freeze the player. If that changes in a browser we need to support, `worker.ts` provides a fallback for **JavaScript-only tests** (no DOM): run the code in a Blob Web Worker and call `worker.terminate()` on timeout. DOM tests have no equivalent, so in that case the step becomes a self-check step. Do not build `worker.ts` unless the spike or a browser test shows it is needed.

## 2.7 Test API (what `@test` bodies can use)

The lesson file stores each test as a JavaScript **function body**. The harness wraps it as `new Function('t', body)` inside the frame and calls it with a helper object `t`. The body must `return` either a boolean or `{ pass: boolean, message?: string }`. Returning anything else, or throwing, is an `error`.

```ts
interface TestApi {
  /** Document queries. */
  $(selector: string): Element | null;
  $$(selector: string): Element[];
  text(selector: string): string;                 // trimmed textContent, '' if missing
  /** Captured console.log output, one string per call. */
  output: string[];
  /** Calls a function the student defined at top level, by name. Throws if not defined. */
  call(name: string, ...args: unknown[]): unknown;
  /** Dispatches a DOM event; for forms, {submit: true} calls requestSubmit. */
  fire(selector: string, type: string): void;
  /** Accessibility helpers for web design lessons. */
  a11y: {
    unlabelledInputs(): Element[];                // inputs with no label, aria-label or aria-labelledby
    imagesWithoutAlt(): Element[];
    emptyButtons(): Element[];
    headingOrderOk(): boolean;                    // no skipped heading levels
  };
}
```

Example test body, matching the sample lesson:

```js
t.$('#signup input[name=email]').value = '';
t.fire('#signup', 'submit');
return { pass: t.$('.error') !== null, message: 'Show an error message when the email is empty.' };
```

Rules:
- `console.log` inside the frame is captured into `t.output`, not printed.
- `alert`, `confirm` and `prompt` are replaced with no-ops, and `window.open` and `location` navigation are blocked.
- The harness never exposes anything from the parent page.

Update `examples/handle-form-submit.fader` so its `@test` body uses this API (its current body is a placeholder).

## 2.8 Phase 2 tests

Vitest for everything except the real-iframe cases, which are Playwright (`e2e/sandbox.spec.ts`).

| Area | Cases |
| --- | --- |
| Normalisation | trimming; collapsing newlines and tabs; `parseNumber` accepts `-3.5e2`, `1,234`, rejects `0x10`, `1e999`, `1,23`, empty |
| Answer | any of several accepted answers; case on and off; tolerance pass/fail at the boundary; non-numeric attempt with tolerance; empty attempt |
| Keywords | all present, one missing, word boundary (`mean` vs `meaning`), phrases with spaces, case on and off, `detail.missing` content |
| Pattern | anchored and unanchored; flags; invalid regex gives `error`; over-length attempt gives `error` |
| Math, parser | precedence; right-associative `^`; implicit multiplication (`2x`, `2(x+1)`, `(x+1)(x-1)`, `3sqrt(x)`); unary minus; unbalanced brackets; unknown function; `×`, `÷`, `**` aliases |
| Math, equivalence | Accept equivalent expansions and expressions with the same restricted domain. Reject `(x^2-1)/(x-1)` versus `x+1` because of the difference at 1. Cover small numerical differences, two variables, and extra variables that cancel. |
| Math, equations | `2x+2=8` ~ `x+1=4`; `x=3` ~ `x+1=4` (same equation); `x=4` not~ `x+1=4`; expression vs equation never equal |
| Code, DOM (Playwright) | passing test; failing test with message; test that throws gives `error`; frame removed after every run |
| Code, safety (Playwright) | `while(true){}` returns `error` within `timeoutMs + 500` ms and the page stays responsive; a `fetch` from the frame is blocked; `parent.document` access throws; `localStorage` access throws; `alert` does nothing |
| Code, reset | Reset rebuilds the frame from current code and clears prior state |

**Gate:** all of the above pass, and the infinite-loop case passes in Chromium, Firefox and WebKit (Playwright projects).

## 2.9 Phase 2 task list

1. Scaffold `src/check/`, `messages.ts`, and the `runCheck` dispatcher returning "not implemented" for everything.
2. `normalize.ts` and tests.
3. `answer.ts`, `keywords.ts`, `pattern.ts` and tests.
4. Math: tokenizer, parser, evaluator, equivalence, equations, and tests.
5. Sandbox: `frame.ts`, `harness.ts`, the test API, and the Playwright suite.
6. Update the sample lesson's test body; add a second sample test for the accessibility helpers.
7. Wire `runCheck` for `kind: 'test'`; confirm the whole dispatcher with a table-driven test.
8. Bundle-safety check: build `src/check/index.ts` with esbuild for the browser and fail if the output imports any Node built-in.

---

# Phase 3: step-through player

## 3.1 Goal

A framework-free, self-contained player a student uses to walk through one example: step by step, with a support-level control, hints, self-explanation, answer checking, adaptive offers, remembered place, and full accessibility.

**Gate for Phase 3:** a keyboard-only walkthrough passes, the axe scan reports zero serious or critical issues, the no-JavaScript fallback shows the fully worked example, a support-level change keeps the student's place and attempts, and a manual screen-reader check of step and check announcements passes.

Phase 3 does **not** build the exporters (Phase 4) or the editor (Phase 5). It does build everything they will embed, plus a dev command that turns any `.fader` file into a working player page so the player can be tested end to end now.

## 3.2 One source of truth

The player contains **no fading rules**. A build step runs `parseLesson` and `buildRungs`, then embeds the result as JSON. The player only displays it. If a rule about fading needs to change, it changes in `src/core/fade.ts` and nothing in the player.

## 3.3 Data the player receives

```ts
// src/player/data.ts
import type { Check, Rung } from '../core';

export interface PlayerSettings {
  startRung: number;                 // index into rungs; default 0
  hintsEnabled: boolean;             // default true
  adaptiveEnabled: boolean;          // default true
  revealMode: 'immediate' | 'after-attempt';   // when Check my work may reveal the original; default 'immediate'
}

export interface PlayerStep {
  title: string;
  work: string;
  why?: string;
  explain?: string;                  // self-explanation prompt
  hint?: string;
  wrong?: string;
  wrongWhy?: string;
  check?: Check;
  difficulty?: number;
}

export interface PlayerData {
  version: 1;
  id: string;                        // stable hash of the lesson; keys saved state
  title: string;
  subject?: string;
  problem: string;
  kind: 'text' | 'web';              // 'web' enables the live preview layout
  steps: PlayerStep[];
  rungs: Rung[];                     // already computed by buildRungs
  tests: Record<string, string>;
  settings: PlayerSettings;
}

export function buildPlayerData(lessonSource: string, settings?: Partial<PlayerSettings>): PlayerData;
```

- `buildPlayerData` throws a readable error if `parseLesson` reports any `error` issue (warnings are allowed).
- `id` is a hash of the canonical serialized lesson plus the settings, so editing a lesson invalidates old saved state instead of loading it into a changed lesson.
- `kind` is `'web'` when any step has a `test` check; this is a simple rule for the MVP and the Phase 5 editor will let the instructor set it explicitly.
- **Answers are in the page.** The check data (accepted answers, patterns, tests) is in the embedded JSON, so a student who views the page source can read it. That is inherent in checking in the browser with no server. It is acceptable for practice material and must be stated in the instructor help. Do not use this player for graded, high-stakes work.

## 3.4 State model (`state.ts`, pure)

```ts
interface Attempt {
  text: string;
  result?: { status: 'pass' | 'fail' | 'error'; message: string };
  hintOpened: boolean;
  revealed: boolean;                 // original step has been revealed
  selfRating?: 'got-it' | 'not-yet'; // for steps with no check
  explanation?: string;              // answer to a self-explanation prompt
  explanationRevealed: boolean;
}

interface PlayerState {
  rung: number;                      // current rung index
  position: number;                  // 0-based index into rungs[rung].steps (display order)
  attempts: Record<number, Attempt>; // keyed by STEP index, not position and not rung
  visited: number[];                 // step indices seen, for completion
  streak: { correct: number; misses: number };
  offer: null | { direction: 'up' | 'down'; toRung: number };
  dismissedOfferAt: number | null;   // streak total when last dismissed, to avoid nagging
  order: Record<number, number[]>;   // saved student order for order rungs, keyed by rung index
}
```

**Key rule: attempts are keyed by step index.** When the support level changes, `rung` changes and the step view re-renders from `rungs[rung]`, but `attempts` is untouched. That is what keeps the student's typed work and their place.

**Place across a rung change.** `position` is looked up as the step the student was on (its step index), then re-found in the new rung's display order. For the order rung, where display order is shuffled, fall back to position 0. Write this as `reconcilePosition(prevRung, prevPosition, nextRung): number` and test it.

Actions (reducer is `(state, action, data) => state`, no side effects):

```
next | back | goto(position)
setRung(index, {fromOffer?: boolean})
typeAttempt(stepIndex, text)
recordResult(stepIndex, result)      // from runCheck
openHint(stepIndex)
reveal(stepIndex)
selfRate(stepIndex, 'got-it'|'not-yet')
typeExplanation(stepIndex, text) | revealExplanation(stepIndex)
reorder(rungIndex, order)
dismissOffer | acceptOffer
startOver
```

Side effects (running a check, saving to storage, announcing text) live in `main.ts`, which dispatches actions and reacts to state changes.

## 3.5 Adaptive pacing (`adaptive.ts`, pure)

```ts
function updatePacing(state, event: { stepIndex: number; correct: boolean }, data): PlayerState
```

- A step counts **correct** when its check passes or the student marks "I got it". It counts a **miss** when its check fails or the student marks "Not yet". A check that returned `error` counts as neither.
- Track consecutive results. Two correct in a row sets `offer` to move up one rung (less support). Two misses in a row sets `offer` to move down one rung (more support).
- Move only among **fade rungs and the fully worked rung**. Skip `mistake` and `order` rungs: they are a different kind of activity and are reachable only from the support-level control.
- No offer when the student is already at the end of the ladder in that direction.
- No offer when `settings.adaptiveEnabled` is false.
- After an offer is shown, reset the streak. After a dismissal, do not offer again until the student has made at least two further results, so the player never nags.
- An offer is never applied automatically. `acceptOffer` calls `setRung`; `dismissOffer` clears it.
- Repeated attempts at the same step in a row count once (the first result for that step in this streak), so a student cannot reach an offer by clicking Check repeatedly.

## 3.6 Screens and behaviour

### Layout

```
[ Title ]                         [ Start over ]
[ Problem statement ]
[ Support level:  Fully worked  ●────○────  Solve it yourself ]   ← control, always visible
[ Step 2 of 4 ]                                                 ← progress line
[ Step panel ]                                                   ← shown or student step
[ Back ]  [ Next ]
[ Offer region (dismissible) ]       [ live region, visually hidden ]
```

For `kind: 'web'`: below the step panel, three columns on wide screens, stacked on narrow ones: **Your code**, **Live preview**, **Target result**.

### Shown step

- Heading with the step title.
- The work, in a `<pre><code>` block for code and a `<p>` for prose. Choose by a simple rule: if the lesson `subject` or the step content looks like code (contains `;`, `{`, `<`, `=>`, or starts with an indent), use `<pre>`. Make this a documented heuristic, plus a `@format` directive later if it proves wrong.
- The "why" line, if any.
- If the step has `explain`: a labelled text box ("Why does this step work?"). A "Show model answer" button reveals the step's `why` line, which doubles as the model answer. If the step has no `why`, the button is not shown. The explanation is stored but never graded.

### Student step

- Heading with the step title.
- "Your turn" area, by check kind:
  - `answer`, `math`, `keywords`, `pattern`: a labelled `<textarea>` (single-line look for `answer` and `math`).
  - `test`: a labelled monospace `<textarea>` for code, plus **Run**, **Reset** and the preview (web lessons).
  - No check: a labelled `<textarea>`.
- **Hint** button, if the step has a `hint` and `settings.hintsEnabled`. The hint opens inline and stays open.
- **Check** button.
  - With a check: calls `runCheck`, shows the result in the step panel, and announces it (3.9).
  - Without a check: reveals the original step beside the student's attempt, then shows **I got it** and **Not yet** buttons.
  - If `revealMode` is `after-attempt`, the button is disabled until the text box has text, with an adjacent visible explanation ("Write an attempt first").
- After a pass, show the original step as well so the student can compare, and enable Next.
- Next is never blocked. A student may skip a step; visiting it still counts toward completion.

### Mistake rung

- Flawed steps are shown with a labelled text box "What is wrong with this step?". Check reveals the corrected step and `wrongWhy`. Self-rated, so it uses the same **I got it** / **Not yet** buttons.
- Steps with no `wrong` are shown normally.

### Order rung

- A single screen listing the shuffled steps as a list. Each item has **Move up** and **Move down** buttons (real `<button>`s, with visible labels or accessible names such as "Move 'Select the form' up").
- Drag and drop is an enhancement only (pointer events), added last and never required.
- **Check order** compares against the lesson order. A correct order passes. An incorrect order shows how many are in the right place and a **Show correct order** button.
- Progress line for this rung reads "Reorder the steps" instead of "Step n of N".

### Support-level control

- A labelled control from "Fully worked" to "Solve it yourself", one stop per rung. Use a `<select>` or a radio group, **not** a bare range input, because both are fully keyboard and screen-reader accessible without extra work. Each option's text is the rung `label` from Phase 1.
- Changing it dispatches `setRung`. Focus stays on the control, the step panel re-renders, and a live-region message says "Support level changed to {label}. You are on step {n} of {N}."

### Offers

- A calm, dismissible `role="status"` region below the step: "You have got two in a row. Try less support?" with **Yes, try it** and **No thanks**. The wording for the opposite case: "That was tricky. Want more support?" with **Yes, show more** and **No thanks**.
- No animation beyond a simple reveal, and no reveal at all when `prefers-reduced-motion: reduce`.

### Progress and completion

- Progress line "Step 2 of 4" from `position` and the rung's step count.
- A step is **visited** once the student has reached it. `visited` feeds completion in Phase 6; the player exposes `isComplete(state, data)` (all step indices visited at least once) but only displays it as "You have been through every step."

## 3.7 Self-assessment for unchecked steps

The student clicks Check, sees the original beside their attempt, and rates themselves. "I got it" is a correct result for pacing; "Not yet" is a miss. Self-ratings are never sent anywhere in the standalone player. In SCORM they will count toward completion but not toward the score (the score comes only from auto-checked steps).

## 3.8 Host interface (`host.ts`)

The player talks to its environment only through this interface, so Phase 6 can plug in SCORM without touching the player.

```ts
interface PlayerHost {
  /** Returns saved state, or null. Must never throw. */
  load(id: string): Promise<SavedState | null>;
  /** Saves state. Must never throw; failures are swallowed. */
  save(id: string, state: SavedState): void;
  /** Called when the student passes or misses an auto-checked step, and when a step is first visited. */
  report(event: HostEvent): void;
}

interface SavedState {
  v: 1;
  rung: number;
  position: number;
  attempts: PlayerState['attempts'];
  visited: number[];
  order: PlayerState['order'];
}

type HostEvent =
  | { type: 'visited'; stepIndex: number; visitedCount: number; totalSteps: number }
  | { type: 'checked'; stepIndex: number; correct: boolean; autoChecked: boolean };
```

- **`browserHost`** (standalone): `load` and `save` use `localStorage` through `storage.ts`. Wrap every call in `try/catch`; storage can throw in private windows or with blocked site data. If it throws, the player works normally without memory. `report` is a no-op.
- Save on every state change that affects `rung`, `position`, `attempts`, `visited` or `order`, debounced to 300 ms, and on `pagehide`.
- Saved state is rejected, and the player starts fresh, if `v` is unknown, the `id` differs, or the saved `rung` or `position` is out of range.
- **Start over** clears saved state, resets to `settings.startRung`, and announces "Started over."
- **Phase 6 note.** SCORM 1.2 `cmi.suspend_data` is limited to 4,096 characters. Typed attempts can exceed this. Phase 6 must store only `rung`, `position` and `visited`, and truncate or drop attempts. Design `SavedState` now so attempts can be dropped without breaking `load`: treat a missing `attempts` as `{}`.

## 3.9 Accessibility requirements

Each is an acceptance criterion with an automated or manual check:

| Requirement | How it is verified |
| --- | --- |
| Every control is a real `<button>`, `<select>`, `<input>` or `<textarea>` reachable with Tab, with a visible focus outline (at least 3:1 against the background). | axe plus a Playwright Tab-order test |
| Focus moves to the new step's heading (`tabindex="-1"`) on Next, Back and support-level change that changes the step. | Playwright asserts `document.activeElement` |
| A polite live region (`role="status"`, `aria-live="polite"`, visually hidden) announces "Step 3 of 4" on every step change and the full result of every check. | Playwright reads the region text; manual screen-reader check |
| The code box never traps focus. It is a plain `<textarea>`, so Tab moves on. Do not intercept Tab. | Playwright: Tab out of the box |
| Reordering works with Move up and Move down buttons, and the result is announced ("'Listen for submit' moved to position 2 of 4"). | Playwright and manual |
| Left and right arrow keys move between steps, **only when focus is not inside a text field**. | Playwright |
| Colour is never the only signal. Pass and fail results carry a text prefix ("Correct." and "Not quite."). | Visual review |
| Text and controls meet 4.5:1 contrast (3:1 for large text and UI borders), in light and dark if both are supported. | axe |
| Animation is limited to simple reveals and is removed under `prefers-reduced-motion: reduce`. | Playwright with `reducedMotion: 'reduce'` |
| The page works at 200% zoom and at 320 px width with no horizontal scroll. | Playwright viewport tests |
| Inputs have visible labels, and errors are tied to the field with `aria-describedby`. | axe |
| With JavaScript off, the fully worked example is shown as a static page. | Playwright with `javaScriptEnabled: false` |

**Language and structure.** `<html lang>` set from a `lang` field on the lesson (add a `@lang` directive in a later phase; default `en`). One `<h1>` (the lesson title), `<h2>` per step. Landmarks: `<main>`, and a `<nav aria-label="Lesson navigation">` around Back and Next.

## 3.10 No-JavaScript fallback (`static.ts`)

`renderStatic(data): string` returns plain HTML for the fully worked example: title, problem, every step with title, work and why. The page shell includes it inside `<div id="fader-static">`. When `main.ts` starts, it removes that element and renders the interactive player. Phase 4's print pages reuse the same function with one rung per page.

## 3.11 Build (`build/player.mjs`, `build/dev-page.mjs`)

- `player.mjs` runs esbuild: entry `src/player/main.ts`, `bundle: true`, `format: 'iife'`, `target: 'es2019'`, `minify: true`, platform `browser`. It writes the bundle to a string.
- `dev-page.mjs` takes a `.fader` path and optional settings, runs `buildPlayerData`, and writes **one HTML file**: `template.html` with CSS inlined, `renderStatic` output inside `#fader-static`, the data in `<script type="application/json" id="fader-data">`, and the bundle in a final `<script>`.
- Escape `</script>` and `<!--` in the embedded JSON (replace `<` with `<`).
- Add `npm run player:dev -- examples/handle-form-submit.fader`, writing `dist/dev/<name>.html`.
- Size budget: the built page for the sample lesson stays **under 150 KB** before gzip. Fail the build if it does not.
- No external references. Add a build check that scans the output for `http://`, `https://` (excluding the XML namespace and spec URLs you list explicitly), `src=` and `href=` with a remote URL, and fails on any.

## 3.12 Phase 3 tests

**Vitest (pure):**

| Area | Cases |
| --- | --- |
| Reducer | each action; attempts survive `setRung`; `startOver` resets everything; out-of-range `goto` is clamped |
| `reconcilePosition` | same step found in the new rung; step not found; order rung; one-step lesson |
| Adaptive | two correct gives an up offer; two misses gives a down offer; mixed results give none; no offer at the top or bottom rung; extras are skipped; dismissal suppresses the next offer for two results; repeated clicks on one step count once; `error` results count as neither; adaptive off gives none |
| Completion | `isComplete` false until every step index is visited, true after |
| Data | `buildPlayerData` rejects a lesson with errors; `id` changes when the lesson or settings change; JSON escaping of `</script>` |
| Storage | `load` returns null on bad JSON, wrong `v`, wrong `id`, out-of-range position; `save` never throws when `localStorage` throws |
| Static | `renderStatic` escapes HTML in titles and work |

**Playwright (`e2e/player.spec.ts`, `e2e/a11y.spec.ts`), against `npm run player:dev` output for the sample lessons:**

1. **Keyboard-only walkthrough.** Using only Tab, Shift+Tab, Enter, Space and the arrow keys: reach the support control, change it, move through every step, type an attempt, open the hint, run Check, and reach the end. No pointer events.
2. **Support-level change keeps place and attempts.** Type an attempt on step 3, change to a higher rung and back; the text is still there and the student is still on step 3.
3. **Persistence.** Reload mid-lesson and the place and attempts return. Clear storage mid-session (simulate `localStorage` throwing via `addInitScript`) and the player still works.
4. **No-JS fallback.** With JavaScript disabled the fully worked example is visible and complete.
5. **Adaptive offer.** Pass two steps in a row; the offer appears, is not auto-applied, can be dismissed, and **Yes, try it** moves exactly one rung.
6. **Checks end to end.** One passing and one failing case for each check type through the real UI, including the sandboxed code test and the live preview.
7. **Order rung.** Reorder with Move up and Move down only; Check order announces the result.
8. **Reveal mode.** With `after-attempt`, Check is disabled until the box has text.
9. **Live region.** After Next and after Check, the live region contains the expected text.
10. **axe scan.** Run `@axe-core/playwright` on: the first step, a student step before and after a check, the order rung, the mistake rung, a web lesson with preview, and an offer showing. Zero serious or critical issues. Run in light and dark if both are supported, and with `reducedMotion: 'reduce'`.
11. **Responsive.** 320 px width and 200% zoom, no horizontal scroll.
12. **Offline.** Built page loads and works with the network blocked.

**Manual (you run these; log results in `docs/a11y-log.md`):**

- Screen reader on the first step, on a student step, after a pass, after a fail, after an offer, on the order rung, and after Start over. Confirm each announcement is heard once and is understandable. Use at least one of NVDA with Firefox or Chrome, and VoiceOver with Safari if a Mac is available.
- Keyboard walkthrough on a real device without a mouse.

## 3.13 Phase 3 task list

1. `data.ts` and tests; `buildPlayerData` and the id hash.
2. `state.ts` (reducer, actions, `reconcilePosition`) and tests.
3. `adaptive.ts` and tests.
4. `storage.ts`, `host.ts` (browser host) and tests.
5. `static.ts` and the page shell.
6. `build/player.mjs` and `build/dev-page.mjs`; get the sample lesson running as a bare page.
7. Render: shown step, step navigation, progress line, live region and focus management.
8. Render: student step for `answer`, `math`, `keywords`, `pattern`; hint, Check, reveal; wire to `runCheck`.
9. Support-level control and re-fade; offers.
10. Code test UI: editor, Run, Reset, sandbox wiring; web layout with live preview and target result.
11. Mistake rung and order rung.
12. Self-assessment for unchecked steps.
13. Styles: focus outlines, contrast, reduced motion, responsive layout, print stylesheet stub.
14. Playwright suite and axe scans; fix everything serious or critical.
15. Manual screen-reader and keyboard pass; write up findings.
16. Size and offline checks wired into `npm test`.

---

## 4. Definition of done for both phases

- `npm run typecheck` and `npm test` are green, including the Playwright projects.
- `npm run player:dev -- examples/<each sample>.fader` produces a single HTML file under the size budget with no external references.
- Every item in 2.8 and 3.12 is implemented or has a written, agreed reason for being deferred.
- `docs/a11y-log.md` records the manual screen-reader and keyboard results.
- The sample lessons from your Phase 1 examples plus a web design lesson all run end to end in the dev player.
- No change to Phase 1 behaviour without a test change.

## 5. Open decisions to settle before or during these phases

1. **Whitespace in short answers.** This guide collapses internal whitespace. Confirm, or require exact spacing.
2. **Math variables.** Single letters only. Confirm that no sample or course needs multi-letter variable names.
3. **Check button without an attempt.** Under `immediate` reveal, a student can click Check on a blank box. Confirm that is the intended default.
4. **Answers are visible in source.** Confirm this is acceptable for the pilot and wording for the instructor help.
5. **Order rung as one screen.** The spec says "one step at a time", but reordering needs the whole list visible. Confirm.
6. **Adaptive pacing skips the mistake and order rungs.** Confirm.
7. **`kind: 'web'` detection.** Currently inferred from the presence of a `test` check. Confirm, or add an explicit `@kind web` directive.
8. **Code editor.** A plain textarea for the MVP. Syntax highlighting is a should-have, added after Phase 7 behind the same interface.
9. **Browser support.** Latest two versions of Chrome, Edge, Firefox and Safari. Confirm, and confirm what the college's students actually use.
10. **Language.** English only for the MVP, with `lang` set on `<html>`.
