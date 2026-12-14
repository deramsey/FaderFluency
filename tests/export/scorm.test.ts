import JSZip from 'jszip';
import { describe, expect, it, vi } from 'vitest';
import { exportScormZip } from '../../src/export';
import { lesson as makeLesson, step } from '../helpers';
import { buildPlayerDataFromLesson } from '../../src/player/data';
import type { SavedState } from '../../src/player/host';
import { createScormHost, findScormApi } from '../../src/player/scorm/host';

const lesson = makeLesson([
  step('First', { check: { kind: 'answer', values: ['yes'] } }),
  step('Second', { check: { kind: 'answer', values: ['no'] } }),
  step('Third'),
], { title: 'Equations < & > __FADER_SCRIPT__' });
const data = buildPlayerDataFromLesson(lesson);
const progress: SavedState = { v: 1, rung: 2, position: 1, visited: [0, 1] };

function mockLms() {
  const values = new Map<string, string>();
  const api = {
    LMSInitialize: vi.fn(() => 'true'),
    LMSGetValue: vi.fn((key: string) => values.get(key) ?? ''),
    LMSSetValue: vi.fn((key: string, value: string) => { values.set(key, value); return 'true'; }),
    LMSCommit: vi.fn(() => 'true'),
    LMSFinish: vi.fn(() => 'true'),
  };
  return { api, values };
}

describe('SCORM 1.2 export', () => {
  it('packages a root manifest plus the offline player with the selected settings', async () => {
    const artifact = await exportScormZip(lesson, { kind: 'web', settings: { startRung: 2, hintsEnabled: false } });
    expect(artifact.filename).toBe('equations-fader-script-scorm.zip');
    expect(artifact.mimeType).toBe('application/zip');
    expect(artifact.bytes).toBe((artifact.content as Uint8Array).length);
    const zip = await JSZip.loadAsync(artifact.content, { checkCRC32: true });
    expect(Object.keys(zip.files)).toEqual(['imsmanifest.xml', 'index.html']);
    const manifest = await zip.file('imsmanifest.xml')!.async('string');
    expect(manifest).toContain('<schemaversion>1.2</schemaversion>');
    expect(manifest).toContain('<title>Equations &lt; &amp; &gt; __FADER_SCRIPT__</title>');
    expect(manifest).toContain('adlcp:scormtype="sco" href="index.html"');
    const page = await zip.file('index.html')!.async('string');
    expect(page).toContain('id="fader-static"');
    expect(page).toContain('LMSInitialize');
    expect(page).toContain('"startRung":2,"hintsEnabled":false');
    expect(page).toContain('"kind":"web"');
  });

  it('rejects invalid lessons before creating a package', async () => {
    await expect(exportScormZip({ ...lesson, title: '' })).rejects.toThrow('Fix the lesson before exporting');
  });
});

describe('SCORM 1.2 host', () => {
  it('resumes progress and best auto-check outcomes without sending typed attempts', async () => {
    const { api, values } = mockLms();
    let host = createScormHost(data, api);
    expect(await host.load(data.id)).toBeNull();
    host.report({ type: 'checked', autoChecked: true, stepIndex: 0, correct: true });
    host.report({ type: 'checked', autoChecked: true, stepIndex: 0, correct: false });
    host.report({ type: 'checked', autoChecked: false, stepIndex: 1, correct: true });
    host.save(data.id, { ...progress, attempts: { 0: { text: 'private response', hintOpened: false, revealed: false, explanationRevealed: false } } });
    expect(values.get('cmi.suspend_data')).not.toContain('private response');
    expect(values.get('cmi.core.lesson_location')).toBe('1');
    expect(values.get('cmi.core.lesson_status')).toBe('incomplete');
    expect(values.get('cmi.core.exit')).toBe('suspend');
    // One of the lesson's two auto-checked steps is correct; the other has not been answered yet.
    expect(values.get('cmi.core.score.raw')).toBe('50');
    host.finish?.();
    host.finish?.();
    expect(api.LMSFinish).toHaveBeenCalledTimes(1);

    host = createScormHost(data, api);
    expect(await host.load(data.id)).toMatchObject({ ...progress, attempts: {} });
    host.report({ type: 'checked', autoChecked: true, stepIndex: 1, correct: false });
    host.save(data.id, { ...progress, position: 2, visited: [0, 1, 2] });
    expect(values.get('cmi.core.score.raw')).toBe('50');
    expect(values.get('cmi.core.lesson_status')).toBe('completed');
    host.clear(data.id);
    expect(values.get('cmi.core.lesson_status')).toBe('completed');
    expect(values.get('cmi.core.score.raw')).toBe('50');
    expect(await createScormHost(data, api).load(data.id)).toMatchObject({ rung: 0, position: 0, visited: [] });
  });

  it('divides the score by every auto-checked step, not only the ones attempted so far', () => {
    const five = buildPlayerDataFromLesson(
      makeLesson(Array.from({ length: 5 }, (_, i) => step('S' + i, { check: { kind: 'answer', values: ['a'] } }))),
    );
    const { api, values } = mockLms();
    const host = createScormHost(five, api);
    host.report({ type: 'checked', autoChecked: true, stepIndex: 0, correct: true });
    host.save(five.id, { v: 1, rung: 1, position: 0, visited: [0] });
    expect(values.get('cmi.core.score.raw')).toBe('20');
    expect(values.get('cmi.core.lesson_status')).toBe('incomplete');
    for (const i of [1, 2, 3, 4]) host.report({ type: 'checked', autoChecked: true, stepIndex: i, correct: true });
    host.save(five.id, { v: 1, rung: 1, position: 4, visited: [0, 1, 2, 3, 4] });
    expect(values.get('cmi.core.score.raw')).toBe('100');
    expect(values.get('cmi.core.lesson_status')).toBe('completed');
  });

  it('reports no score without checks and retries a failed commit at exit', () => {
    const { api, values } = mockLms();
    api.LMSCommit.mockImplementationOnce(() => { throw new Error('temporarily unavailable'); });
    const host = createScormHost(data, api);
    host.save(data.id, progress);
    expect(values.has('cmi.core.score.raw')).toBe(false);
    host.finish?.();
    expect(api.LMSCommit).toHaveBeenCalledTimes(2);
    expect(api.LMSFinish).toHaveBeenCalledOnce();
  });

  it('ignores foreign suspend data and falls back when initialization fails', async () => {
    const { api, values } = mockLms();
    values.set('cmi.suspend_data', JSON.stringify({ ...progress, id: 'different-lesson', flags: '110' }));
    expect(await createScormHost(data, api).load(data.id)).toBeNull();
    api.LMSInitialize.mockReturnValueOnce('false');
    expect(createScormHost(data, api).finish).toBeUndefined();
  });

  it('finds the LMS through the opener when a parent denies API access', () => {
    const { api } = mockLms();
    const opener = { API: api };
    const parent = { get API() { throw new DOMException('Cross-origin frame', 'SecurityError'); } };
    expect(findScormApi({ parent, opener } as unknown as Window)).toBe(api);
  });
});
