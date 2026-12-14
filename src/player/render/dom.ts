import { looksLikeCode } from '../static';

const SVG_NS = 'http://www.w3.org/2000/svg';

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Record<string, string | boolean | number | undefined>,
  ...children: (Node | string | null | undefined)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === false) continue;
      if (v === true) node.setAttribute(k, '');
      else if (k === 'className') node.className = String(v);
      else node.setAttribute(k, String(v));
    }
  }
  for (const child of children) {
    if (child === null || child === undefined) continue;
    node.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

/**
 * Renders a decorative icon from the inlined SVG symbol sprite.
 * Always marked `aria-hidden="true"` so adjacent visible labels stay clean.
 */
export function icon(symbolId: string, size = 18, extraClass?: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', extraClass ? `ff-icon ${extraClass}` : 'ff-icon');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', symbolId === 'ff-brand-mark' ? '0 0 85 85' : '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const use = document.createElementNS(SVG_NS, 'use');
  use.setAttribute('href', `#${symbolId}`);
  svg.appendChild(use);
  return svg;
}

export function renderWorkBlock(work: string, subject?: string, extraClass?: string): HTMLElement {
  if (looksLikeCode(work, subject)) {
    const pre = el('pre', {
      className: extraClass ? `fader-code ${extraClass}` : 'fader-code',
      tabindex: '0',
    });
    const code = el('code', undefined, work);
    pre.append(code);
    return pre;
  }
  return el('p', { className: extraClass ? `fader-work-text ${extraClass}` : 'fader-work-text' }, work);
}
