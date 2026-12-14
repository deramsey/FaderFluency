import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { build } from 'esbuild';
import { resolve } from 'node:path';
import { buildDevPage } from '../src/build/dev-page.mjs';
import { startStaticTestServer } from './server';
import type { StaticTestServer } from './server';

declare global {
  interface Window {
    FaderCheck: typeof import('../src/check');
  }
}

let server: StaticTestServer;

test.beforeAll(async () => {
  const [form, math] = await Promise.all([
    buildDevPage(resolve('examples/handle-form-submit.fader')),
    buildDevPage(resolve('examples/linear-equation-practice.fader')),
  ]);
  const out = await build({
    entryPoints: [resolve('src/check/index.ts')],
    bundle: true,
    format: 'iife',
    globalName: 'FaderCheck',
    platform: 'browser',
    write: false,
  });
  const js = (out.outputFiles[0]?.text ?? '').replace(/<\/script/gi, '<\\/script');
  const harness = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Harness</title></head><body><script>${js}</script></body></html>`;
  server = await startStaticTestServer({ '/form': form.html, '/math': math.html, '/harness': harness });
});

test.afterAll(async () => {
  await server.close();
});

const focusId = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset?.focusId ?? document.activeElement?.tagName ?? 'none');

test.describe('keyboard focus survives re-rendering', () => {
  test('stays on Check after a keyboard check, whether the answer is right or wrong', async ({ page }) => {
    await page.goto(`${server.baseUrl}/form`);
    await page.locator('#fader-support-level').selectOption('2'); // steps 3 and 4 are yours
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    expect(await page.locator('h2').first().textContent()).toContain('Stop the default action');

    await page.locator('textarea').fill('wrong answer');
    await page.getByRole('button', { name: 'Check', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.fader-feedback-fail')).toBeVisible();
    expect(await focusId(page)).toBe('check');

    await page.locator('textarea').fill('e.preventDefault()');
    await page.getByRole('button', { name: 'Check', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.fader-feedback-pass')).toBeVisible();
    expect(await focusId(page)).toBe('check');
  });

  test('stays on the self-rating buttons for an unchecked step', async ({ page }) => {
    await page.goto(`${server.baseUrl}/math`);
    await page.locator('#fader-support-level').selectOption('6');
    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Next' }).click(); // step 5, unchecked
    await page.getByRole('button', { name: 'Check my work' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Not yet' })).toBeVisible();
    expect(await focusId(page)).toBe('check');

    await page.getByRole('button', { name: 'I got it' }).focus();
    await page.keyboard.press('Enter');
    expect(await focusId(page)).toBe('got-it');
  });
});

test.describe('pacing offers', () => {
  async function reachOffer(page: Page) {
    await page.goto(`${server.baseUrl}/math`);
    await page.locator('#fader-support-level').selectOption('6');
    await page.getByRole('button', { name: 'Next' }).click();
    await page.locator('textarea').fill('3');
    await page.getByRole('button', { name: 'Check', exact: true }).click();
    await expect(page.locator('.fader-feedback-pass')).toBeVisible();
    await page.getByRole('button', { name: 'Next' }).click();
    await page.locator('textarea').fill('Keep balance and divide both sides.');
    await page.getByRole('button', { name: 'Check', exact: true }).click();
    await expect(page.locator('.fader-offer-text')).toBeVisible();
  }

  test('a new offer is announced to screen readers', async ({ page }) => {
    await reachOffer(page);
    await expect(page.getByTestId('live-region')).toContainText('Try less support?');
  });

  test('dismissing an offer returns focus to the step instead of the page body', async ({ page }) => {
    await reachOffer(page);
    await page.getByRole('button', { name: 'No thanks' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.fader-offer-text')).toHaveCount(0);
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('H2');
  });

  test('a manual support-level change removes a waiting offer', async ({ page }) => {
    await reachOffer(page);
    await page.locator('#fader-support-level').selectOption('3');
    await expect(page.locator('.fader-offer-text')).toHaveCount(0);
  });
});

test.describe('loop guard in preview frames', () => {
  const frameTitle = async (page: Page, js: string, budgetMs: number, waitMs: number) => {
    await page.goto(`${server.baseUrl}/harness`);
    await page.evaluate(
      ([code, budget]) => {
        const frame = document.createElement('iframe');
        frame.setAttribute('sandbox', 'allow-scripts');
        frame.srcdoc = window.FaderCheck.buildSandboxDocument({ js: code as string }, undefined, budget as number);
        document.body.appendChild(frame);
      },
      [js, budgetMs],
    );
    await page.waitForTimeout(waitMs);
    const frame = page.frames().find((f) => f !== page.mainFrame());
    return frame!.title();
  };

  test('a legitimate loop run long after the page loaded is not cut off', async ({ page }) => {
    const title = await frameTitle(
      page,
      `setTimeout(function () { var n = 0; try { for (var i = 0; i < 5000; i++) n += i; document.title = 'LOOP-OK ' + n; } catch (e) { document.title = 'LOOP-THREW ' + e.message; } }, 900);`,
      500,
      1800,
    );
    expect(title).toBe('LOOP-OK 12497500');
  });

  test('a loop that never ends is still stopped, even when it starts long after load', async ({ page }) => {
    const title = await frameTitle(
      page,
      `setTimeout(function () { try { while (true) {} } catch (e) { document.title = 'STOPPED ' + e.message; } }, 900);`,
      500,
      3000,
    );
    expect(title).toBe('STOPPED __FADER_TIMEOUT__');
  });
});
