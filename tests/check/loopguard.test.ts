import { describe, expect, it } from 'vitest';
import { instrumentLoopGuard } from '../../src/check';

const guard = (code: string) => instrumentLoopGuard(code);

describe('instrumentLoopGuard', () => {
  it('guards while, do-while and classic for loops', () => {
    expect(guard('while (i < 3) { i++; }')).toContain('while (window.__ffTick() && (i < 3))');
    expect(guard('do { i++; } while (i < 5);')).toContain('while (window.__ffTick() && (i < 5))');
    expect(guard('for (let i = 0; i < 3; i++) {}')).toContain('for (let i = 0; window.__ffTick() && (i < 3); i++)');
    expect(guard('for (;;) { break; }')).toContain('for (; window.__ffTick(); )');
  });

  it('leaves for-of and for-in loops alone (they are finite)', () => {
    expect(guard('for (const x of xs) { f(x); }')).toBe('for (const x of xs) { f(x); }');
    expect(guard('for (const k in obj) {}')).toBe('for (const k in obj) {}');
  });

  it('does not touch loop keywords inside strings, templates, comments or regex', () => {
    const code = `const a = "while (x) {}"; const b = 'for (;;)'; // while (y)\n/* for (;;) */ const c = \`while (z) \${1}\`;`;
    expect(guard(code)).toBe(code);
  });

  it('is not thrown off by a regex literal containing a quote', () => {
    const out = guard(`const re = /'/g; while (i < 3) { i++; }`);
    expect(out).toContain('const re = /\'/g;');
    expect(out).toContain('while (window.__ffTick() && (i < 3))');
  });

  it('is not thrown off by braces and quotes inside template expressions', () => {
    const out = guard('const s = `a ${ "}" } b`; for (let i = 0; i < 3; i++) {}');
    expect(out).toContain('window.__ffTick() && (i < 3)');
    expect(out.startsWith('const s = `a ${ "}" } b`;')).toBe(true);
  });

  it('does not rewrite property names such as obj.while(...) or Symbol.for(...)', () => {
    const code = 'Symbol.for("x"); obj.while(3); a?.for(1);';
    expect(guard(code)).toBe(code);
  });

  it('treats division as division, not a regex', () => {
    const out = guard('const half = total / 2; while (n / 2 > 1) { n--; }');
    expect(out).toContain('const half = total / 2;');
    expect(out).toContain('while (window.__ffTick() && (n / 2 > 1))');
  });

  it('keeps semicolons inside nested brackets and strings in a for header together', () => {
    const out = guard(`for (let i = 0, s = "a;b"; i < f(1, 2); i += g(";")) {}`);
    expect(out).toContain(`for (let i = 0, s = "a;b"; window.__ffTick() && (i < f(1, 2)); i += g(";"))`);
  });

  it('does not misread numeric literals like 1e3', () => {
    const code = 'const n = 1e3; const m = 0.5e-2;';
    expect(guard(code)).toBe(code);
  });
});
