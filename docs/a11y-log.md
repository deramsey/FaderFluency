# Accessibility Verification Log (Phases 2 & 3)

Date: 2026-12-14

## 1. Automated Verification Results (`e2e/a11y.spec.ts` & `e2e/player.spec.ts`)

All automated checks ran against the real single-file output of `src/build/dev-page.mjs` in Playwright (`@axe-core/playwright` v4).

| Check | Scope | Result |
| --- | --- | --- |
| axe-core scan (light mode) | First step, mistake rung (before/after reveal), order rung, student step (before check, after fail, after pass), adaptive offer showing, web lesson with live preview & target result | **Pass** — 0 serious or critical issues |
| axe-core scan (dark mode) | Same screens under `prefers-color-scheme: dark` | **Pass** — 0 serious or critical issues |
| Reduced motion | `prefers-reduced-motion: reduce` disables `.fader-step-card` and `.fader-offer` animations (`animation-name: none`) + axe scan | **Pass** — 0 serious or critical issues |
| Keyboard-only walkthrough | Tab, Shift+Tab, Enter, Space, ArrowLeft/ArrowRight only across support-level `<select>`, step navigation, `<textarea>` (no focus trap), Hint, Check, and completion | **Pass** |
| Focus management | Focus moves to `<h2 tabindex="-1">` on Next, Back, Accept offer, Start over, and switching to/from order rung; stays on `#fader-support-level` when changing rung on the same step; moves to `.fader-hint` when Hint opens; stays on moved item button after Move up/down | **Pass** |
| Live region (`role="status"`, `aria-live="polite"`) | Announcements verified on step changes (`Step n of N`), support-level changes, check pass/fail/error results, order moves, order checks, and Start over | **Pass** |
| Responsive & zoom | 320 px width and 200% zoom equivalent (640 px logical width) with `scrollWidth <= clientWidth` | **Pass** |
| No-JS fallback | `javaScriptEnabled: false` displays full worked example in `#fader-static` | **Pass** |

### Issues Found & Fixed During Automated Audits

1. **Scrollable code blocks (`scrollable-region-focusable`)**: Added `tabindex="0"` and visible `:focus-visible` outline to `<pre class="fader-code">` so keyboard-only users can scroll long code snippets.
2. **Label-in-name on order buttons (`label-content-name-mismatch`, WCAG 2.5.3)**: Changed order button accessible names from `"Move '<title>' up"` to `"Move up: <title>"` (and `"Move down: <title>"`) so visible button text appears contiguously at the start of the accessible name.
3. **Opacity fade-in contrast dip**: Replaced `opacity: 0 -> 1` reveal animation with a subtle `translateY` reveal (disabled under `prefers-reduced-motion: reduce`) and darkened dark-mode primary button background to `#1d4ed8` (>6.7:1 contrast with white text).
4. **Hint focus drop**: Added `tabindex="-1"` to `.fader-hint` and moved focus into it on Hint reveal so keyboard users remain inside the step card instead of dropping focus to `document.body`.
5. **Support-level `<select>` focus retention**: Fixed rung-change focus logic so switching between `worked`, `mistake`, and `fade` rungs on the same step keeps focus on `#fader-support-level`.
6. **Non-color pass/fail prefixes**: Ensured every pass and fail check message carries an explicit `"Correct."` or `"Not quite."` text prefix regardless of custom test wording.

## 2. Manual Screen-Reader & Real-Device Checklist (Pending Human Sign-Off)

Automated tests verify ARIA roles, accessible names, focus targets, and live-region DOM updates, but an actual human listening pass is still required before pilot release:

- [ ] **NVDA + Firefox / Chrome (Windows):**
  - [ ] First step (fully worked): `<h1>`, problem statement, `<select>` label, progress line, `<h2>`, code/prose work, and self-explanation field read clearly.
  - [ ] Student step: textarea label, helper text (`aria-describedby` in `after-attempt` mode), Hint announcement, Check pass announcement (heard once), Check fail announcement (heard once).
  - [ ] Adaptive offer (`role="status"`): announced calmly without stealing focus; **Yes, try it** and **No thanks** work cleanly.
  - [ ] Order rung: **Move up** / **Move down** buttons announce step name and new position (`'<title>' moved to position k of N.`), and **Check order** announces result.
  - [ ] **Start over**: announces `"Started over."` and returns focus to Step 1 heading.
- [ ] **VoiceOver + Safari (macOS/iOS, if available):** repeat the checklist above.
- [ ] **Real-device keyboard walkthrough without a mouse:** complete one full text lesson and one web design lesson using keyboard only.

## 3. Phase 4/5 Verification (2026-12-14)

- Automated verification of the exported player and printable workflow remains provided by the 157-test Vitest suite and 31-test Playwright baseline.
- A React/Vite editor production build was completed in `dist/editor/` with relative asset paths and no server dependency.
- `npm run build:editor` and `npm run typecheck` pass.
- A human NVDA/VoiceOver pass and timed 5-step authoring trial remain required for final pilot sign-off.
