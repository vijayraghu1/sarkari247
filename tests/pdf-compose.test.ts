import { expect, it } from 'vitest';
import { PDFDocument, PDFName } from 'pdf-lib';
import { compose, type Widget } from '../src/core/pdf-compose';
import { paginate, parseGrid, tableRows, type Layout } from '../src/core/pdf-flow';
import { fillForm } from '../src/core/pdf-form';

const layout: Layout = {
  width: 320,
  height: 260,
  size: 12,
  margin: 24,
  leading: 1.5,
  align: 'left',
};
const measure = (s: string) => s.length * 6;
it('merges adjacent empty cells without losing values', () => {
  const title = ['Price list', ''];
  const grid = {
    rows: [title, ['Item', 'Quantity']],
    weights: [2, 1],
    align: [],
    header: true,
    stripes: false,
    spans: new Map([[title, new Map([[0, 2]])]]),
  };
  const p = paginate(grid, layout, measure)[0]!;
  expect(p.boxes).toHaveLength(3);
  expect(p.boxes[0]!.width).toBeCloseTo(layout.width - layout.margin * 2);
  title[1] = 'Nonempty';
  expect(() => paginate(grid, layout, measure)).toThrow(/Split/);
});
async function fixture() {
  const doc = await PDFDocument.create();
  doc.addPage([320, 260]);
  doc.addPage([450, 700]);
  return new File([new Uint8Array(await doc.save())], 'source.pdf');
}
it('flows on to new pages and keeps the surrounding PDF unmodified', async () => {
  const composeFile = await fixture();
  const pages = paginate(
    Array.from({ length: 30 }, (_, i) => 'Line ' + i).join('\n'),
    layout,
    measure,
  );
  expect(pages.length).toBe(3);
  expect(pages[1]!.lines[0]?.text).toBe('Line 11');
  const section = { start: 0, remove: 1, pages, layout, overlay: false };
  const result = await compose({ composeFile, section });
  expect(result.sizes.map((s) => s.width)).toEqual([320, 320, 320, 450]);
  const over = await compose({ composeFile, section: { ...section, remove: 0, overlay: true } });
  expect(over.sizes.length).toBe(4);
  expect((await compose({ composeFile })).sizes.length).toBe(2);
});
it('wraps cells, repeats headers and keeps rows intact', () => {
  const rows = [
    ['Header', 'Total'],
    ...Array.from({ length: 30 }, (_, i) => ['Table cell value number ' + i, '1']),
  ];
  const grid = { rows, weights: [2, 1], align: [], header: true, stripes: true };
  const pages = paginate(grid, layout, measure);
  expect(pages.length).toBeGreaterThan(1);
  expect(
    pages.every(
      (p) => p.lines[0]?.text === 'Header' && p.boxes.every((b) => b.y + b.height <= 236),
    ),
  ).toBeTruthy();
  expect(pages.flatMap((p) => p.lines).filter((l) => l.text === '1')).toHaveLength(30);
  expect(() => paginate({ ...grid, weights: [1, 0] }, layout, measure)).toThrow();
  expect(parseGrid('a\tb\nc')).toEqual([
    ['a', 'b'],
    ['c', ''],
  ]);
  const f = { text: 'Name', x: 20, y: 180, size: 12, width: 33 };
  expect(tableRows([f, { ...f, x: 95, text: 'Amount' }, { ...f, y: 155, text: 'Title' }])).toBe(
    'Name\tAmount\nTitle',
  );
});
it('adds five widget types, saves interactive answers and retains their pages after inserts', async () => {
  let composeFile = await fixture();
  const widget: Widget = {
    name: 'Enter',
    kind: 'text',
    page: 1,
    x: 25,
    y: 20,
    w: 160,
    h: 20,
    required: true,
    choices: ['One', 'Two'],
  };
  for (const [i, kind] of (['text', 'multiline', 'check', 'choice', 'radio'] as const).entries()) {
    const next = await compose({
      composeFile,
      widget: { ...widget, kind, name: kind, y: 30 + i * 65 },
    });
    composeFile = next.file;
  }
  const answers = ['First', 'Two lines', 'yes', 'Two', 'One'];
  const result = await fillForm({ formFile: composeFile, answers });
  const file = new File([result.blob!], 'copy.pdf');
  const section = {
    start: 1,
    remove: 0,
    overlay: false,
    layout,
    pages: paginate('Document', layout, measure),
  };
  const saved = await compose({ composeFile: file, section });
  expect(saved.fields.map((f) => f.value)).toEqual(answers);
  expect(saved.fields.every((f) => f.page === 2)).toBe(true);
  await expect(compose({ composeFile, widget: { ...widget, name: 'text' } })).rejects.toThrow(
    /unique/,
  );
  await expect(compose({ composeFile, section: { ...section, remove: 1 } })).rejects.toThrow();
  await expect(compose({ composeFile, widget: { ...widget, x: 760 } })).rejects.toThrow();
  const doc = await PDFDocument.load(await file.arrayBuffer());
  doc.getPage(1).node.delete(PDFName.of('Annots'));
  await expect(
    compose({ composeFile: new File([new Uint8Array(await doc.save())], 'bad.pdf') }),
  ).rejects.toThrow();
});
