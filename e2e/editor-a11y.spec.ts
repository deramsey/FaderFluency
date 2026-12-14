import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createServer } from 'vite';
import type { ViteDevServer } from 'vite';

let editor: ViteDevServer;

test.beforeAll(async () => {
  editor = await createServer({ configFile: 'vite.config.ts', server: { host: '127.0.0.1', port: 0 } });
  await editor.listen();
});

test.afterAll(async () => {
  await editor?.close();
});

async function assertCleanA11y(page: Page, label: string): Promise<void> {
  const results = await new AxeBuilder({ page }).analyze();
  const severe = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(
    severe,
    `Expected zero serious/critical axe violations on "${label}", got:\n${JSON.stringify(severe, null, 2)}`,
  ).toEqual([]);
}

test('keeps keyboard focus inside Export and returns it to the opener', async ({ page }) => {
  await page.goto(editor.resolvedUrls!.local[0]!);
  const open = page.getByRole('button', { name: 'Export', exact: true });
  await open.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Export lesson' });
  const close = dialog.getByRole('button', { name: 'Close dialog' });
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
});

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`editor axe scans (${scheme} mode)`, () => {
    test.use({ colorScheme: scheme });

    test('passes on main workspace, templates, export, and help modals with graphics', async ({ page }) => {
      await page.goto(editor.resolvedUrls!.local[0]!);
      await expect(page.locator('.brand-lockup svg')).toBeVisible();
      await assertCleanA11y(page, `${scheme}: editor workspace`);

      await page.getByRole('button', { name: 'Templates' }).click();
      await expect(page.locator('.modal-hero-art svg')).toBeVisible();
      await assertCleanA11y(page, `${scheme}: templates modal`);
      await page.getByRole('button', { name: 'Close dialog' }).click();

      await page.getByRole('button', { name: 'Help' }).click();
      await expect(page.locator('.help-art svg').first()).toBeVisible();
      await assertCleanA11y(page, `${scheme}: help modal`);
      await page.getByRole('button', { name: 'Close dialog' }).click();

      await page.getByRole('button', { name: 'Export', exact: true }).click();
      await assertCleanA11y(page, `${scheme}: export modal`);
      await page.getByRole('button', { name: 'Close dialog' }).click();
    });
  });
}
