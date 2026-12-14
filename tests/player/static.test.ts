import { describe, expect, it } from 'vitest';
import { buildPlayerData } from '../../src/player/data';
import { looksLikeCode, renderStatic } from '../../src/player/static';

describe('renderStatic', () => {
  it('escapes HTML in titles, problem, work, and why', () => {
    const data = buildPlayerData(`@title <script>alert(1)</script>
@problem
Use <b>tags</b> safely.

@step Step <1> & "quote"
@why Keep <img src=x onerror=alert(1)> escaped.
@work
<div class="box">Hello</div>
`);
    const html = renderStatic(data);
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img ');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&lt;div class=&quot;box&quot;&gt;Hello&lt;/div&gt;');
    expect(html).toContain('<pre class="fader-code"><code>');
  });

  it('uses <p> for prose and <pre><code> for code', () => {
    expect(looksLikeCode('Compute the mean of the numbers.', 'Statistics')).toBe(false);
    expect(looksLikeCode('const x = 1;', 'Algebra')).toBe(true);
    expect(looksLikeCode('  indented line', 'Prose')).toBe(true);
    expect(looksLikeCode('hello world', 'JavaScript')).toBe(true);

    const prose = buildPlayerData('@title Stats\n@subject Statistics\n@problem\nFind mean.\n@step Sum\n@work\nAdd all values together.');
    const html = renderStatic(prose);
    expect(html).toContain('<p class="fader-work-text">Add all values together.</p>');
    expect(html).not.toContain('<pre');
  });
});
