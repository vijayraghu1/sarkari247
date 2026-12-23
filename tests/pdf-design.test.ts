import { it, expect } from 'vitest';
import { PDFDocument, PDFName, PDFString } from 'pdf-lib';
import { detectTables, combineTables } from '../src/core/pdf-tables';
import { selectBody, flowBody, type Slot } from '../src/core/pdf-preserve';
import { compose } from '../src/core/pdf-compose';
import { openForm, openStatic } from '../src/core/pdf-edit';
import { calculator, expression, fieldProgram } from '../src/core/pdf-calc';
import { compile } from '../src/core/pdf-field-js';
it('bounds local JavaScript loops and rejects arbitrary statements', () => {
  expect(
    compile('let sum=0; for(let i=0;i<3;i++){sum+=Amount.rawValue;} this.rawValue=sum.toFixed(2);')(
      () => [12],
    ),
  ).toBe('36.00');
  expect(compile('let i=2;while(i<5){i++;}return i;')(() => [])).toBe(5);
  for (const code of [
    'let i=0;while(i>=0){i++;}return i;',
    'fetch("url");',
    'const a=1;a++;return a;',
    'this.rawValue=1;window.alert(2);',
    'function f(){return 2;}return f();',
  ]) {
    expect(() => compile(code)(() => [])).toThrow();
  }
});
it('interprets local XFA statements without running arbitrary document code', () => {
  const fn = fieldProgram(
    'const s = parseFloat(Price.rawValue) * Qty.rawValue; if (s >= 50) { let discounted = s * .9; this.rawValue = discounted.toFixed(2); } else { this.rawValue = s.toFixed(2); }',
  );
  expect(fn((name) => [name === 'Qty.rawValue' ? 3 : 20])).toBe('54.00');
  expect(fn((name) => [name === 'Qty.rawValue' ? 1 : 20])).toBe('20.00');
  for (const s of [
    'let x=1; while(true) {}',
    'const t=1; this.rawValue = t; fetch("url")',
    'if (true) {return 1;} else {eval("code");}',
    'let a = globalThis.alert(1); return a;',
    'var x=0; return x.constructor("code")()',
  ])
    expect(() => fieldProgram(s)).toThrow();
});
import { paginate } from '../src/core/pdf-flow';

it('calculates dependent XFA totals and rejects invalid values, cycles and unsupported scripts', () => {
  const calc = calculator(
    ['Form.Qty', 'Form.Price', 'Form.Base', 'Form.Total', 'Form.Note'],
    [
      { index: 3, kind: 'calculate', source: 'this.rawValue = Math.round(Base.rawValue * 1.2);' },
      { index: 2, kind: 'calculate', source: '$ = Round(Qty * Price, 2)' },
      { index: 0, kind: 'validate', source: 'Qty gt 0' },
      { index: 4, kind: 'presence', source: 'Total >= 45 ? "visible" : "hidden"' },
    ],
  );
  expect(calc.run(['3', '12.5', '', '', '']).result).toEqual(['3', '12.5', '37.5', '45', '']);
  expect(calc.run(['0', '1', '', '', '']).failed).toEqual([0]);
  expect(calc.run(['1', '1', '', '', '']).hidden.get(4)).toBe(true);
  const sum = calculator(
    ['Form.Row.Amount', 'Form.Row.Amount', 'Form.Total'],
    [{ index: 2, kind: 'calculate', source: 'Sum(Row[*].Amount)' }],
  );
  expect(sum.run(['42', '5', '']).result[2]).toBe('47');
  expect(expression('if (3 gt 1) then Avg(6,10) else 0 endif')(() => [])).toBe(8);
  expect(() => calc.run(['abc', '2', '', '', ''])).toThrow();
  expect(() => expression('1 / 0')(() => [])).toThrow();
  expect(() =>
    calculator(
      ['a', 'b'],
      [
        { index: 0, kind: 'calculate', source: 'b' },
        { index: 1, kind: 'calculate', source: 'a' },
      ],
    ).run(['', '']),
  ).toThrow(/circular/);
  for (const s of [
    'fetch("https://example.org")',
    'while (true) {}',
    'this.rawValue = 1; alert(42)',
    'new Function()',
    'eval("1")',
    'xfa.host.print()',
  ])
    expect(() => expression(s)).toThrow();
});

it('detects partial row dividers and moves merged groups to the next page intact', () => {
  const w = 600,
    h = 500,
    gray = new Uint8Array(w * h).fill(255);
  for (const y of [40, 110, 180, 250, 320])
    gray.fill(0, y * w + (y === 250 ? 180 : 40), y * w + 560);
  for (const x of [40, 180, 350, 560]) for (let y = 40; y <= 320; y++) gray[y * w + x] = 0;
  const words = ['Region', 'East', 'North', ''].flatMap((s, i) =>
    [s, 'Item', 'Cost'].map((text, j) => ({
      text,
      x: [65, 200, 370][j]! / w,
      y: (60 + i * 70) / h,
      w: 80 / w,
      h: 18 / h,
    })),
  );
  const t = combineTables(detectTables(words, gray, w, h));
  expect(t.down).toEqual([[2, 0, 2]]);
  expect(t.rows[2]![0]).toBe('North');
  const down = new Map([[t.rows[2]!, new Map([[0, 2]])]]);
  const pages = paginate(
    { ...t, spans: new Map(), align: [], header: true, stripes: true, down },
    { width: 400, height: 102, size: 10, margin: 14, leading: 1.2, align: 'left' },
    (s) => s.length * 5,
  );
  expect(pages).toHaveLength(2);
  expect(pages[1]!.boxes.map((b) => b.height)).toEqual([22, 22, 22, 44, 22, 22, 22, 22]);
  expect(pages[1]!.lines.filter((l) => l.text === 'North')).toHaveLength(1);
});

it('keeps merged titles, blank cells and wrapped text at multiple stroke weights', () => {
  for (const thickness of [1, 3, 6]) {
    const w = 600,
      h = 500,
      gray = new Uint8Array(w * h).fill(255);
    for (const y of [60, 160, 260, 360])
      for (let i = 0; i < thickness; i++) gray.fill(0, (y + i) * w + 40, (y + i) * w + 550);
    for (const x of [40, 200, 380, 550])
      for (let y = x === 200 ? 160 : 60; y <= 360; y++)
        gray.fill(0, y * w + x, y * w + x + thickness);
    const word = (text: string, x: number, y: number) => ({
      text,
      x: x / w,
      y: y / h,
      w: 75 / w,
      h: 20 / h,
    });
    const [grid] = detectTables(
      [
        word('Header', 65, 90),
        word('Amount', 406, 90),
        word('A', 64, 190),
        word('4', 410, 190),
        word('B', 65, 300),
        word('two', 210, 280),
        word('lines', 210, 310),
        word('6', 408, 302),
      ],
      gray,
      w,
      h,
    );
    expect(grid!.rows).toEqual([
      ['Header', '', 'Amount'],
      ['A', '', '4'],
      ['B', 'two lines', '6'],
    ]);
    expect(grid!.spans).toEqual([[0, 0, 2]]);
    expect(combineTables([grid!, grid!]).rows).toHaveLength(5);
  }
});
it('infers missing values from aligned columns without rules', () => {
  const words = [
    ['A', 'B', 'C'],
    ['1', '', '3'],
    ['4', '5', '6'],
  ].flatMap((r, i) =>
    r.map((text, j) => ({ text, x: 0.12 + j * 0.3, y: 0.13 + i * 0.14, w: 0.09, h: 0.04 })),
  );
  expect(detectTables(words, new Uint8Array(500 * 500).fill(255), 500, 500)[0]?.rows[1]).toEqual([
    '1',
    '',
    '3',
  ]);
});
it('selects body lines, leaves unrelated artwork in place and returns overflow', () => {
  const line: Slot = {
    page: 0,
    id: 0,
    x: 40,
    y: 420,
    size: 12,
    width: 260,
    family: 'Helvetica',
    color: '#000000',
    text: 'First long paragraph',
  };
  const example = [line, { ...line, id: 1, y: 402 }, { ...line, id: 2, y: 22, text: 'Footer' }];
  expect(selectBody(example, 420, 550, [])).toHaveLength(2);
  expect(
    selectBody(example, 420, 550, [{ left: 54, bottom: 399, right: 230, top: 492 }]),
  ).toHaveLength(0);
  const result = flowBody(example.slice(0, 2), 'first second third', (s) => s.length * 40);
  expect(result.lines.map((l) => l.replacement)).toEqual(['first', 'second']);
  expect(result.overflow).toBe('third');
});

async function xfa(xml: string) {
  const doc = await PDFDocument.create();
  doc.addPage();
  const stream = doc.context.register(doc.context.flateStream(new TextEncoder().encode(xml)));
  doc
    .getForm()
    .acroForm.dict.set(PDFName.of('XFA'), doc.context.obj([PDFString.of('datasets'), stream]));
  return new File([new Uint8Array(await doc.save({ updateFieldAppearances: false }))], 'xfa.pdf');
}
it('round-trips XFA only in the dedicated editing path and blocks active packets', async () => {
  const xml = '<datasets><data><name>Vijay</name></data></datasets>';
  const composeFile = await xfa(xml);
  await expect(openStatic(composeFile)).rejects.toThrow();
  await expect(openForm(composeFile)).rejects.toThrow(/XFA/);
  expect((await compose({ composeFile })).xfa?.xml).toBe(xml);
  const updated = xml.replace('Vijay', 'मीरा');
  const result = await compose({
    composeFile,
    xfaEdit: { xml: updated, answers: ['मीरा'], appearances: {} },
  });
  expect((await compose({ composeFile: result.file })).xfa?.xml).toBe(updated);
  for (const text of ['<script/>', '<xfa:submit/>', '<!DOCTYPE form>', '<signature/>'])
    await expect(compose({ composeFile: await xfa(text) })).rejects.toThrow(/XFA/);
});
