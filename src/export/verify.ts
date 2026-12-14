/** Budget for the player itself: its script, styles and page shell, without any lesson content. */
export const MAX_PLAYER_BYTES = 150 * 1024;
/** Ceiling for a finished export including the lesson. Only catches absurd lessons. */
export const MAX_EXPORT_BYTES = 2 * 1024 * 1024;

const ALLOWED_URLS = new Set(['http://www.w3.org/2000/svg', 'http://www.w3.org/1999/xhtml']);

/**
 * Fails when markup the player ships loads something from the network. Run it on the
 * page WITHOUT the lesson in it: an instructor's own text may mention URLs (a link to
 * MDN, a `fetch('https://…')` example). Those are just text, and are never loaded.
 */
export function verifyNoExternalReferences(html: string): void {
  for (const match of html.match(/https?:\/\/[^\s"'<>`\\)]+/gi) ?? []) {
    if (!ALLOWED_URLS.has(match)) throw new Error(`The export contains an external URL: ${match}`);
  }
  if (/\b(?:src|href)\s*=\s*["']\s*(?:https?:)?\/\//i.test(html)) {
    throw new Error('The export contains a remote src= or href= reference.');
  }
}

/** Checks the player shell (no lesson content): size budget and no external references. */
export function verifyPlayerShell(shellHtml: string, options: { maxBytes?: number } = {}): void {
  const max = options.maxBytes ?? MAX_PLAYER_BYTES;
  const bytes = new TextEncoder().encode(shellHtml).byteLength;
  if (bytes >= max) throw new Error(`The player is too large (${bytes} bytes). The limit is ${max} bytes.`);
  verifyNoExternalReferences(shellHtml);
}

/** Checks a finished export, lesson included, against the overall ceiling. */
export function verifyExportSize(html: string, options: { maxBytes?: number } = {}): void {
  const max = options.maxBytes ?? MAX_EXPORT_BYTES;
  const bytes = new TextEncoder().encode(html).byteLength;
  if (bytes >= max) {
    throw new Error(`This lesson is too large to export (${bytes} bytes; the limit is ${max}). Split it into shorter lessons.`);
  }
}

/** Whole-page check kept for callers that verify a page that has no lesson content in it. */
export function verifyExportHtml(html: string, options: { maxBytes?: number } = {}): void {
  verifyPlayerShell(html, options);
}
