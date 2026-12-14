import type { MathNode } from './parse';

export function collectVariables(node: MathNode, out = new Set<string>()): Set<string> {
  switch (node.kind) {
    case 'var':
      out.add(node.name);
      break;
    case 'unary':
      collectVariables(node.operand, out);
      break;
    case 'binary':
      collectVariables(node.left, out);
      collectVariables(node.right, out);
      break;
    case 'call':
      for (const arg of node.args) collectVariables(arg, out);
      break;
    case 'number':
    case 'const':
      break;
  }
  return out;
}

export function evaluateMath(node: MathNode, vars: Readonly<Record<string, number>>): number {
  switch (node.kind) {
    case 'number':
      return node.value;
    case 'const':
      return node.name === 'pi' ? Math.PI : Math.E;
    case 'var': {
      const value = vars[node.name];
      return value === undefined ? Number.NaN : value;
    }
    case 'unary': {
      const v = evaluateMath(node.operand, vars);
      return node.op === '-' ? -v : v;
    }
    case 'binary': {
      const left = evaluateMath(node.left, vars);
      const right = evaluateMath(node.right, vars);
      switch (node.op) {
        case '+':
          return left + right;
        case '-':
          return left - right;
        case '*':
          return left * right;
        case '/':
          return left / right;
        case '^':
          return Math.pow(left, right);
      }
    }
    case 'call': {
      const arg = evaluateMath(node.args[0] as MathNode, vars);
      switch (node.name) {
        case 'sqrt':
          return Math.sqrt(arg);
        case 'abs':
          return Math.abs(arg);
        case 'ln':
          return Math.log(arg);
        case 'log':
          return Math.log10(arg);
        case 'sin':
          return Math.sin(arg);
        case 'cos':
          return Math.cos(arg);
        case 'tan':
          return Math.tan(arg);
        case 'exp':
          return Math.exp(arg);
      }
    }
  }
}
