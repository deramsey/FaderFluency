import type { CheckResult } from '../index';
import { MESSAGES } from '../messages';

export interface WorkerRunOptions {
  js: string;
  testBody: string;
  timeoutMs?: number;
}

/**
 * Fallback sandbox (Section 2.6.4) for pure JavaScript tests with no DOM:
 * executes student JS + test body inside an isolated Blob Web Worker and calls
 * `worker.terminate()` on timeout so infinite loops cannot block the main thread.
 */
export function runInWorker(options: WorkerRunOptions): Promise<CheckResult> {
  if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return Promise.resolve({ status: 'error', message: MESSAGES.CHECK_ERROR });
  }

  const timeoutMs = options.timeoutMs ?? 2000;

  // Student code runs at the worker's top level (like a normal script), so its function
  // declarations become globals and `t.call(name)` can find them. A syntax error or a
  // thrown error there surfaces through worker.onerror as "could not run".
  const workerSource = `
var capturedOutput = [];
function formatArg(arg) {
  if (typeof arg === 'string') return arg;
  try { return JSON.stringify(arg); } catch (_) { return String(arg); }
}
console.log = function () {
  var parts = [];
  for (var i = 0; i < arguments.length; i++) parts.push(formatArg(arguments[i]));
  capturedOutput.push(parts.join(' '));
};
self.fetch = function () { return Promise.reject(new Error('Network blocked')); };

${options.js}

onmessage = function () {
  try {
    var t = {
      output: capturedOutput,
      $: function () { return null; },
      $$: function () { return []; },
      text: function () { return ''; },
      call: function (name) {
        var args = Array.prototype.slice.call(arguments, 1);
        var fn = self[name];
        if (typeof fn !== 'function') throw new Error('Function "' + name + '" is not a global function. If it was declared with const or let, call it directly by name in the test instead of t.call.');
        return fn.apply(undefined, args);
      },
      fire: function () { throw new Error('DOM not available in worker sandbox.'); },
      a11y: {
        unlabelledInputs: function () { return []; },
        imagesWithoutAlt: function () { return []; },
        emptyButtons: function () { return []; },
        headingOrderOk: function () { return true; }
      }
    };
    var res = (function (t) {
      ${options.testBody}
    })(t);
    if (typeof res === 'boolean') {
      postMessage({
        type: 'fader-result',
        pass: res,
        error: false,
        message: res ? 'Correct.' : 'Not quite. Check your answer and try again.',
        output: capturedOutput.slice()
      });
    } else if (res && typeof res === 'object' && typeof res.pass === 'boolean') {
      var msg = typeof res.message === 'string' && res.message.trim()
        ? res.message
        : (res.pass ? 'Correct.' : 'Not quite. Check your answer and try again.');
      postMessage({
        type: 'fader-result',
        pass: res.pass,
        error: false,
        message: msg,
        output: capturedOutput.slice()
      });
    } else {
      postMessage({
        type: 'fader-result',
        pass: false,
        error: true,
        message: 'This check could not run. Use Check my work instead.',
        output: capturedOutput.slice()
      });
    }
  } catch (err) {
    postMessage({
      type: 'fader-result',
      pass: false,
      error: true,
      message: 'This check could not run. Use Check my work instead.',
      errorDetail: String(err && err.message ? err.message : err),
      output: capturedOutput.slice()
    });
  }
};
`;

  return new Promise<CheckResult>((resolve) => {
    let url: string | null = null;
    let worker: Worker | null = null;
    let settled = false;
    let timerId: ReturnType<typeof setTimeout> | undefined;

    function cleanup(): void {
      if (timerId !== undefined) {
        clearTimeout(timerId);
        timerId = undefined;
      }
      if (worker) {
        try {
          worker.terminate();
        } catch {
          // ignore
        }
        worker = null;
      }
      if (url) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
        url = null;
      }
    }

    function finish(result: CheckResult): void {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    }

    try {
      const blob = new Blob([workerSource], { type: 'text/javascript' });
      url = URL.createObjectURL(blob);
      worker = new Worker(url);
    } catch {
      finish({ status: 'error', message: MESSAGES.CHECK_ERROR });
      return;
    }

    worker.onmessage = (event: MessageEvent) => {
      const data = event.data as Record<string, unknown> | null;
      if (!data || data.type !== 'fader-result') return;
      const output = Array.isArray(data.output) ? data.output.map(String) : [];
      if (data.error === true || typeof data.pass !== 'boolean') {
        finish({ status: 'error', message: MESSAGES.CHECK_ERROR, detail: { output } });
        return;
      }
      const message =
        typeof data.message === 'string' && data.message.trim()
          ? data.message
          : data.pass
            ? MESSAGES.PASS
            : MESSAGES.WRONG_ANSWER;
      finish({ status: data.pass ? 'pass' : 'fail', message, detail: { output } });
    };

    worker.onerror = () => {
      finish({ status: 'error', message: MESSAGES.CHECK_ERROR });
    };

    timerId = setTimeout(() => {
      finish({ status: 'error', message: MESSAGES.CODE_TIMEOUT });
    }, timeoutMs);

    worker.postMessage('run');
  });
}
