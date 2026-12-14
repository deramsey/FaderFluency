import { describe, expect, it } from 'vitest';
import { buildPlayerData, escapeJsonForHtml } from '../../src/player/data';

const textLesson = `@title Solve an equation
@subject Algebra
@problem
Solve 2x + 2 = 8.

@step Subtract 2
@check math 2x = 6
@work
2x = 6

@step Divide by 2
@check math x = 3
@work
x = 3
`;

const webLesson = `@title Add a heading
@subject Web design
@problem
Create an h1 element.

@step Write heading
@check test hasH1
@work
<h1>Hello</h1>

@test hasH1
return t.$('h1') !== null;
`;

describe('buildPlayerData', () => {
  it('builds PlayerData with precomputed rungs and defaults', () => {
    const data = buildPlayerData(textLesson);
    expect(data.version).toBe(1);
    expect(data.kind).toBe('text');
    expect(data.lang).toBe('en');
    expect(data.steps).toHaveLength(2);
    expect(data.rungs).toHaveLength(3);
    expect(data.settings).toEqual({
      startRung: 0,
      hintsEnabled: true,
      adaptiveEnabled: true,
      revealMode: 'immediate',
    });
  });

  it('sets kind to "web" when any step has a test check', () => {
    expect(buildPlayerData(webLesson).kind).toBe('web');
  });

  it('throws a readable error when the lesson has parse or validation errors', () => {
    expect(() => buildPlayerData('@title Only title')).toThrow(/Could not build player data/);
  });

  it('changes id when the lesson or settings change, and is stable otherwise', () => {
    const a = buildPlayerData(textLesson);
    const b = buildPlayerData(textLesson);
    const diffLesson = buildPlayerData(textLesson.replace('Solve 2x + 2 = 8.', 'Solve 2x + 2 = 10.'));
    const diffSettings = buildPlayerData(textLesson, { revealMode: 'after-attempt' });

    expect(a.id).toBe(b.id);
    expect(a.id).not.toBe(diffLesson.id);
    expect(a.id).not.toBe(diffSettings.id);
  });

  it('escapes </script> and <!-- in embedded JSON', () => {
    const escaped = escapeJsonForHtml({ html: '</script><!-- hi -->' });
    expect(escaped).not.toContain('</script>');
    expect(escaped).not.toContain('<!--');
    expect(JSON.parse(escaped)).toEqual({ html: '</script><!-- hi -->' });
  });
});
