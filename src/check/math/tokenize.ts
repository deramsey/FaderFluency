export const MATH_FUNCTIONS = ['sqrt', 'abs', 'ln', 'log', 'sin', 'cos', 'tan', 'exp'] as const;
export type MathFunctionName = (typeof MATH_FUNCTIONS)[number];
const FUNCTION_SET = new Set<string>(MATH_FUNCTIONS);

export type MathConstantName = 'pi' | 'e';

export type MathToken =
  | { type: 'number'; value: number }
  | { type: 'var'; name: string }
  | { type: 'const'; name: MathConstantName }
  | { type: 'func'; name: MathFunctionName }
  | { type: 'op'; op: '+' | '-' | '*' | '/' | '^' }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comma' }
  | { type: 'eq' }
  | { type: 'eof' };

export class MathSyntaxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MathSyntaxError';
  }
}

const isDigit = (c: string) => c >= '0' && c <= '9';
const isLetter = (c: string) => (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z');

export function tokenizeMath(input: string): MathToken[] {
  const tokens: MathToken[] = [];
  let i = 0;
  const len = input.length;

  while (i < len) {
    const ch = input[i] as string;

    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      i++;
      continue;
    }

    if (isDigit(ch) || ch === '.') {
      const start = i;
      let hasDot = false;
      let hasDigits = false;
      while (i < len) {
        const c = input[i] as string;
        if (isDigit(c)) {
          hasDigits = true;
          i++;
        } else if (c === '.' && !hasDot) {
          hasDot = true;
          i++;
        } else {
          break;
        }
      }
      if (!hasDigits) {
        throw new MathSyntaxError(`Unexpected "." at position ${start}.`);
      }
      if (i < len && input[i] === '.') {
        throw new MathSyntaxError(`Malformed number at position ${start}.`);
      }
      const value = Number(input.slice(start, i));
      if (!Number.isFinite(value)) {
        throw new MathSyntaxError(`Invalid number at position ${start}.`);
      }
      tokens.push({ type: 'number', value });
      continue;
    }

    if (isLetter(ch)) {
      const start = i;
      while (i < len && isLetter(input[i] as string)) {
        i++;
      }
      const word = input.slice(start, i);

      // Peek past whitespace to see if an opening paren follows.
      let look = i;
      while (look < len && (input[look] === ' ' || input[look] === '\t')) look++;
      const followedByParen = look < len && input[look] === '(';

      if (FUNCTION_SET.has(word)) {
        if (!followedByParen) {
          throw new MathSyntaxError(`Expected "(" after function "${word}".`);
        }
        tokens.push({ type: 'func', name: word as MathFunctionName });
        continue;
      }

      if (word === 'pi') {
        tokens.push({ type: 'const', name: 'pi' });
        continue;
      }

      if (word === 'e') {
        tokens.push({ type: 'const', name: 'e' });
        continue;
      }

      if (word.length === 1) {
        tokens.push({ type: 'var', name: word });
        continue;
      }

      // Multi-letter identifier followed by '(' is an unknown function (e.g. foo(x)).
      if (followedByParen) {
        throw new MathSyntaxError(`Unknown function "${word}".`);
      }

      // "sinx" or "sqrtx" would otherwise silently become s*i*n*x. Ask for brackets instead.
      const fn = MATH_FUNCTIONS.find((name) => word.startsWith(name) && word.length > name.length);
      if (fn) {
        throw new MathSyntaxError(`Write ${fn}(...) with brackets, for example ${fn}(x).`);
      }

      // Otherwise treat adjacent letters as single-letter implicit multiplication (e.g. xy -> x * y).
      for (const letter of word) {
        if (letter === 'e') {
          tokens.push({ type: 'const', name: 'e' });
        } else {
          tokens.push({ type: 'var', name: letter });
        }
      }
      continue;
    }

    if (ch === '*') {
      if (input[i + 1] === '*') {
        tokens.push({ type: 'op', op: '^' });
        i += 2;
      } else {
        tokens.push({ type: 'op', op: '*' });
        i++;
      }
      continue;
    }

    if (ch === '\u00d7' || ch === '\u00b7') {
      tokens.push({ type: 'op', op: '*' });
      i++;
      continue;
    }

    if (ch === '/' || ch === '\u00f7') {
      tokens.push({ type: 'op', op: '/' });
      i++;
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '^') {
      tokens.push({ type: 'op', op: ch });
      i++;
      continue;
    }

    if (ch === '\u2212') {
      tokens.push({ type: 'op', op: '-' });
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i++;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i++;
      continue;
    }

    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i++;
      continue;
    }

    if (ch === '=') {
      tokens.push({ type: 'eq' });
      i++;
      continue;
    }

    throw new MathSyntaxError(`Unexpected character "${ch}".`);
  }

  tokens.push({ type: 'eof' });
  return tokens;
}
