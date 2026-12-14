import { build } from 'esbuild';
import { describe, expect, it } from 'vitest';
import { MESSAGES, runCheck } from '../../src/check';
import type { Check } from '../../src/core';

describe('runCheck dispatcher', () => {
  const cases: { name: string; check: Check; attempt: string; expectedStatus: 'pass' | 'fail' | 'error' }[] = [
    { name: 'answer pass', check: { kind: 'answer', values: ['42'] }, attempt: ' 42 ', expectedStatus: 'pass' },
    { name: 'answer fail', check: { kind: 'answer', values: ['42'] }, attempt: '41', expectedStatus: 'fail' },
    { name: 'keywords pass', check: { kind: 'keywords', values: ['mean', 'sd'] }, attempt: 'mean and sd', expectedStatus: 'pass' },
    { name: 'keywords fail', check: { kind: 'keywords', values: ['mean', 'sd'] }, attempt: 'mean only', expectedStatus: 'fail' },
    { name: 'pattern pass', check: { kind: 'pattern', values: ['^\\d+$'] }, attempt: '99', expectedStatus: 'pass' },
    { name: 'pattern fail', check: { kind: 'pattern', values: ['^\\d+$'] }, attempt: 'nine', expectedStatus: 'fail' },
    { name: 'pattern invalid error', check: { kind: 'pattern', values: ['('] }, attempt: 'x', expectedStatus: 'error' },
    { name: 'math pass', check: { kind: 'math', values: ['2x + 2'] }, attempt: '2(x+1)', expectedStatus: 'pass' },
    { name: 'math fail', check: { kind: 'math', values: ['2x + 2'] }, attempt: '2x + 3', expectedStatus: 'fail' },
    { name: 'test missing error', check: { kind: 'test', values: ['missing'] }, attempt: 'console.log(1)', expectedStatus: 'error' },
  ];

  for (const c of cases) {
    it(c.name, async () => {
      const res = await runCheck(c.check, c.attempt, { tests: {} });
      expect(res.status).toBe(c.expectedStatus);
    });
  }

  it('rejects empty attempts for every check kind', async () => {
    const checks: Check[] = [
      { kind: 'answer', values: ['a'] },
      { kind: 'keywords', values: ['a'] },
      { kind: 'pattern', values: ['.*'] },
      { kind: 'math', values: ['x'] },
      { kind: 'test', values: ['t1'] },
    ];
    for (const check of checks) {
      const res = await runCheck(check, '   \n\t ', { tests: { t1: 'return true;' } });
      expect(res).toEqual({ status: 'fail', message: MESSAGES.EMPTY_ATTEMPT });
    }
  });

  it('bundles src/check/index.ts for the browser with zero Node built-ins or network calls', async () => {
    const out = await build({
      entryPoints: ['src/check/index.ts'],
      bundle: true,
      platform: 'browser',
      format: 'iife',
      write: false,
    });
    const code = out.outputFiles[0]?.text ?? '';
    expect(code.length).toBeGreaterThan(0);
    expect(code).not.toMatch(/\brequire\s*\(\s*['"]node:/);
    expect(code).not.toMatch(/\bfrom\s*['"]node:/);
    expect(code).not.toMatch(/\bfetch\s*\(/);
    expect(code).not.toMatch(/\bXMLHttpRequest\b/);
  });
});
