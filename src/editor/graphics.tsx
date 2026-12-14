import React from 'react';
import spriteSvg from '../../graphics/icons/sprite.svg?raw';
import lockupMonoSvg from '../../graphics/brand/lockup-monochrome.svg?raw';
import fadingLadderSvg from '../../graphics/illustrations/fading-ladder.svg?raw';
import newLessonSvg from '../../graphics/illustrations/new-lesson.svg?raw';
import compareOutputSvg from '../../graphics/illustrations/compare-output.svg?raw';
import lessonCompleteSvg from '../../graphics/illustrations/lesson-complete.svg?raw';

/**
 * Rewrites internal SVG `id` and `aria-labelledby`/`url(#...)` references with a
 * unique prefix so multiple inlined SVGs never collide on `id="title"` or `id="dot-grid"`.
 */
function scopeSvgIds(raw: string, prefix: string): string {
  const ids = new Set<string>();
  raw.replace(/\bid="([^"]+)"/g, (_, id: string) => {
    ids.add(id);
    return _;
  });
  let out = raw;
  for (const id of ids) {
    const next = `${prefix}-${id}`;
    out = out
      .replace(new RegExp(`\\bid="${id}"`, 'g'), `id="${next}"`)
      .replace(new RegExp(`url\\(#${id}\\)`, 'g'), `url(#${next})`)
      .replace(new RegExp(`aria-labelledby="([^"]*)"`, 'g'), (_m, list: string) => {
        const updated = list
          .split(/\s+/)
          .map((tok) => (tok === id ? next : tok))
          .join(' ');
        return `aria-labelledby="${updated}"`;
      });
  }
  return out;
}

const SCOPED_LOCKUP = scopeSvgIds(lockupMonoSvg, 'ff-brand-lockup');
const ILLUSTRATIONS = {
  'fading-ladder': scopeSvgIds(fadingLadderSvg, 'ff-ill-ladder'),
  'new-lesson': scopeSvgIds(newLessonSvg, 'ff-ill-new'),
  'compare-output': scopeSvgIds(compareOutputSvg, 'ff-ill-compare'),
  'lesson-complete': scopeSvgIds(lessonCompleteSvg, 'ff-ill-complete'),
} as const;

export type IllustrationName = keyof typeof ILLUSTRATIONS;

/** Mounts the inlined icon sprite once at the root of the editor app. */
export function SpriteHost() {
  return (
    <div
      className="ff-sprite-host"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: spriteSvg }}
    />
  );
}

/** Renders a decorative icon from `graphics/icons/sprite.svg` inheriting `currentColor`. */
export function Icon({
  name,
  size = 18,
  className,
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      className={className ? `ff-icon ${className}` : 'ff-icon'}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <use href={`#${name}`} />
    </svg>
  );
}

/** Renders the outlined monochrome Fader Fluency lockup (no font download required). */
export function BrandLockup() {
  return (
    <span
      className="brand-lockup"
      dangerouslySetInnerHTML={{ __html: SCOPED_LOCKUP }}
    />
  );
}

/** Renders one of the four bespoke SVG illustrations from `graphics/illustrations/`. */
export function Illustration({
  name,
  className,
}: {
  name: IllustrationName;
  className?: string;
}) {
  return (
    <figure
      className={className ? `ff-illustration ${className}` : 'ff-illustration'}
      dangerouslySetInnerHTML={{ __html: ILLUSTRATIONS[name] }}
    />
  );
}
