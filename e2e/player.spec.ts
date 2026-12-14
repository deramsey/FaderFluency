import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import { buildDevPage } from '../src/build/dev-page.mjs';
import { startStaticTestServer } from './server';
import type { StaticTestServer } from './server';

let server: StaticTestServer;

test.beforeAll(async () => {
  const [formPage, a11yFormPage, mathPage, afterAttemptPage] = await Promise.all([
    buildDevPage(resolve('examples/handle-form-submit.fader')),
    buildDevPage(resolve('examples/accessible-contact-form.fader')),
    buildDevPage(resolve('examples/linear-equation-practice.fader')),
    buildDevPage(resolve('examples/linear-equation-practice.fader'), {
      startRung: 7,
      revealMode: 'after-attempt',
    }),
  ]);

  server = await startStaticTestServer({
    '/form': formPage.html,
    '/web-a11y': a11yFormPage.html,
    '/math': mathPage.html,
    '/after-attempt': afterAttemptPage.html,
  });
});

test.afterAll(async () => {
  await server.close();
});

test.describe('Phase 3 step-through player E2E', () => {
  test('1. Keyboard-only walkthrough (Tab, Shift+Tab, Enter, Space, Arrow keys)', async ({ page }) => {
    await page.goto(`${server.baseUrl}/form`);

    // Reach Support level <select> via Tab without clicking.
    let reachedSelect = false;
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press('Tab');
      const id = await page.evaluate(() => document.activeElement?.id ?? '');
      if (id === 'fader-support-level') {
        reachedSelect = true;
        break;
      }
    }
    expect(reachedSelect).toBe(true);

    // Move to rung 2 ("You do 2 of 4 steps": steps 3 and 4 are student steps).
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('#fader-support-level')).toHaveValue('2');

    // Tab into Step 1 explanation textarea and verify ArrowRight does NOT jump steps while focused inside a text field.
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      const tag = await page.evaluate(() => document.activeElement?.tagName ?? '');
      if (tag === 'TEXTAREA') break;
    }
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('TEXTAREA');
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('progress-line')).toHaveText('Step 1 of 4');

    // Tab until we reach Next button and press Enter twice to reach Step 3.
    const pressNextByKeyboard = async () => {
      for (let i = 0; i < 15; i++) {
        await page.keyboard.press('Tab');
        const label = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? '');
        if (label === 'Next') {
          await page.keyboard.press('Enter');
          return;
        }
      }
      throw new Error('Could not reach Next button via Tab');
    };

    await pressNextByKeyboard();
    await expect(page.getByTestId('progress-line')).toHaveText('Step 2 of 4');
    // Focus moved to new step heading (h2[tabindex="-1"]).
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('H2');

    // ArrowRight works when focus is NOT in a text field!
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('progress-line')).toHaveText('Step 3 of 4');
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('H2');

    // Tab into Step 3 textarea, type answer, verify Tab leaves textarea (never traps focus).
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('TEXTAREA');
    await page.keyboard.type('e.preventDefault()');

    // Tab to Check, then Tab to Hint, open Hint via Space, Shift+Tab back to Check and press Enter.
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.textContent?.trim())).toBe('Check');
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.textContent?.trim())).toBe('Hint');
    await page.keyboard.press('Space');
    await expect(page.locator('.fader-hint')).toContainText('default');

    // Tab back to Check and submit via Enter.
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter');
    await expect(page.locator('.fader-feedback-pass')).toContainText('Correct.');

    // Move to Step 4 using ArrowRight from heading/body.
    await page.locator('h2.fader-step-heading').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('progress-line')).toHaveText('Step 4 of 4');
    await expect(page.locator('.fader-complete')).toBeVisible();
    await expect(page.locator('.fader-complete')).toContainText('You have been through every step.');
  });

  test('2. Support-level change keeps place and typed attempts', async ({ page }) => {
    await page.goto(`${server.baseUrl}/form`);
    await page.locator('#fader-support-level').selectOption('2'); // steps 3 & 4 are student
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByTestId('progress-line')).toHaveText('Step 3 of 4');

    const textarea = page.locator('textarea');
    await textarea.fill('e.preventDefault() // draft');

    // Switch to higher rung (4: Solve it yourself) and back to rung 2.
    const select = page.locator('#fader-support-level');
    await select.focus();
    await select.selectOption('4');
    await expect(page.getByTestId('progress-line')).toHaveText('Step 3 of 4');
    // Focus stays on <select> because logical step did not change.
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('fader-support-level');
    await expect(page.locator('textarea')).toHaveValue('e.preventDefault() // draft');

    await select.selectOption('2');
    await expect(page.getByTestId('progress-line')).toHaveText('Step 3 of 4');
    await expect(page.locator('textarea')).toHaveValue('e.preventDefault() // draft');
  });

  test('3. Persistence across reload and resilience when localStorage throws', async ({ page, context }) => {
    await page.goto(`${server.baseUrl}/form`);
    await page.locator('#fader-support-level').selectOption('2');
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    await page.locator('textarea').fill('saved attempt');
    // Wait for 300 ms debounced save.
    await page.waitForTimeout(450);

    await page.reload();
    await expect(page.locator('#fader-support-level')).toHaveValue('2');
    await expect(page.getByTestId('progress-line')).toHaveText('Step 3 of 4');
    await expect(page.locator('textarea')).toHaveValue('saved attempt');

    // Start over clears saved state and announces "Started over."
    await page.getByRole('button', { name: 'Start over' }).click();
    await expect(page.locator('#fader-support-level')).toHaveValue('0');
    await expect(page.getByTestId('progress-line')).toHaveText('Step 1 of 4');
    await expect(page.getByTestId('live-region')).toHaveText('Started over.');

    // Simulate broken/blocked localStorage in a new page.
    const brokenPage = await context.newPage();
    await brokenPage.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new Error('Storage disabled');
        },
      });
    });
    await brokenPage.goto(`${server.baseUrl}/form`);
    await expect(brokenPage.locator('h1')).toHaveText('Handle a form submit');
    await brokenPage.getByRole('button', { name: 'Next' }).click();
    await expect(brokenPage.getByTestId('progress-line')).toHaveText('Step 2 of 4');
    await brokenPage.close();
  });

  test('4. No-JS fallback displays the full worked example', async ({ browser }) => {
    const noJsContext = await browser.newContext({ javaScriptEnabled: false });
    const page = await noJsContext.newPage();
    await page.goto(`${server.baseUrl}/form`);

    await expect(page.locator('#fader-static')).toBeVisible();
    await expect(page.locator('#fader-static h1')).toHaveText('Handle a form submit');
    await expect(page.locator('#fader-static .fader-static-step')).toHaveCount(4);
    await expect(page.locator('#fader-static')).toContainText('e.preventDefault();');
    await noJsContext.close();
  });

  test('5. Adaptive offers appear after two consecutive passes/misses, can be dismissed or accepted', async ({ page }) => {
    await page.goto(`${server.baseUrl}/math`);
    // Rungs for linear-equation-practice: 0=worked, 1=mistake, 2=order, 3..7=fade(1..5)
    // Choose rung 6 (You do 4 of 5 steps: steps 2,3,4,5 are student steps).
    await page.locator('#fader-support-level').selectOption('6');

    // Pass Step 2 (answer 3)
    await page.getByRole('button', { name: 'Next' }).click();
    await page.locator('textarea').fill('3');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.locator('.fader-feedback-pass')).toBeVisible();
    await expect(page.locator('.fader-offer-text')).toHaveCount(0);

    // Pass Step 3 (keywords: balance, divide)
    await page.getByRole('button', { name: 'Next' }).click();
    await page.locator('textarea').fill('Keep balance and divide both sides.');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.locator('.fader-offer-text')).toHaveText('You have got two in a row. Try less support?');

    // Offer is NOT auto-applied: still on rung 6.
    await expect(page.locator('#fader-support-level')).toHaveValue('6');

    // Dismiss offer -> disappears, stays on rung 6.
    await page.getByRole('button', { name: 'No thanks' }).click();
    await expect(page.locator('.fader-offer-text')).toHaveCount(0);
    await expect(page.locator('#fader-support-level')).toHaveValue('6');

    // Two misses in a row after dismissal -> offers more support (down 1 rung to rung 5).
    await page.getByRole('button', { name: 'Next' }).click(); // Step 4 (pattern)
    await page.locator('textarea').fill('wrong');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.locator('.fader-offer-text')).toHaveCount(0);

    await page.getByRole('button', { name: 'Next' }).click(); // Step 5 (unchecked self-rate)
    await page.getByRole('button', { name: 'Check my work' }).click();
    await page.getByRole('button', { name: 'Not yet' }).click();
    await expect(page.locator('.fader-offer-text')).toHaveText('That was tricky. Want more support?');

    // Accept offer -> moves exactly one rung (6 -> 5).
    await page.getByRole('button', { name: 'Yes, show more' }).click();
    await expect(page.locator('#fader-support-level')).toHaveValue('5');
  });

  test('6. All check types end-to-end (math, answer, keywords, pattern, unchecked, and web test + preview)', async ({ page }) => {
    await page.goto(`${server.baseUrl}/math`);
    // Rung 7: Solve it yourself (all 5 steps are student steps).
    await page.locator('#fader-support-level').selectOption('7');

    // Step 1: math
    await page.locator('textarea').fill('2x = 5');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.locator('.fader-feedback-fail')).toBeVisible();
    await page.locator('textarea').fill('4x = 12');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.locator('.fader-feedback-pass')).toContainText('Correct.');

    // Step 2: answer with tolerance
    await page.getByRole('button', { name: 'Next' }).click();
    await page.locator('textarea').fill('not a number');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.locator('.fader-feedback-fail')).toContainText('Enter a number.');
    await page.locator('textarea').fill('3.005');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.locator('.fader-feedback-pass')).toContainText('Correct.');

    // Step 3: keywords
    await page.getByRole('button', { name: 'Next' }).click();
    await page.locator('textarea').fill('Keep it in balance.');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.locator('.fader-feedback-fail')).toContainText('divide');
    await page.locator('textarea').fill('Keep balance and divide both sides.');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.locator('.fader-feedback-pass')).toContainText('Correct.');

    // Step 4: pattern
    await page.getByRole('button', { name: 'Next' }).click();
    await page.locator('textarea').fill('y = 3');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.locator('.fader-feedback-fail')).toBeVisible();
    await page.locator('textarea').fill('X = 3');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.locator('.fader-feedback-pass')).toContainText('Correct.');

    // Step 5: unchecked self-assessment
    await page.getByRole('button', { name: 'Next' }).click();
    await page.locator('textarea').fill('2(3)+2 = 8');
    await page.getByRole('button', { name: 'Check my work' }).click();
    await expect(page.locator('.fader-reveal-box')).toContainText('Original step');
    await page.getByRole('button', { name: 'I got it' }).click();
    await expect(page.getByRole('button', { name: 'I got it' })).toHaveAttribute('aria-pressed', 'true');

    // Web code test + live preview + target result + Reset (handle-form-submit.fader)
    await page.goto(`${server.baseUrl}/form`);
    await expect(page.locator('.fader-web-workspace')).toBeVisible();
    await expect(page.locator('iframe[title="Live preview"]')).toBeVisible();
    await expect(page.locator('iframe[title="Target result"]')).toBeVisible();

    await page.locator('#fader-support-level').selectOption('1'); // Step 4 is student
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByTestId('progress-line')).toHaveText('Step 4 of 4');

    // Failing JS code
    await page.locator('textarea').fill('  // missing error check\n});');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.locator('.fader-feedback-fail')).toContainText('Show an error message');

    // Passing JS code
    await page.locator('textarea').fill("  if (form.email.value === '') { showError(); }\n});");
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.locator('.fader-feedback-pass')).toContainText('Correct.');

    // Run and Reset buttons update and reset the live preview
    await page.getByRole('button', { name: 'Run' }).click();
    await expect(page.getByTestId('live-region')).toHaveText('Live preview updated.');
    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(page.getByTestId('live-region')).toHaveText('Preview reset.');

    // Web design accessibility test lesson
    await page.goto(`${server.baseUrl}/web-a11y`);
    await page.locator('#fader-support-level').selectOption('3'); // fade rung 1: step 3 is student
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    await page.locator('textarea').fill('<button type="submit"></button></form>');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.locator('.fader-feedback-fail')).toContainText('accessible name');
    await page.locator('textarea').fill('<button type="submit">Send message</button></form>');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.locator('.fader-feedback-pass')).toContainText('Correct.');
  });

  test('7. Order rung works with Move up / Move down buttons and announces moves and check', async ({ page }) => {
    await page.goto(`${server.baseUrl}/web-a11y`);
    // Rung 2 is Put the steps in order.
    await page.locator('#fader-support-level').selectOption('2');
    await expect(page.getByTestId('progress-line')).toHaveText('Reorder the steps');

    // Check initial shuffled order fails and offers Show correct order.
    await page.getByRole('button', { name: 'Check order' }).click();
    await expect(page.locator('.fader-feedback-fail')).toContainText('Not quite.');
    await expect(page.getByTestId('live-region')).toContainText('Not quite.');

    // Reorder items into lesson order [0, 1, 2] using only Move up buttons.
    for (let target = 0; target < 3; target++) {
      while (true) {
        const currentIndices = await page
          .locator('.fader-order-item')
          .evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-step-index'))));
        const pos = currentIndices.indexOf(target);
        if (pos <= target) break;
        await page.locator('.fader-order-item').nth(pos).getByRole('button', { name: /Move up:/ }).click();
      }
    }
    await expect(page.getByTestId('live-region')).toContainText('moved to position');

    await page.getByRole('button', { name: 'Check order' }).click();
    await expect(page.locator('.fader-feedback-pass')).toContainText('Correct. All 3 steps are in the right order.');
    await expect(page.getByTestId('live-region')).toContainText('Correct. All 3 steps are in the right order.');
  });

  test('8. Reveal mode after-attempt disables Check until text is entered', async ({ page }) => {
    await page.goto(`${server.baseUrl}/after-attempt`);
    const checkBtn = page.getByRole('button', { name: 'Check' });
    await expect(checkBtn).toBeDisabled();
    await expect(page.locator('.fader-helper-text')).toBeVisible();
    await expect(page.locator('.fader-helper-text')).toHaveText('Write an attempt first');

    await page.locator('textarea').fill('2x = 6');
    await expect(checkBtn).toBeEnabled();
    await expect(page.locator('.fader-helper-text')).toBeHidden();
  });

  test('9. Live region announces step transitions and check results', async ({ page }) => {
    await page.goto(`${server.baseUrl}/form`);
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByTestId('live-region')).toContainText('Step 2 of 4');

    await page.locator('#fader-support-level').selectOption('2');
    await expect(page.getByTestId('live-region')).toContainText('Support level changed to');
    await page.getByRole('button', { name: 'Next' }).click();
    await page.locator('textarea').fill('wrong');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.getByTestId('live-region')).toContainText('Not quite.');
  });

  test('11. Responsive at 320 px width and 200% zoom with zero horizontal scroll', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(`${server.baseUrl}/form`);
    const overflow320 = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(overflow320).toBe(false);

    // 200% zoom equivalent (640 px logical width at 200% font scaling / standard 1280px screen zoomed 200%).
    await page.setViewportSize({ width: 640, height: 480 });
    await page.goto(`${server.baseUrl}/web-a11y`);
    const overflowZoom = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(overflowZoom).toBe(false);
  });

  test('12. Works completely offline with all external network requests blocked', async ({ page }) => {
    const blockedExternal: string[] = [];
    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (url.startsWith(server.baseUrl)) {
        return route.continue();
      }
      blockedExternal.push(url);
      return route.abort();
    });

    await page.goto(`${server.baseUrl}/form`);
    await page.locator('#fader-support-level').selectOption('2');
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Next' }).click();
    await page.locator('textarea').fill('e.preventDefault()');
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.locator('.fader-feedback-pass')).toContainText('Correct.');
    expect(blockedExternal).toEqual([]);
  });
});
