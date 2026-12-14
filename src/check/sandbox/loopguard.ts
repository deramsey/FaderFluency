/**
 * Cooperative loop guard for student JavaScript.
 *
 * Rewrites `while (cond)` to `while (window.__ffTick() && (cond))` and the
 * condition of classic `for (init; cond; step)` loops the same way, so an
 * infinite loop throws instead of freezing the page in browsers where a
 * sandboxed `srcdoc` frame shares the main thread.
 *
 * This is a small lexer, not a parser. It knows about strings, template
 * literals (including nested `${}`), comments and regex literals so it never
 * rewrites text that is not code, and it skips property names such as
 * `obj.while(...)` and `Symbol.for(...)`.
 */

const WORD_BEFORE_REGEX = new Set([
  'return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await',
]);

const isIdentStart = (c: string) => /[A-Za-z_$]/.test(c);
const isIdentPart = (c: string) => /[A-Za-z0-9_$]/.test(c);

function skipString(code: string, i: number): number {
  const quote = code[i];
  let j = i + 1;
  while (j < code.length) {
    const c = code[j] as string;
    if (c === '\\') { j += 2; continue; }
    if (c === quote) return j + 1;
    if (c === '\n') return j; // unterminated: stop at the line end
    j++;
  }
  return code.length;
}

function skipBraces(code: string, i: number): number {
  // code[i] === '{'
  let depth = 0;
  let j = i;
  while (j < code.length) {
    const end = skipLiteral(code, j);
    if (end > j) { j = end; continue; }
    const c = code[j] as string;
    if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) return j + 1;
    }
    j++;
  }
  return code.length;
}

function skipTemplate(code: string, i: number): number {
  let j = i + 1;
  while (j < code.length) {
    const c = code[j] as string;
    if (c === '\\') { j += 2; continue; }
    if (c === '`') return j + 1;
    if (c === '$' && code[j + 1] === '{') { j = skipBraces(code, j + 1); continue; }
    j++;
  }
  return code.length;
}

/** Decides whether a `/` at index i starts a regex literal (as opposed to division). */
function regexAllowed(code: string, i: number): boolean {
  let j = i - 1;
  while (j >= 0 && /\s/.test(code[j] as string)) j--;
  if (j < 0) return true;
  const p = code[j] as string;
  if ('(,=:[!&|?{};+-*%<>~^'.includes(p)) return true;
  if (isIdentPart(p)) {
    let k = j;
    while (k >= 0 && isIdentPart(code[k] as string)) k--;
    return WORD_BEFORE_REGEX.has(code.slice(k + 1, j + 1));
  }
  return false;
}

function skipRegex(code: string, i: number): number {
  let j = i + 1;
  let inClass = false;
  while (j < code.length) {
    const c = code[j] as string;
    if (c === '\\') { j += 2; continue; }
    if (c === '\n') return j;
    if (c === '[') inClass = true;
    else if (c === ']') inClass = false;
    else if (c === '/' && !inClass) {
      j++;
      while (j < code.length && isIdentPart(code[j] as string)) j++; // flags
      return j;
    }
    j++;
  }
  return code.length;
}

/** If a string, template, comment or regex literal starts at i, returns its end index; otherwise i. */
function skipLiteral(code: string, i: number): number {
  const c = code[i] as string;
  if (c === '"' || c === "'") return skipString(code, i);
  if (c === '`') return skipTemplate(code, i);
  if (c === '/') {
    const n = code[i + 1];
    if (n === '/') {
      const nl = code.indexOf('\n', i);
      return nl === -1 ? code.length : nl;
    }
    if (n === '*') {
      const end = code.indexOf('*/', i + 2);
      return end === -1 ? code.length : end + 2;
    }
    if (regexAllowed(code, i)) return skipRegex(code, i);
  }
  return i;
}

function readParens(code: string, from: number): { inner: string; end: number } | null {
  let j = from;
  while (j < code.length && /\s/.test(code[j] as string)) j++;
  if (code[j] !== '(') return null;
  const start = j;
  let depth = 0;
  while (j < code.length) {
    const end = skipLiteral(code, j);
    if (end > j) { j = end; continue; }
    const c = code[j] as string;
    if (c === '(') depth++;
    else if (c === ')') {
      depth--;
      if (depth === 0) return { inner: code.slice(start + 1, j), end: j + 1 };
    }
    j++;
  }
  return null;
}

/** Splits a `for (...)` header at top-level semicolons. */
function splitHeader(header: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = '';
  let j = 0;
  while (j < header.length) {
    const end = skipLiteral(header, j);
    if (end > j) { cur += header.slice(j, end); j = end; continue; }
    const c = header[j] as string;
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') depth--;
    if (c === ';' && depth === 0) {
      parts.push(cur);
      cur = '';
    } else {
      cur += c;
    }
    j++;
  }
  parts.push(cur);
  return parts;
}

export function instrumentLoopGuard(code: string): string {
  let out = '';
  let i = 0;

  while (i < code.length) {
    const ch = code[i] as string;

    const litEnd = skipLiteral(code, i);
    if (litEnd > i) {
      out += code.slice(i, litEnd);
      i = litEnd;
      continue;
    }

    if (/[0-9]/.test(ch)) {
      // Consume a whole numeric literal so `1e3` is not read as an identifier.
      const start = i;
      while (i < code.length && /[0-9A-Za-z_.]/.test(code[i] as string)) i++;
      out += code.slice(start, i);
      continue;
    }

    if (isIdentStart(ch)) {
      const start = i;
      while (i < code.length && isIdentPart(code[i] as string)) i++;
      const word = code.slice(start, i);

      // Property access (`obj.while(...)`, `a?.for(...)`) is not a loop.
      let p = start - 1;
      while (p >= 0 && /\s/.test(code[p] as string)) p--;
      const isProperty = p >= 0 && code[p] === '.';

      if (!isProperty && (word === 'while' || word === 'for')) {
        const parens = readParens(code, i);
        if (parens) {
          if (word === 'while') {
            out += `while (window.__ffTick() && (${parens.inner}))`;
            i = parens.end;
            continue;
          }
          const parts = splitHeader(parens.inner);
          if (parts.length === 3) {
            const cond = (parts[1] as string).trim();
            const guarded = cond ? `window.__ffTick() && (${cond})` : 'window.__ffTick()';
            out += `for (${(parts[0] as string).trim()}; ${guarded}; ${(parts[2] as string).trim()})`;
          } else {
            out += `for (${parens.inner})`;
          }
          i = parens.end;
          continue;
        }
      }

      out += word;
      continue;
    }

    out += ch;
    i++;
  }

  return out;
}
