/**
 * Generates the self-contained harness script injected into the sandboxed iframe.
 * Uses inline function embedding (never `eval` or `new Function`) so strict CSP
 * (`default-src 'none'; script-src 'unsafe-inline'`) works across all browsers.
 */
export function buildHarnessScript(hasTest: boolean, timeoutMs = 2000): string {
  return `(function () {
  'use strict';

  var capturedOutput = [];
  var posted = false;

  function formatArg(arg) {
    if (typeof arg === 'string') return arg;
    try { return JSON.stringify(arg); } catch (_) { return String(arg); }
  }

  try {
    console.log = function () {
      var parts = [];
      for (var i = 0; i < arguments.length; i++) parts.push(formatArg(arguments[i]));
      capturedOutput.push(parts.join(' '));
    };
  } catch (_) {}

  // Neutralise dialogs and popups inside the sandbox.
  window.alert = function () {};
  window.confirm = function () { return false; };
  window.prompt = function () { return null; };
  window.open = function () { return null; };

  // Prevent form submission from reloading the srcdoc frame after student handlers run.
  window.addEventListener('submit', function (e) {
    e.preventDefault();
  }, false);

  // Cooperative loop-guard budget. The deadline rolls forward whenever the page has been idle
  // (no guarded loop checked in for a while), so a legitimate loop in a click handler run long
  // after load is never mistaken for an infinite loop. A loop that really never ends keeps
  // ticking, so the deadline is never refreshed and it throws once the budget is spent.
  var __ffBudget = ${Math.max(100, Math.floor(timeoutMs))};
  var __ffLast = Date.now();
  var __ffDeadline = __ffLast + __ffBudget;
  var __ffOps = 0;
  window.__ffTick = function () {
    if ((++__ffOps & 1023) === 0) {
      var now = Date.now();
      if (now - __ffLast > 250) __ffDeadline = now + __ffBudget;
      __ffLast = now;
      if (now > __ffDeadline) throw new Error('__FADER_TIMEOUT__');
    }
    return true;
  };

  function post(payload) {
    if (posted) return;
    posted = true;
    try {
      window.parent.postMessage(payload, '*');
    } catch (_) {}
  }

  function hasText(el) {
    return !!(el && typeof el.textContent === 'string' && el.textContent.trim().length > 0);
  }

  function hasLabelledBy(el) {
    var ids = (el.getAttribute('aria-labelledby') || '').trim();
    if (!ids) return false;
    var parts = ids.split(/\\s+/);
    for (var i = 0; i < parts.length; i++) {
      var target = document.getElementById(parts[i]);
      if (hasText(target)) return true;
    }
    return false;
  }

  function isInputLabelled(el) {
    if ((el.getAttribute('aria-label') || '').trim().length > 0) return true;
    if (hasLabelledBy(el)) return true;
    if (el.id) {
      var labels = document.querySelectorAll('label[for]');
      for (var i = 0; i < labels.length; i++) {
        if (labels[i].getAttribute('for') === el.id && hasText(labels[i])) return true;
      }
    }
    var parent = el.parentElement;
    while (parent) {
      if (parent.tagName === 'LABEL' && hasText(parent)) return true;
      parent = parent.parentElement;
    }
    return false;
  }

  if (!${hasTest ? 'true' : 'false'}) return;

  window.addEventListener('error', function (ev) {
    var msg = String((ev && ev.message) || (ev && ev.error && ev.error.message) || '');
    if (msg.indexOf('__FADER_TIMEOUT__') !== -1) {
      if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
      post({
        type: 'fader-result',
        pass: false,
        error: true,
        timeout: true,
        message: 'Your code took too long to run (possible infinite loop). Check your loops and try again.',
        output: capturedOutput.slice()
      });
    }
  });

  function createTestApi() {
    return {
      $: function (selector) {
        return document.querySelector(selector);
      },
      $$: function (selector) {
        return Array.prototype.slice.call(document.querySelectorAll(selector));
      },
      text: function (selector) {
        var el = document.querySelector(selector);
        return el && el.textContent ? el.textContent.trim() : '';
      },
      output: capturedOutput,
      call: function (name) {
        var args = Array.prototype.slice.call(arguments, 1);
        var fn = window[name];
        if (typeof fn !== 'function') {
          throw new Error('Function "' + name + '" is not a global function. If it was declared with const or let, call it directly by name in the test instead of t.call.');
        }
        return fn.apply(undefined, args);
      },
      fire: function (selector, type, options) {
        var el = document.querySelector(selector);
        if (!el) throw new Error('Element not found: ' + selector);
        if (options && options.submit === true && typeof el.requestSubmit === 'function') {
          el.requestSubmit();
          return;
        }
        if (type === 'click' && typeof el.click === 'function') {
          el.click(); // real click so default actions (checkbox toggle, links) happen
          return;
        }
        var ev = new Event(type, { bubbles: true, cancelable: true });
        el.dispatchEvent(ev);
      },
      a11y: {
        unlabelledInputs: function () {
          var list = document.querySelectorAll(
            'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]), select, textarea'
          );
          var bad = [];
          for (var i = 0; i < list.length; i++) {
            if (!isInputLabelled(list[i])) bad.push(list[i]);
          }
          return bad;
        },
        imagesWithoutAlt: function () {
          var imgs = document.querySelectorAll('img');
          var bad = [];
          for (var i = 0; i < imgs.length; i++) {
            if (!imgs[i].hasAttribute('alt')) bad.push(imgs[i]);
          }
          return bad;
        },
        emptyButtons: function () {
          var btns = document.querySelectorAll('button, input[type="button"], input[type="submit"], input[type="reset"]');
          var bad = [];
          for (var i = 0; i < btns.length; i++) {
            var b = btns[i];
            var ok = false;
            if ((b.getAttribute('aria-label') || '').trim().length > 0) ok = true;
            else if (hasLabelledBy(b)) ok = true;
            else if (b.tagName === 'INPUT') {
              ok = (b.getAttribute('value') || '').trim().length > 0;
            } else {
              if (hasText(b)) ok = true;
              else {
                var img = b.querySelector('img[alt]');
                if (img && (img.getAttribute('alt') || '').trim().length > 0) ok = true;
              }
            }
            if (!ok) bad.push(b);
          }
          return bad;
        },
        headingOrderOk: function () {
          var headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6');
          var prev = 0;
          for (var i = 0; i < headings.length; i++) {
            var level = Number(headings[i].tagName.charAt(1));
            if (prev > 0 && level > prev + 1) return false;
            prev = level;
          }
          return true;
        }
      }
    };
  }

  window.__faderExecuteTest = function (testFn) {
    if (posted) return;
    if (typeof testFn !== 'function') {
      post({
        type: 'fader-result',
        pass: false,
        error: true,
        message: 'This check could not run. Use Check my work instead.',
        output: capturedOutput.slice()
      });
      return;
    }
    var t = createTestApi();
    try {
      var res = testFn(t);
      if (typeof res === 'boolean') {
        post({
          type: 'fader-result',
          pass: res,
          error: false,
          message: res ? 'Correct.' : 'Not quite. Check your answer and try again.',
          output: capturedOutput.slice()
        });
        return;
      }
      if (res && typeof res === 'object' && typeof res.pass === 'boolean') {
        var msg = typeof res.message === 'string' && res.message.trim()
          ? res.message
          : (res.pass ? 'Correct.' : 'Not quite. Check your answer and try again.');
        post({
          type: 'fader-result',
          pass: res.pass,
          error: false,
          message: msg,
          output: capturedOutput.slice()
        });
        return;
      }
      post({
        type: 'fader-result',
        pass: false,
        error: true,
        message: 'This check could not run. Use Check my work instead.',
        output: capturedOutput.slice()
      });
    } catch (err) {
      var emsg = String(err && err.message ? err.message : err);
      if (emsg.indexOf('__FADER_TIMEOUT__') !== -1) {
        post({
          type: 'fader-result',
          pass: false,
          error: true,
          timeout: true,
          message: 'Your code took too long to run (possible infinite loop). Check your loops and try again.',
          output: capturedOutput.slice()
        });
        return;
      }
      post({
        type: 'fader-result',
        pass: false,
        error: true,
        message: 'This check could not run. Use Check my work instead.',
        errorDetail: emsg,
        output: capturedOutput.slice()
      });
    }
  };
})();`;
}
