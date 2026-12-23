import { parse, type Statement, type Expression as JS } from 'acorn';
import { expression, type Expression } from './pdf-calc';

// Acorn only parses statement boundaries. Evaluate every operand with the closed
// XFA expression grammar, with no access to host objects or user-defined calls.
export function compile(source: string): Expression {
  const fail = (): never => {
    throw new Error('Unsupported XFA script or calculation limit reached.');
  };
  if (source.length > 2048) return fail();
  let tree;
  try {
    tree = parse(source, { ecmaVersion: 2022, allowReturnOutsideFunction: true });
  } catch {
    return fail();
  }
  type Scalar = ReturnType<Expression>;
  type State = {
    vars: Map<string, Scalar>;
    read: Parameters<Expression>[0];
    value?: Scalar;
    done: boolean;
    steps: number;
  };
  type Step = (state: State) => void;
  const names = new Set<string>(),
    fixed = new Set<string>();
  const operand = (n: JS) => {
    const read = expression(source.slice(n.start, n.end));
    return (s: State) => read((key) => (s.vars.has(key) ? [s.vars.get(key)!] : s.read(key)));
  };
  function action(n: JS): Step {
    if (n.type === 'AssignmentExpression' || n.type === 'UpdateExpression') {
      const left = n.type === 'AssignmentExpression' ? n.left : n.argument;
      const value = n.type === 'AssignmentExpression' ? operand(n.right) : () => 1;
      if (source.slice(left.start, left.end) === 'this.rawValue' && n.operator === '=')
        return (s) => {
          s.value = value(s);
        };
      if (
        left.type !== 'Identifier' ||
        !names.has(left.name) ||
        fixed.has(left.name) ||
        !['=', '+=', '-=', '*=', '/=', '++', '--'].includes(n.operator)
      )
        return fail();
      const name = left.name;
      return (s) => {
        if (!s.vars.has(name)) return fail();
        const right = value(s);
        if (n.operator === '=') {
          s.vars.set(name, right);
          return;
        }
        const a = Number(s.vars.get(name)),
          b = Number(right);
        const r = n.operator.startsWith('+')
          ? a + b
          : n.operator.startsWith('-')
            ? a - b
            : n.operator === '*='
              ? a * b
              : a / b;
        if (!Number.isFinite(r) || Math.abs(r) > 1e15) fail();
        s.vars.set(name, r);
      };
    }
    const get = operand(n);
    return (s) => {
      s.value = get(s);
    };
  }
  function program(body: Statement[], depth: number): Step {
    const steps = body.map((n) => statement(n, depth));
    return (s) => {
      for (const step of steps) {
        if (s.done) break;
        if (++s.steps > 512) fail();
        step(s);
      }
    };
  }
  function statement(n: Statement, depth: number): Step {
    if (depth > 10) return fail();
    switch (n.type) {
      case 'BlockStatement':
        return program(n.body, depth + 1);
      case 'EmptyStatement':
        return () => {};
      case 'ExpressionStatement':
        return action(n.expression);
      case 'ReturnStatement': {
        if (!n.argument) return fail();
        const get = operand(n.argument);
        return (s) => {
          s.value = get(s);
          s.done = true;
        };
      }
      case 'VariableDeclaration': {
        const init = n.declarations.map((d) => {
          if (
            !d.init ||
            d.id.type !== 'Identifier' ||
            names.size >= 32 ||
            names.has(d.id.name) ||
            !/^[a-zA-Z_]\w*$/.test(d.id.name) ||
            ['constructor', 'prototype', '__proto__'].includes(d.id.name)
          )
            return fail();
          names.add(d.id.name);
          if (n.kind === 'const') fixed.add(d.id.name);
          return { key: d.id.name, get: operand(d.init) };
        });
        return (s) => {
          for (const d of init) s.vars.set(d.key, d.get(s));
        };
      }
      case 'IfStatement': {
        const test = operand(n.test),
          yes = statement(n.consequent, depth + 1),
          no = n.alternate && statement(n.alternate, depth + 1);
        return (s) => {
          if (test(s)) yes(s);
          else no?.(s);
        };
      }
      case 'ForStatement':
      case 'WhileStatement': {
        if (!n.test) return fail();
        const start =
          n.type === 'ForStatement' && n.init
            ? n.init.type === 'VariableDeclaration'
              ? statement(n.init, depth + 1)
              : action(n.init)
            : undefined;
        const next = n.type === 'ForStatement' && n.update ? action(n.update) : undefined;
        const test = operand(n.test),
          body = statement(n.body, depth + 1);
        return (s) => {
          start?.(s);
          for (let i = 0; !s.done && test(s); i++) {
            if (i >= 128 || ++s.steps > 512) fail();
            body(s);
            if (!s.done) next?.(s);
          }
        };
      }
      default:
        return fail();
    }
  }
  const run = program(tree.body as Statement[], 0);
  return (read) => {
    const s: State = { vars: new Map(), read, done: false, steps: 0 };
    run(s);
    return s.value ?? fail();
  };
}
