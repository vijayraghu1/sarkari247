export const jsonLimit = 500000;
export type JsonAction = 'validate' | 'format' | 'minify';
export type JsonResult = {
  output: string;
  duplicates: number;
  position?: number;
  message: string;
  ok: boolean;
};

class JsonIssue extends Error {}

// Write original tokens, never a reconstructed JS object. Only decode keys for equality.
export function processJson(
  source: string,
  action: JsonAction,
  indent: '2' | '4' | 'tab' = '2',
): JsonResult {
  const pretty = action === 'format';
  const unit = indent === 'tab' ? '\t' : indent === '4' ? '    ' : '  ';
  const literal = /(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/y;
  let at = 0,
    output = '',
    duplicates = 0,
    firstDuplicate: number | undefined;
  function fail(message: string): never {
    throw new JsonIssue(message);
  }
  function emit(token: string) {
    if (action === 'validate') return;
    if (output.length + token.length > 2000000)
      fail('Formatted output exceeds 2 million characters. Try Minify or Validate.');
    output += token;
  }
  function newline(depth: number) {
    if (pretty) emit('\n' + unit.repeat(depth));
  }
  function space() {
    while (at < source.length && /[ \t\r\n]/.test(source[at]!)) at++;
  }
  function quoted() {
    const start = at++;
    while (at < source.length) {
      const char = source[at]!;
      if (char === '"') {
        const token = source.slice(start, ++at);
        emit(token);
        return token;
      }
      if (char < ' ') fail('Escape control characters inside strings.');
      if (char === '\\') {
        at++;
        if (source[at] === 'u') {
          for (let i = 0; i < 4; i++) {
            at++;
            if (!/[0-9a-fA-F]/.test(source[at] ?? ''))
              fail('Expected four hexadecimal digits after \\u.');
          }
        } else if (at === source.length || !'"\\/bfnrt'.includes(source[at]!))
          fail('Invalid escape in string.');
      }
      at++;
    }
    return fail('Missing closing quote.');
  }
  function value(depth: number) {
    space();
    const char = source[at];
    if (char === '"') {
      quoted();
      return;
    }
    if (char !== '{' && char !== '[') {
      literal.lastIndex = at;
      const token = literal.exec(source);
      if (!token) fail('Expected a JSON value such as a string, number, object or array.');
      emit(token[0]);
      at = literal.lastIndex;
      return;
    }
    if (depth >= 100) fail('Nesting exceeds the limit of 100 levels.');
    const keys = char === '{' ? new Set<string>() : null;
    const close = keys ? '}' : ']';
    emit(char);
    at++;
    space();
    if (source[at] !== close) {
      while (true) {
        newline(depth + 1);
        if (keys) {
          if (source[at] !== '"') fail('Use double quotes around each object key.');
          const offset = at;
          const key = JSON.parse(quoted()) as string;
          if (keys.has(key)) {
            duplicates++;
            firstDuplicate ??= offset;
          }
          keys.add(key);
          space();
          if (source[at] !== ':') fail('Expected a colon after the key.');
          at++;
          emit(pretty ? ': ' : ':');
        }
        value(depth + 1);
        space();
        if (source[at] === close) break;
        if (source[at] !== ',') fail('Expected a comma or ' + close + '.');
        emit(',');
        const comma = at++;
        space();
        if (source[at] === close) {
          at = comma;
          fail('Remove the trailing comma.');
        }
      }
      newline(depth);
    }
    emit(close);
    at++;
  }
  function location(offset: number) {
    const lines = source.slice(0, offset).split(/\r\n?|\n/);
    return 'Line ' + lines.length + ', column ' + (Array.from(lines.at(-1)!).length + 1) + '. ';
  }
  if (source.length > jsonLimit || new TextEncoder().encode(source).length > jsonLimit)
    return { ok: false, message: 'Use JSON up to 500 KB.', duplicates: 0, output: '' };
  try {
    space();
    if (at === source.length) fail('Paste JSON or open a file first.');
    value(0);
    space();
    if (at !== source.length) fail('Unexpected text after the JSON value.');
    if (firstDuplicate !== undefined)
      return {
        ok: true,
        output,
        duplicates,
        position: firstDuplicate,
        message:
          location(firstDuplicate) +
          'Duplicate key detected. Repeated keys are preserved. Some apps keep only the last value.',
      };
    return { ok: true, output, duplicates, message: 'Valid JSON.' };
  } catch (error) {
    if (!(error instanceof JsonIssue)) throw error;
    return {
      ok: false,
      position: at,
      message: location(at) + error.message,
      output: '',
      duplicates: 0,
    };
  }
}
