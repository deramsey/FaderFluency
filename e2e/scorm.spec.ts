import { expect, test } from '@playwright/test';
import JSZip from 'jszip';
import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';
import type { ViteDevServer } from 'vite';
import { startStaticTestServer } from './server';
import type { StaticTestServer } from './server';

const lms = `<!doctype html><html lang="en"><title>Test LMS</title>
<script>
const stored = { 'cmi.core.lesson_status': 'not attempted' };
let working = {}, active = false;
window.scormTest = { stored, finishes: 0 };
window.API = {
  LMSInitialize() { active = true; working = { ...stored }; return 'true'; },
  LMSGetValue(key) { return active ? working[key] ?? '' : ''; },
  LMSSetValue(key, value) { if (!active) return 'false'; working[key] = value; return 'true'; },
  LMSCommit() { if (!active) return 'false'; Object.assign(stored, working); return 'true'; },
  LMSFinish() { if (!active) return 'false'; active = false; window.scormTest.finishes++; return 'true'; }
};
</script>
<iframe title="Course" src="/sco"></iframe></html>`;

let editor: ViteDevServer;
let lmsServer: StaticTestServer;

test.beforeAll(async () => {
  editor = await createServer({ configFile: 'vite.config.ts', server: { host: '127.0.0.1', port: 0 } });
  await editor.listen();
  lmsServer = await startStaticTestServer({ '/lms': lms, '/idle': '<title>Idle</title>' });
});

test.afterAll(async () => {
  await Promise.all([editor?.close(), lmsServer?.close()]);
});

test('downloads SCORM from the editor and launches, resumes, and completes it in an LMS frame', async ({ page }) => {
  await page.goto(editor.resolvedUrls!.local[0]!);
  await page.locator('input[type=file]').setInputFiles('examples/linear-equation-practice.fader');
  await expect(page.getByRole('status').filter({ hasText: 'Opened linear-equation-practice.fader' })).toBeVisible();
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  const start = dialog.getByLabel('Starting support level');
  const last = await start.locator('option').last().getAttribute('value');
  await start.selectOption(last!);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: 'Download SCORM 1.2 Package (Canvas)' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('solve-and-verify-a-linear-equation-scorm.zip');
  const zip = await JSZip.loadAsync(await readFile(await download.path()), { checkCRC32: true });
  const manifest = await zip.file('imsmanifest.xml')!.async('text');
  const launchFile = /<resource[^>]+href="([^"]+)"/.exec(manifest)?.[1];
  expect(launchFile).toBe('index.html');
  lmsServer.setPage('/sco', await zip.file(launchFile!)!.async('text'));

  await page.goto(`${lmsServer.baseUrl}/lms`);
  const iframe = page.locator('iframe[title=Course]');
  const course = iframe.contentFrame();
  const next = course.getByRole('button', { name: 'Next', exact: true });
  const field = (key: string) => page.evaluate((k) => Reflect.get(window, 'scormTest').stored[k], key);

  await expect(course.getByLabel('Support level')).toHaveValue(last!);
  await course.getByLabel('Your turn').fill('2x = 6');
  await course.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(course.locator('.fader-feedback-pass')).toBeVisible();
  await next.click();
  await course.getByLabel('Your turn').fill('unsubmitted response');
  await iframe.evaluate((frame: HTMLIFrameElement) => { frame.src = '/idle'; });
  await expect.poll(() => page.evaluate(() => Reflect.get(window, 'scormTest').finishes)).toBe(1);
  await expect.poll(() => field('cmi.core.lesson_location')).toBe('1');
  expect(await field('cmi.core.lesson_status')).toBe('incomplete');
  // 1 of the lesson's 4 auto-checked steps is correct so far, so the score is 25, not 100.
  expect(await field('cmi.core.score.raw')).toBe('25');
  expect(await field('cmi.suspend_data')).not.toContain('unsubmitted response');

  await iframe.evaluate((frame: HTMLIFrameElement) => { frame.src = '/sco'; });
  await expect(course.getByTestId('progress-line')).toHaveText('Step 2 of 5');
  await expect(course.getByLabel('Support level')).toHaveValue(last!);
  await expect(course.getByLabel('Your turn')).toHaveValue('');
  await course.getByLabel('Your turn').fill('4');
  await course.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(course.locator('.fader-feedback-fail')).toBeVisible();
  await expect.poll(() => field('cmi.core.score.raw')).toBe('25'); // a miss adds nothing
  for (let step = 3; step <= 5; step++) {
    await next.click();
    await expect(course.getByTestId('progress-line')).toHaveText(`Step ${step} of 5`);
  }
  await expect.poll(() => field('cmi.core.lesson_status')).toBe('completed');
});
