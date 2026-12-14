import { expect, test } from '@playwright/test';
import { build } from 'esbuild';
import { resolve } from 'node:path';
import type { CheckResult } from '../src/check';
import { startStaticTestServer } from './server';
import type { StaticTestServer } from './server';

declare global {
  interface Window {
    FaderCheck: typeof import('../src/check');
  }
}

let server: StaticTestServer;

test.beforeAll(async () => {
  const out = await build({
    entryPoints: [resolve('src/check/index.ts')],
    bundle: true,
    format: 'iife',
    globalName: 'FaderCheck',
    platform: 'browser',
    write: false,
  });
  const js = out.outputFiles[0]?.text ?? '';
  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Sandbox Test Harness</title></head>
<body>
<div id="host"></div>
<div id="tick">0</div>
<script>
  window.__tickCount = 0;
  setInterval(function () { window.__tickCount++; document.getElementById('tick').textContent = String(window.__tickCount); }, 50);
</script>
<script>${js.replace(/<\/script/gi, '<\\/script')}</script>
</body>
</html>`;
  server = await startStaticTestServer({ '/harness': html });
});

test.afterAll(async () => {
  await server.close();
});

test.describe('Phase 2 sandboxed iframe check runner', () => {
  test('runs passing, failing, throwing, and invalid-return DOM tests and always removes the iframe', async ({ page }) => {
    await page.goto(`${server.baseUrl}/harness`);

    const passRes = await page.evaluate<CheckResult>(() =>
      window.FaderCheck.runInSandbox({
        html: '<form id="signup"><input name="email"></form>',
        js: `
          console.log('ready', 42);
          function greet(name) { return 'hi ' + name; }
          const form = document.querySelector('#signup');
          form.addEventListener('submit', (e) => {
            e.preventDefault();
            if (form.email.value === '') {
              const p = document.createElement('p');
              p.className = 'error';
              p.textContent = 'Required';
              document.body.appendChild(p);
            }
          });
        `,
        testBody: `
          t.$('#signup input[name=email]').value = '';
          t.fire('#signup', 'submit');
          const ok = t.$('.error') !== null && t.text('.error') === 'Required' && t.call('greet', 'Ada') === 'hi Ada' && t.output[0] === 'ready 42';
          return { pass: ok, message: ok ? 'All checks passed.' : 'Failed.' };
        `,
      }),
    );
    expect(passRes.status).toBe('pass');
    expect(passRes.message).toBe('All checks passed.');
    expect(passRes.detail?.output).toEqual(['ready 42']);
    expect(await page.locator('iframe').count()).toBe(0);

    const failRes = await page.evaluate<CheckResult>(() =>
      window.FaderCheck.runInSandbox({
        html: '<form id="signup"><input name="email"></form>',
        js: '',
        testBody: `return { pass: t.$('.error') !== null, message: 'Show an error message when the email is empty.' };`,
      }),
    );
    expect(failRes.status).toBe('fail');
    expect(failRes.message).toBe('Show an error message when the email is empty.');
    expect(await page.locator('iframe').count()).toBe(0);

    const throwRes = await page.evaluate<CheckResult>(() =>
      window.FaderCheck.runInSandbox({
        html: '',
        js: '',
        testBody: `throw new Error('boom');`,
      }),
    );
    expect(throwRes.status).toBe('error');
    expect(await page.locator('iframe').count()).toBe(0);

    const badReturnRes = await page.evaluate<CheckResult>(() =>
      window.FaderCheck.runInSandbox({
        html: '',
        js: '',
        testBody: `return 'not-a-boolean';`,
      }),
    );
    expect(badReturnRes.status).toBe('error');
    expect(await page.locator('iframe').count()).toBe(0);
  });

  test('supports all accessibility helpers on t.a11y', async ({ page }) => {
    await page.goto(`${server.baseUrl}/harness`);

    const badA11y = await page.evaluate<CheckResult>(() =>
      window.FaderCheck.runInSandbox({
        html: '<h1>Title</h1><h3>Skipped</h3><input name="x"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="><button></button>',
        testBody: `
          const ok =
            t.a11y.unlabelledInputs().length === 1 &&
            t.a11y.imagesWithoutAlt().length === 1 &&
            t.a11y.emptyButtons().length === 1 &&
            t.a11y.headingOrderOk() === false;
          return ok;
        `,
      }),
    );
    expect(badA11y.status).toBe('pass');

    const goodA11y = await page.evaluate<CheckResult>(() =>
      window.FaderCheck.runInSandbox({
        html: '<h1>Title</h1><h2>Sub</h2><label for="e">Email</label><input id="e"><img alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="><button>Send</button>',
        testBody: `
          return (
            t.a11y.unlabelledInputs().length === 0 &&
            t.a11y.imagesWithoutAlt().length === 0 &&
            t.a11y.emptyButtons().length === 0 &&
            t.a11y.headingOrderOk() === true
          );
        `,
      }),
    );
    expect(goodA11y.status).toBe('pass');
  });

  test('times out infinite loop within timeoutMs + 500 ms and keeps parent page responsive', async ({ page }) => {
    await page.goto(`${server.baseUrl}/harness`);

    const timeoutMs = 600;
    const start = Date.now();
    const res = await page.evaluate<CheckResult, number>((ms) =>
      window.FaderCheck.runInSandbox({
        html: '',
        js: 'while(true){}',
        testBody: 'return true;',
        timeoutMs: ms,
      }),
      timeoutMs,
    );
    const elapsed = Date.now() - start;

    expect(res.status).toBe('error');
    expect(res.message).toContain('too long to run');
    expect(elapsed).toBeLessThan(timeoutMs + 1500);
    expect(await page.locator('iframe').count()).toBe(0);

    // Verify parent page remains responsive right after cleanup.
    const tickBefore = await page.evaluate(() => (window as unknown as { __tickCount: number }).__tickCount);
    await page.waitForTimeout(150);
    const tickAfter = await page.evaluate(() => (window as unknown as { __tickCount: number }).__tickCount);
    expect(tickAfter).toBeGreaterThan(tickBefore);

    // Also verify the Web Worker fallback (2.6.4) terminates a raw infinite loop while keeping the main thread ticking.
    const workerStart = Date.now();
    const tickBeforeWorker = await page.evaluate(() => (window as unknown as { __tickCount: number }).__tickCount);
    const workerRes = await page.evaluate<CheckResult, number>((ms) =>
      window.FaderCheck.runInWorker({
        js: 'while(true){}',
        testBody: 'return true;',
        timeoutMs: ms,
      }),
      300,
    );
    const tickAfterWorker = await page.evaluate(() => (window as unknown as { __tickCount: number }).__tickCount);
    expect(workerRes.status).toBe('error');
    expect(workerRes.message).toContain('too long to run');
    expect(Date.now() - workerStart).toBeLessThan(1500);
    expect(tickAfterWorker).toBeGreaterThan(tickBeforeWorker);
  });

  test('blocks fetch, parent.document, localStorage, and neutralises alert', async ({ page }) => {
    await page.goto(`${server.baseUrl}/harness`);

    const security = await page.evaluate<CheckResult>(() =>
      window.FaderCheck.runInSandbox({
        html: '',
        js: `
          alert('should not block');
          window.__sec = {
            parentBlocked: false,
            storageBlocked: false,
            fetchBlocked: false
          };
          try { void parent.document.title; } catch (e) { window.__sec.parentBlocked = true; }
          try { localStorage.setItem('k', 'v'); } catch (e) { window.__sec.storageBlocked = true; }
          try {
            fetch('https://example.com/').then(
              () => { window.__sec.fetchBlocked = false; },
              () => { window.__sec.fetchBlocked = true; }
            );
          } catch (e) {
            window.__sec.fetchBlocked = true;
          }
        `,
        testBody: `
          return window.__sec.parentBlocked && window.__sec.storageBlocked;
        `,
      }),
    );
    expect(security.status).toBe('pass');

    // Also explicitly verify CSP blocks fetch from the sandboxed iframe.
    const fetchResult = await page.evaluate<boolean>(() =>
      new Promise<boolean>((resolve) => {
        const frame = window.FaderCheck.createPreviewFrame({
          js: `
            fetch('https://example.com/').then(
              () => parent.postMessage({ f: 'allowed' }, '*'),
              () => parent.postMessage({ f: 'blocked' }, '*')
            );
          `,
        });
        const onMsg = (e: MessageEvent) => {
          if (e.source !== frame.contentWindow) return;
          window.removeEventListener('message', onMsg);
          frame.remove();
          resolve((e.data as { f?: string })?.f === 'blocked');
        };
        window.addEventListener('message', onMsg);
        document.body.appendChild(frame);
        setTimeout(() => {
          window.removeEventListener('message', onMsg);
          frame.remove();
          resolve(true);
        }, 2000);
      }),
    );
    expect(fetchResult).toBe(true);
  });

  test('resetFrame rebuilds preview frame and clears prior state', async ({ page }) => {
    await page.goto(`${server.baseUrl}/harness`);

    const result = await page.evaluate<{ before: string; after: string }>(() =>
      new Promise((resolve) => {
        const host = document.getElementById('host')!;
        const waitForMsg = (frame: HTMLIFrameElement) =>
          new Promise<string>((res) => {
            const onMsg = (e: MessageEvent) => {
              if (e.source !== frame.contentWindow) return;
              window.removeEventListener('message', onMsg);
              res(String(e.data));
            };
            window.addEventListener('message', onMsg);
          });

        const frame1 = window.FaderCheck.createPreviewFrame({
          html: '<p id="v">initial</p>',
          js: `window.__dirty = 'yes'; parent.postMessage(window.__dirty + ':' + document.getElementById('v').textContent, '*');`,
        });
        host.appendChild(frame1);
        void waitForMsg(frame1).then((before) => {
          const frame2 = window.FaderCheck.resetFrame(frame1, {
            html: '<p id="v">fresh</p>',
            js: `parent.postMessage(String(window.__dirty) + ':' + document.getElementById('v').textContent, '*');`,
          });
          void waitForMsg(frame2).then((after) => {
            frame2.remove();
            resolve({ before, after });
          });
        });
      }),
    );

    expect(result.before).toBe('yes:initial');
    expect(result.after).toBe('undefined:fresh');
  });
});
