import type { PlayerData } from './data';

const CODE_SUBJECT_RE = /\b(javascript|typescript|html|css|web|code|programming|sql|python|java|c\+\+|c#)\b/i;

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Heuristic from Section 3.6: render step work in `<pre><code>` if the lesson
 * subject indicates code or the work text contains `;`, `{`, `<`, `=>`, or
 * begins with indentation.
 */
export function looksLikeCode(work: string, subject?: string): boolean {
  if (subject && CODE_SUBJECT_RE.test(subject)) return true;
  if (/[;{<]|=>/.test(work)) return true;
  if (/^[ \t]+/.test(work)) return true;
  return false;
}

/**
 * Renders the fully worked example as plain semantic HTML for the no-JavaScript
 * fallback (and for Phase 4 static printable pages).
 */
export function renderStatic(data: PlayerData): string {
  const stepBlocks = data.steps
    .map((step, i) => {
      const workHtml = looksLikeCode(step.work, data.subject)
        ? `<pre class="fader-code"><code>${escapeHtml(step.work)}</code></pre>`
        : `<p class="fader-work-text">${escapeHtml(step.work)}</p>`;
      const whyHtml = step.why
        ? `<p class="fader-why"><strong>Why:</strong> ${escapeHtml(step.why)}</p>`
        : '';
      return `<section class="fader-static-step">
  <h2>Step ${i + 1}: ${escapeHtml(step.title)}</h2>
  ${workHtml}
  ${whyHtml}
</section>`;
    })
    .join('\n');

  const subjectHtml = data.subject
    ? `<p class="fader-subject">${escapeHtml(data.subject)}</p>`
    : '';

  return `<main class="fader-static">
  <header class="fader-header">
    <h1>${escapeHtml(data.title)}</h1>
    ${subjectHtml}
  </header>
  <section class="fader-problem" aria-label="Problem statement">
    <p>${escapeHtml(data.problem)}</p>
  </section>
  <div class="fader-static-steps">
${stepBlocks}
  </div>
</main>`;
}
