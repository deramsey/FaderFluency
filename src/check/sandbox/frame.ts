import type { CheckResult } from '../index';
import { MESSAGES } from '../messages';
import { buildHarnessScript } from './harness';
import { instrumentLoopGuard } from './loopguard';

export { instrumentLoopGuard };

export const SANDBOX_CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:";

export interface SandboxCode {
  html?: string;
  css?: string;
  js?: string;
}

export interface SandboxRunOptions extends SandboxCode {
  testBody: string;
  timeoutMs?: number;
}

function escapeCloseTag(source: string, tag: 'script' | 'style'): string {
  return source.replace(new RegExp(`</${tag}`, 'gi'), `<\\/${tag}`);
}

/**
 * Splits a single student attempt string into HTML/CSS/JS parts.
 * If the string looks like HTML markup, it is placed into `html` (preserving any
 * inline `<style>` and `<script>` tags); otherwise it is treated as JavaScript.
 */
export function splitAttemptCode(attempt: string, base?: SandboxCode): SandboxCode {
  const trimmed = attempt.trim();
  const looksLikeHtml = /^<!doctype\b|^<[a-zA-Z][\w-]*[\s>/]/.test(trimmed);
  if (looksLikeHtml) {
    return {
      html: base?.html ? `${base.html}\n${attempt}` : attempt,
      css: base?.css,
      js: base?.js,
    };
  }
  return {
    html: base?.html,
    css: base?.css,
    js: base?.js ? `${base.js}\n${attempt}` : attempt,
  };
}

/**
 * Extracts an optional `// @fixture <html>` comment line from a test body so
 * JS-only lessons can declare the DOM scaffolding their script runs against.
 */
export function extractFixture(testBody: string): { fixtureHtml: string; cleanTestBody: string } {
  const lines = testBody.split('\n');
  const fixtureLines: string[] = [];
  const restLines: string[] = [];
  for (const line of lines) {
    const m = /^\s*\/\/\s*@fixture\s+(.*)$/.exec(line);
    if (m) {
      fixtureLines.push(m[1] as string);
    } else {
      restLines.push(line);
    }
  }
  return {
    fixtureHtml: fixtureLines.join('\n'),
    cleanTestBody: restLines.join('\n'),
  };
}

/**
 * Builds the complete `srcdoc` HTML string for either a test run (with testBody)
 * or a live preview (without testBody).
 */
export function buildSandboxDocument(code: SandboxCode, testBody?: string, timeoutMs = 2000): string {
  const extracted = testBody !== undefined ? extractFixture(testBody) : null;
  const effectiveHtml = code.html
    ? code.html
    : (extracted?.fixtureHtml ?? '');
  const effectiveTestBody = extracted ? extracted.cleanTestBody : undefined;

  const cspMeta = `<meta http-equiv="Content-Security-Policy" content="${SANDBOX_CSP}">`;
  const styleBlock = code.css ? `<style>${escapeCloseTag(code.css, 'style')}</style>` : '';
  const harnessBlock = `<script>${escapeCloseTag(buildHarnessScript(effectiveTestBody !== undefined, timeoutMs), 'script')}</script>`;
  const guardedJs = code.js ? instrumentLoopGuard(code.js) : '';
  const studentScript = guardedJs ? `<script>${escapeCloseTag(guardedJs, 'script')}</script>` : '';

  const testRunnerScript =
    effectiveTestBody !== undefined
      ? `<script>(function () {
  function __faderUserTest(t) {
${escapeCloseTag(effectiveTestBody, 'script')}
  }
  var __faderRan = false;
  function __faderRunOnce() {
    if (__faderRan) return;
    __faderRan = true;
    if (typeof window.__faderExecuteTest === 'function') {
      window.__faderExecuteTest(__faderUserTest);
    }
  }
  function __faderLaunch() {
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(__faderRunOnce);
    }
    setTimeout(__faderRunOnce, 50);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', __faderLaunch, { once: true });
  } else {
    __faderLaunch();
  }
})();</script>`
      : '';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
${cspMeta}
${styleBlock}
</head>
<body>
${effectiveHtml}
${harnessBlock}
${studentScript}
${testRunnerScript}
</body>
</html>`;
}

interface FrameMessage {
  type?: unknown;
  pass?: unknown;
  error?: unknown;
  timeout?: unknown;
  message?: unknown;
  output?: unknown;
  errorDetail?: unknown;
}

/**
 * Runs student HTML/CSS/JS + a lesson test inside a hidden `<iframe sandbox="allow-scripts">`.
 * Always removes the iframe on completion, error, or timeout. Never throws.
 */
export function runInSandbox(options: SandboxRunOptions): Promise<CheckResult> {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return Promise.resolve({ status: 'error', message: MESSAGES.CHECK_ERROR });
  }

  const timeoutMs = options.timeoutMs ?? 2000;

  return new Promise<CheckResult>((resolve) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.style.position = 'fixed';
    frame.style.left = '-9999px';
    frame.style.top = '0';
    frame.style.width = '1px';
    frame.style.height = '1px';
    frame.style.border = '0';
    frame.style.opacity = '0';
    frame.style.pointerEvents = 'none';

    let settled = false;
    let timerId: ReturnType<typeof setTimeout> | undefined;

    function cleanup(): void {
      if (timerId !== undefined) {
        clearTimeout(timerId);
        timerId = undefined;
      }
      window.removeEventListener('message', onMessage);
      try {
        frame.remove();
      } catch {
        // Ignore removal errors.
      }
    }

    function finish(result: CheckResult): void {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    }

    function onMessage(event: MessageEvent): void {
      if (event.source !== frame.contentWindow) return;
      const data = event.data as FrameMessage | null;
      if (!data || typeof data !== 'object' || data.type !== 'fader-result') return;

      const output = Array.isArray(data.output) ? data.output.map(String) : [];
      if (data.timeout === true) {
        finish({ status: 'error', message: MESSAGES.CODE_TIMEOUT, detail: { output } });
        return;
      }
      if (data.error === true || typeof data.pass !== 'boolean') {
        finish({
          status: 'error',
          message: MESSAGES.CHECK_ERROR,
          detail: {
            output,
            ...(typeof data.errorDetail === 'string' ? { errorDetail: data.errorDetail } : {}),
          },
        });
        return;
      }

      const message =
        typeof data.message === 'string' && data.message.trim()
          ? data.message
          : data.pass
            ? MESSAGES.PASS
            : MESSAGES.WRONG_ANSWER;

      finish({
        status: data.pass ? 'pass' : 'fail',
        message,
        detail: { output },
      });
    }

    window.addEventListener('message', onMessage);
    timerId = setTimeout(() => {
      finish({ status: 'error', message: MESSAGES.CODE_TIMEOUT });
    }, timeoutMs);

    try {
      frame.srcdoc = buildSandboxDocument(options, options.testBody, timeoutMs);
      document.body.appendChild(frame);
    } catch {
      finish({ status: 'error', message: MESSAGES.CHECK_ERROR });
    }
  });
}

/** Creates a visible sandboxed preview iframe (no allow-same-origin). */
export function createPreviewFrame(code: SandboxCode, title = 'Live preview'): HTMLIFrameElement {
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.title = title;
  frame.srcdoc = buildSandboxDocument(code);
  return frame;
}

/**
 * Replaces an existing preview iframe with a freshly created one built from the
 * current code, guaranteeing that any stuck loops or prior DOM/JS state are cleared.
 */
export function resetFrame(frame: HTMLIFrameElement, code: SandboxCode): HTMLIFrameElement {
  const parent = frame.parentNode;
  const fresh = createPreviewFrame(code, frame.title || 'Live preview');
  fresh.className = frame.className;
  if (parent) {
    parent.replaceChild(fresh, frame);
  } else {
    frame.remove();
  }
  return fresh;
}
