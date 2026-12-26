import { it, expect } from 'vitest';
import { processJson } from '../src/core/json';
it('preserves tokens, key order and escape spelling', () => {
  const text = '{"2":-0,"1":9007199254740993,"a":[1.20e+999,"\\u0041 \\/ \\" \\\\","{  }"]}';
  const formatted = processJson(text, 'format', 'tab');
  expect(formatted.ok).toBe(true);
  expect(formatted.output).toContain('\n\t"2": -0,');
  expect(processJson(formatted.output, 'minify').output).toBe(text);
});
it('compares decoded keys in each object without discarding values', () => {
  const text = '{"a":1,"nested":{"a":2},"\\u0061":3,"__proto__":null}';
  expect(processJson(text, 'minify')).toMatchObject({
    ok: true,
    duplicates: 1,
    output: text,
    position: text.indexOf('"\\u'),
  });
});
it.each(['{}', '[]', 'false', 'null', '-12.30E-04', '"🙂"', '[true, {"x": [null]}]'])(
  'accepts %s',
  (text) => {
    const result = processJson(text, 'format', '4');
    expect(result.output).toBe(
      JSON.stringify(JSON.parse(text), null, 4).replace('-0.00123', '-12.30E-04'),
    );
  },
);
it.each([
  '',
  '01',
  '+1',
  '-',
  '1.',
  '1e+',
  '1 2',
  '/*hello*/[]',
  '[1,]',
  '{"x":}',
  '{x:1}',
  '{"x" 2}',
  '"\\x01"',
  '"\\u000Z"',
  '"\\',
  '"a\nb"',
  'NaN',
  'undefined',
  '(alert(1))',
  '[1\u00a0]',
])('rejects %s', (text) => {
  expect(processJson(text, 'format')).toMatchObject({ ok: false, output: '' });
});
it('targets a dangling comma before whitespace', () => {
  expect(processJson('{"a":1,  }', 'validate').position).toBe(6);
});
it('locates errors across CRLF and unicode', () => {
  expect(processJson('[\r\n"🙂",]', 'validate').message).toContain('Line 2, column 4.');
});
it('bounds depth, byte count and indentation expansion', () => {
  const nest = (n: number, body: string) => '['.repeat(n) + body + ']'.repeat(n);
  expect(processJson(nest(100, '0'), 'validate').ok).toBe(true);
  expect(processJson(nest(101, '0'), 'validate').ok).toBe(false);
  expect(processJson('"' + '🙂'.repeat(130000) + '"', 'validate').ok).toBe(false);
  expect(processJson(nest(100, '1,'.repeat(6000) + '2'), 'format', '4').ok).toBe(false);
});
