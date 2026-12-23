import { it, expect } from 'vitest';
import { PDFDocument, PDFName, PDFString } from 'pdf-lib';
import { detectTables, combineTables } from '../src/core/pdf-tables';
import { selectBody, flowBody, type Slot } from '../src/core/pdf-preserve';
import { compose } from '../src/core/pdf-compose';
import { openForm, openStatic } from '../src/core/pdf-edit';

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
