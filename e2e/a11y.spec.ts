import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { resolve } from 'node:path';
import { buildDevPage } from '../src/build/dev-page.mjs';
import { startStaticTestServer } from './server';
import type { StaticTestServer } from './server';

let server: StaticTestServer;

test.beforeAll(async () => {
  const [webPage, mathPage] = await Promise.all([
    buildDevPage(resolve('examples/accessible-contact-form.fader')),
    buildDevPage(resolve('examples/linear-equation-practice.fader')),
  ]);
  server = await startStaticTestServer({
    '/web': webPage.html,
    '/math': mathPage.html,
  });
});

test.afterAll(async () => {
  await server.close();
});

async function assertNoSeriousOrCriticalA11yIssues(page: Page, contextName: string): Promise<void> {
  const results = await new AxeBuilder({ page }).analyze();
  const severe = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(
    severe,
    `Expected zero serious/critical axe violations on "${contextName}", got:\n${JSON.stringify(severe, null, 2)}`,
  ).toEqual([]);
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`axe accessibility scans (${scheme} mode)`, () => {
    test.use({ colorScheme: scheme });

    test('passes on first step, student step before/after check, mistake rung, order rung, and offer', async ({ page }) => {
      await page.goto(`${server.baseUrl}/math`);

      // 1. First step (fully worked)
      await assertNoSeriousOrCriticalA11yIssues(page, `${scheme}: first step`);

      // 2. Mistake rung
      await page.locator('#fader-support-level').selectOption('1');
      await assertNoSeriousOrCriticalA11yIssues(page, `${scheme}: mistake rung before check`);
      await page.locator('textarea').fill('Should subtract 2 instead of adding 2.');
      await page.getByRole('button', { name: 'Check' }).click();
      await assertNoSeriousOrCriticalA11yIssues(page, `${scheme}: mistake rung after reveal`);

      // 3. Order rung
      await page.locator('#fader-support-level').selectOption('2');
      await assertNoSeriousOrCriticalA11yIssues(page, `${scheme}: order rung`);

      // 4. Student step before check & after check (fail + pass) & adaptive offer
      await page.locator('#fader-support-level').selectOption('6'); // steps 2..5 student
      await page.getByRole('button', { name: 'Next' }).click(); // Step 2
      await assertNoSeriousOrCriticalA11yIssues(page, `${scheme}: student step before check`);

      await page.locator('textarea').fill('999');
      await page.getByRole('button', { name: 'Check' }).click();
      await assertNoSeriousOrCriticalA11yIssues(page, `${scheme}: student step after fail`);

      await page.locator('textarea').fill('3');
      await page.getByRole('button', { name: 'Check' }).click();
      await assertNoSeriousOrCriticalA11yIssues(page, `${scheme}: student step after pass`);

      // Trigger adaptive offer (pass Step 3)
      await page.getByRole('button', { name: 'Next' }).click();
      await page.locator('textarea').fill('Keep balance and divide both sides.');
      await page.getByRole('button', { name: 'Check' }).click();
      await expect(page.locator('.fader-offer-text')).toBeVisible();
      await assertNoSeriousOrCriticalA11yIssues(page, `${scheme}: adaptive offer showing`);
    });

    test('passes on web lesson with live preview and target result', async ({ page }) => {
      await page.goto(`${server.baseUrl}/web`);
      await page.locator('#fader-support-level').selectOption('3');
      await page.getByRole('button', { name: 'Next' }).click();
      await page.getByRole('button', { name: 'Next' }).click();
      await assertNoSeriousOrCriticalA11yIssues(page, `${scheme}: web lesson with preview`);
    });
  });
}

test.describe('reduced motion accessibility', () => {
  test.use({ reducedMotion: 'reduce' });

  test('disables animations under prefers-reduced-motion: reduce and passes axe', async ({ page }) => {
    await page.goto(`${server.baseUrl}/math`);
    const animName = await page.locator('.fader-step-card').evaluate((el) => getComputedStyle(el).animationName);
    expect(animName).toBe('none');
    await assertNoSeriousOrCriticalA11yIssues(page, 'reduced-motion');
  });
});
