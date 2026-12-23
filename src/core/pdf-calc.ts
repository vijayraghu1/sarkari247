// A closed expression language for XFA. Identifiers resolve only to dataset
// values. No host objects, property access, code generation or network APIs.
type Value = number | string | boolean;
type Read = (name: string) => Value[];
type Expression = (read: Read) => Value;
const invalid = () => {
  throw new Error('Unsupported XFA expression. Use an XFA reader for this form.');
};
function number(value: Value) {
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Error('Enter a valid number in the calculation fields.');
  return n;
}
function checked(n: number) {
  if (!Number.isFinite(n) || Math.abs(n) > Number.MAX_SAFE_INTEGER)
    throw new Error('Check the calculation inputs and divisors.');
  return n;
}
function binary(op: string, a: Value, b: Value): Value {
  if (['==', '===', 'eq', 'ne', '!=', '!==', '<>'].includes(op)) {
    const same = typeof a === 'string' && typeof b === 'string' ? a === b : Number(a) === Number(b);
    return ['==', '===', 'eq'].includes(op) ? same : !same;
  }
  const x = number(a),
    y = number(b);
  switch (op) {
    case '+':
      return checked(x + y);
    case '-':
      return checked(x - y);
    case '*':
      return checked(x * y);
    case '/':
      return checked(x / y);
    case '%':
      return checked(x % y);
    case 'gt':
    case '>':
      return x > y;
    case 'ge':
    case '>=':
      return x >= y;
    case 'lt':
    case '<':
      return x < y;
    case 'le':
    case '<=':
      return x <= y;
    default:
      return invalid();
  }
}
function call(fn: string, args: Value[]): Value {
  if (fn === 'count') return args.filter((x) => x !== '').length;
  if (fn === 'concat') {
    const s = args.join('');
    if (s.length > 4000) return invalid();
    return s;
  }
  const nums = args.map(number),
    x = nums[0]!;
  switch (fn) {
    case 'sum':
      return checked(nums.reduce((a, b) => a + b, 0));
    case 'avg':
      return checked(nums.reduce((a, b) => a + b, 0) / nums.length);
    case 'min':
      return checked(Math.min(...nums));
    case 'max':
      return checked(Math.max(...nums));
    case 'abs':
      return Math.abs(x);
    case 'floor':
      return Math.floor(x);
    case 'ceil':
      return Math.ceil(x);
    case 'number':
      return x;
    case 'round': {
      const digits = nums[1] ?? 0;
      if (!Number.isInteger(digits) || digits < 0 || digits > 12) return invalid();
      const scale = 10 ** digits;
      return checked(Math.round((x + Number.EPSILON * x) * scale) / scale);
    }
    default:
      return invalid();
  }
}
const ops = [
  ['or', '||'],
  ['and', '&&'],
  ['==', '===', 'eq', 'ne', '!=', '!==', '<>', '<', '>', '<=', '>=', 'gt', 'ge', 'lt', 'le'],
  ['+', '-'],
  ['*', '/', '%'],
];
export function expression(raw: string): Expression {
  if (raw.length > 2048) return invalid();
  const tokens: string[] = [];
  // Only a single field assignment or a returned expression is accepted.
  const source = raw
    .trim()
    .replace(/^(?:(?:this\.rawValue|\$)\s*=(?!=)\s*|return\s+)/, '')
    .replace(/;$/, '')
    .trim();
  const token =
    /\s*(?:\d+(?:\.\d+)?|\.\d+|[\p{L}_$][\p{L}\d_$]*(?:\[\*\])?(?:\.[\p{L}_$][\p{L}\d_$]*(?:\[\*\])?)*|"[^"\\\n]*"|'[^'\\\n]*'|===|!==|==|!=|<>|<=|>=|&&|\|\||[()+*/%!?<>,:-])/uy;
  while (token.lastIndex < source.length) {
    const m = token.exec(source);
    if (!m || tokens.length >= 200) return invalid();
    tokens.push(m[0].trim());
  }
  let pos = 0;
  const peek = () => tokens[pos]?.toLowerCase() ?? '';
  function take(t: string) {
    if (peek() !== t) return false;
    pos++;
    return true;
  }
  function need(t: string) {
    if (!take(t)) invalid();
  }
  function atom(): Expression {
    if (take('(')) {
      const v = parse();
      need(')');
      return v;
    }
    if (['-', '+', '!', 'not'].includes(peek())) {
      const op = peek();
      pos++;
      const a = atom();
      return (read) =>
        op === '-' ? -number(a(read)) : op === '+' ? number(a(read)) : !number(a(read));
    }
    const t = tokens[pos++];
    if (!t) return invalid();
    if (/^[\d.]/.test(t)) {
      const v = checked(Number(t));
      return () => v;
    }
    if (/^["']/.test(t)) return () => t.slice(1, -1);
    if (!/^[\p{L}_$]/u.test(t)) return invalid();
    if (t === 'true' || t === 'false') return () => t === 'true';
    if (take('(')) {
      const fn = t.toLowerCase().replace(/^math\./, '');
      if (
        ![
          'abs',
          'avg',
          'sum',
          'number',
          'count',
          'min',
          'max',
          'round',
          'ceil',
          'floor',
          'if',
          'concat',
        ].includes(fn)
      )
        return invalid();
      const args: Expression[] = [];
      const lists = new Map<number, string>();
      do {
        const arg = tokens[pos];
        if (arg?.includes('[*]') && [',', ')'].includes(tokens[pos + 1] ?? '')) {
          lists.set(args.length, arg);
          pos++;
          args.push(() => 0);
        } else args.push(parse());
      } while (take(','));
      need(')');
      if (fn === 'if') {
        if (args.length === 3)
          return (read) => (number(args[0]!(read)) ? args[1]!(read) : args[2]!(read));
        if (args.length !== 1) return invalid();
        need('then');
        const yes = parse();
        need('else');
        const no = parse();
        need('endif');
        return (read) => (number(args[0]!(read)) ? yes(read) : no(read));
      }
      if (
        (['abs', 'number', 'ceil', 'floor'].includes(fn) && args.length !== 1) ||
        (fn === 'round' && args.length > 2)
      )
        invalid();
      return (read) =>
        call(
          fn,
          args.flatMap((v, i) => (lists.has(i) ? read(lists.get(i)!) : [v(read)])),
        );
    }
    if (t.includes('[*]')) return invalid();
    return (read) => read(t)[0]!;
  }
  function parse(level = 0): Expression {
    if (level === ops.length) return atom();
    let left = parse(level + 1);
    while (ops[level]!.includes(peek())) {
      const op = peek();
      pos++;
      const a = left,
        b = parse(level + 1);
      left = (read) =>
        level === 0
          ? !!number(a(read)) || !!number(b(read))
          : level === 1
            ? !!number(a(read)) && !!number(b(read))
            : binary(op, a(read), b(read));
    }
    if (level === 0 && take('?')) {
      const cond = left,
        yes = parse();
      need(':');
      const no = parse();
      return (read) => (number(cond(read)) ? yes(read) : no(read));
    }
    return left;
  }
  const result = parse();
  if (pos !== tokens.length) return invalid();
  return result;
}

export type Formula = {
  index: number;
  kind: 'calculate' | 'validate' | 'presence';
  source: string;
};
export function calculator(names: string[], rules: Formula[], groups: unknown[] = []) {
  if (rules.length > 250 || rules.reduce((s, r) => s + r.source.length, 0) > 32000) invalid();
  const steps = rules.map((r) => ({ ...r, run: expression(r.source) }));
  const calculated = new Map(steps.filter((s) => s.kind === 'calculate').map((s) => [s.index, s]));
  if (calculated.size !== steps.filter((s) => s.kind === 'calculate').length) invalid();
  const refs = new Map<string, number[]>();
  function resolve(name: string) {
    const known = refs.get(name);
    if (known) return known;
    const path = name
      .replace(/\.rawValue$/, '')
      .replace(/^\$record\./, '')
      .replaceAll('[*]', '');
    const ids = names.flatMap((s, i) => (s === path || s.endsWith('.' + path) ? [i] : []));
    if (!ids.length) throw new Error('Unknown or ambiguous XFA calculation field.');
    refs.set(name, ids);
    return ids;
  }
  return {
    calculated,
    run(values: string[]) {
      const result = values.slice(),
        hidden = new Map<number, boolean>();
      const done = new Set<number>(),
        pending = new Set<number>();
      let budget = 20000;
      function reader(owner: number): Read {
        return (name) => {
          if (name === 'this.rawValue' || name === '$') return [result[owner]!];
          let ids = resolve(name);
          if (!name.includes('[*]') && ids.length !== 1) {
            ids = ids.filter((i) => groups[owner] != null && groups[i] === groups[owner]);
            if (ids.length !== 1) throw new Error('Ambiguous XFA row reference.');
          }
          if ((budget -= ids.length) < 0) return invalid();
          return ids.map((i) => {
            visit(i);
            return result[i]!;
          });
        };
      }
      function visit(i: number) {
        const step = calculated.get(i);
        if (!step || done.has(i)) return;
        if (pending.has(i)) throw new Error('The XFA calculations contain a circular reference.');
        pending.add(i);
        const v = step.run(reader(i));
        result[i] = typeof v === 'number' ? String(Number(checked(v).toPrecision(15))) : String(v);
        if (result[i]!.length > 4000) invalid();
        pending.delete(i);
        done.add(i);
      }
      for (const i of calculated.keys()) visit(i);
      for (const s of steps)
        if (s.kind === 'presence') {
          const v = s.run(reader(s.index));
          if (!['visible', 'hidden', 'invisible'].includes(String(v))) invalid();
          hidden.set(s.index, v !== 'visible');
        }
      const failed = steps
        .filter(
          (s) => s.kind === 'validate' && !hidden.get(s.index) && !number(s.run(reader(s.index))),
        )
        .map((s) => s.index);
      return { result, hidden, failed };
    },
  };
}
