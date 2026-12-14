import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildDevPage, MAX_PLAYER_BYTES, verifyNoExternalReferences } from '../../src/build/dev-page.mjs';
import { buildPlayerBundle } from '../../src/build/player.mjs';

describe('player build, size budget, and offline checks', () => {
  it('bundles src/player/main.ts cleanly with no Node imports or network calls', async () => {
    const bundle = await buildPlayerBundle();
    expect(bundle.length).toBeGreaterThan(1000);
    expect(bundle).not.toMatch(/\brequire\s*\(\s*['"]node:/);
    expect(bundle).not.toMatch(/\bfetch\s*\(/);
    expect(bundle).not.toMatch(/\bXMLHttpRequest\b/);
  });

  it('builds every sample lesson in examples/*.fader under the 150 KB budget with no external references', async () => {
    const dir = resolve('examples');
    const files = readdirSync(dir).filter((f) => f.endsWith('.fader'));
    expect(files.length).toBeGreaterThanOrEqual(3);

    for (const file of files) {
      const { html, bytes, data } = await buildDevPage(resolve(dir, file));
      expect(bytes).toBeLessThan(MAX_PLAYER_BYTES);
      expect(html).toContain('<div id="fader-static">');
      expect(html).toContain('<script type="application/json" id="fader-data">');
      expect(html).toContain(`<html lang="${data.lang}">`);
      expect(html).not.toContain('__FADER_SCRIPT__');
      expect(() => verifyNoExternalReferences(html)).not.toThrow();
    }
  });

  it('rejects disallowed external URLs and remote src/href attributes', () => {
    expect(() => verifyNoExternalReferences('<script src="https://cdn.example.com/a.js"></script>')).toThrow();
    expect(() => verifyNoExternalReferences('<link href="http://fonts.example.com/a.css">')).toThrow();
    expect(() => verifyNoExternalReferences('<img src="//cdn.example.com/x.png">')).toThrow();
    expect(() => verifyNoExternalReferences('<svg xmlns="http://www.w3.org/2000/svg"></svg>')).not.toThrow();
  });
});
