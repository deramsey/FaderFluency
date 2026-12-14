import { MathSyntaxError, tokenizeMath } from './tokenize';
import type { MathConstantName, MathFunctionName, MathToken } from './tokenize';

export type MathNode =
  | { kind: 'number'; value: number }
  | { kind: 'var'; name: string }
  | { kind: 'const'; name: MathConstantName }
  | { kind: 'unary'; op: '+' | '-'; operand: MathNode }
  | { kind: 'binary'; op: '+' | '-' | '*' | '/' | '^'; left: MathNode; right: MathNode }
  | { kind: 'call'; name: MathFunctionName; args: MathNode[] };

export type ParsedMath =
  | { kind: 'expr'; ast: MathNode }
  | { kind: 'equation'; lhs: MathNode; rhs: MathNode };

function canStartPrimary(tok: MathToken): boolean {
  return (
    tok.type === 'number' ||
    tok.type === 'var' ||
    tok.type === 'const' ||
    tok.type === 'func' ||
    tok.type === 'lparen'
  );
}

class Parser {
  private pos = 0;

  constructor(private readonly tokens: MathToken[]) {}

  private peek(): MathToken {
    return this.tokens[this.pos] ?? { type: 'eof' };
  }

  private consume(): MathToken {
    const tok = this.peek();
    if (this.pos < this.tokens.length) this.pos++;
    return tok;
  }

  parseInput(): ParsedMath {
    const first = this.parseExpr();
    const next = this.peek();

    if (next.type === 'eof') {
      return { kind: 'expr', ast: first };
    }

    if (next.type === 'eq') {
      this.consume();
      const rhs = this.parseExpr();
      if (this.peek().type !== 'eof') {
        throw new MathSyntaxError('Unexpected tokens after equation.');
      }
      return { kind: 'equation', lhs: first, rhs };
    }

    throw new MathSyntaxError(`Unexpected token "${next.type}".`);
  }

  private parseExpr(): MathNode {
    let node = this.parseTerm();
    while (true) {
      const tok = this.peek();
      if (tok.type === 'op' && (tok.op === '+' || tok.op === '-')) {
        this.consume();
        const right = this.parseTerm();
        node = { kind: 'binary', op: tok.op, left: node, right };
      } else {
        break;
      }
    }
    return node;
  }

  private parseTerm(): MathNode {
    let node = this.parseUnary();
    while (true) {
      const tok = this.peek();
      if (tok.type === 'op' && (tok.op === '*' || tok.op === '/')) {
        this.consume();
        const right = this.parseUnary();
        node = { kind: 'binary', op: tok.op, left: node, right };
      } else if (canStartPrimary(tok)) {
        const right = this.parseUnary();
        node = { kind: 'binary', op: '*', left: node, right };
      } else {
        break;
      }
    }
    return node;
  }

  private parseUnary(): MathNode {
    const tok = this.peek();
    if (tok.type === 'op' && (tok.op === '+' || tok.op === '-')) {
      this.consume();
      const operand = this.parseUnary();
      return { kind: 'unary', op: tok.op, operand };
    }
    return this.parsePower();
  }

  private parsePower(): MathNode {
    const base = this.parsePrimary();
    const tok = this.peek();
    if (tok.type === 'op' && tok.op === '^') {
      this.consume();
      const exp = this.parseUnary();
      return { kind: 'binary', op: '^', left: base, right: exp };
    }
    return base;
  }

  private parsePrimary(): MathNode {
    const tok = this.peek();

    if (tok.type === 'number') {
      this.consume();
      return { kind: 'number', value: tok.value };
    }

    if (tok.type === 'var') {
      this.consume();
      return { kind: 'var', name: tok.name };
    }

    if (tok.type === 'const') {
      this.consume();
      return { kind: 'const', name: tok.name };
    }

    if (tok.type === 'func') {
      this.consume();
      const open = this.consume();
      if (open.type !== 'lparen') {
        throw new MathSyntaxError(`Expected "(" after "${tok.name}".`);
      }
      if (this.peek().type === 'rparen') {
        throw new MathSyntaxError(`Function "${tok.name}" requires an argument.`);
      }
      const args: MathNode[] = [this.parseExpr()];
      while (this.peek().type === 'comma') {
        this.consume();
        args.push(this.parseExpr());
      }
      if (this.consume().type !== 'rparen') {
        throw new MathSyntaxError(`Unclosed "(" in call to "${tok.name}".`);
      }
      if (args.length !== 1) {
        throw new MathSyntaxError(`Function "${tok.name}" expects 1 argument.`);
      }
      return { kind: 'call', name: tok.name, args };
    }

    if (tok.type === 'lparen') {
      this.consume();
      const inner = this.parseExpr();
      if (this.consume().type !== 'rparen') {
        throw new MathSyntaxError('Unclosed "(".');
      }
      return inner;
    }

    throw new MathSyntaxError(`Expected expression, found "${tok.type}".`);
  }
}

export function parseMath(input: string): ParsedMath {
  const tokens = tokenizeMath(input);
  return new Parser(tokens).parseInput();
}

export function parseMathExpression(input: string): MathNode {
  const parsed = parseMath(input);
  if (parsed.kind !== 'expr') {
    throw new MathSyntaxError('Expected an expression, not an equation.');
  }
  return parsed.ast;
}
