import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { exportPrintableHtml, exportScormZip, exportStandaloneHtml } from '../../src/export';
import { verifyExportSize, verifyNoExternalReferences, verifyPlayerShell } from '../../src/export/verify';
import { lesson, n, step } from '../helpers';

describe('URLs in lesson text', () => {
  const withUrls = lesson(
    [
      step('Fetch it', {
        work: "fetch('https://api.example.com/items').then((r) => r.json());",
        why: 'See https://developer.mozilla.org/en-US/docs/Web/API/fetch for details.',
      }),
    ],
    { problem: 'Read https://developer.mozilla.org/en-US/docs/Web/API/Event/preventDefault first.', subject: 'JavaScript' },
  );

  it('exports a standalone page even though the lesson mentions URLs', () => {
    const artifact = exportStandaloneHtml(withUrls);
    expect(artifact.content as string).toContain('developer.mozilla.org');
  });

  it('exports a SCORM package for the same lesson', async () => {
    const artifact = await exportScormZip(withUrls);
    const zip = await JSZip.loadAsync(artifact.content);
    expect(await zip.file('index.html')!.async('string')).toContain('api.example.com');
  });
});

describe('player shell verification', () => {
  it('still rejects network references in the player itself', () => {
    expect(() => verifyNoExternalReferences('<script src="https://cdn.example.com/a.js"></script>')).toThrow();
    expect(() => verifyNoExternalReferences('<link href="//fonts.example.com/x.css">')).toThrow();
    expect(() => verifyNoExternalReferences('<svg xmlns="http://www.w3.org/2000/svg"></svg>')).not.toThrow();
  });

  it('applies the size budget to the shell only', () => {
    expect(() => verifyPlayerShell('x'.repeat(200 * 1024))).toThrow(/player is too large/);
    expect(() => verifyExportSize('x'.repeat(500 * 1024))).not.toThrow();
    expect(() => verifyExportSize('x'.repeat(3 * 1024 * 1024))).toThrow(/too large to export/);
  });
});

describe('long lessons', () => {
  it.each([50, 100])('exports a %i-step lesson (the rung data no longer grows with the square of the steps)', (count) => {
    const steps = Array.from({ length: count }, (_, i) =>
      step(`Step ${i + 1}`, { work: `const value${i} = compute(${i});`, why: `Because step ${i} matters.` }),
    );
    const artifact = exportStandaloneHtml(lesson(steps, { extras: ['order'], seed: 3 }));
    expect(artifact.bytes).toBeLessThan(400 * 1024);
  });

  it('keeps a 20-step lesson well under the old 150 KB figure', () => {
    expect(exportStandaloneHtml(lesson(n(20))).bytes).toBeLessThan(110 * 1024);
  });
});

it('prints the final available rung when the starting support level is stale', () => {
  const html = exportPrintableHtml(lesson([step('A')]), { startRung: 7 }).content as string;
  expect(html).not.toContain('No rungs');
  expect(html).toContain('1 rung worksheet');
  expect(html).toContain('Solve it yourself');
  expect(html.match(/class="print-rung"/g)).toHaveLength(1);
});
