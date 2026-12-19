import { it, expect } from 'vitest';
import { PDFDocument, PDFName, PDFString } from 'pdf-lib';
import { openStatic, preparePdf, writePages } from '../src/core/pdf-edit';
import { pageNumbers } from '../src/core/pdf-pages';
import { readFileSync } from 'node:fs';
it('uses current page positions and preserves requested order', () => {
  expect(pageNumbers('2–3, 5', 5)).toEqual([1, 2, 4]);
  expect(pageNumbers('3,1', 3)).toEqual([2, 0]);
  expect(pageNumbers('', 2)).toEqual([0, 1]);
});
it.each(['0', '6', '1,', '2-1', '1,1', '2.5', '2-4,3', '-1', '1-99999999'])(
  'rejects invalid range %s',
  (input) => {
    expect(() => pageNumbers(input, 5)).toThrow();
  },
);
it.each(['links', 'attachments', 'forms', 'signatures', 'actions'])(
  'rejects static-incompatible %s',
  async (kind) => {
    const doc = await PDFDocument.create();
    const page = doc.addPage();
    if (kind === 'links') {
      const action = doc.context.obj({
        Type: 'Annot',
        Subtype: 'Link',
        Rect: [1, 1, 20, 20],
        A: { S: 'URI', URI: PDFString.of('https://example.invalid/test') },
      });
      page.node.set(PDFName.of('Annots'), doc.context.obj([doc.context.register(action)]));
    }
    if (kind === 'attachments') await doc.attach(new Uint8Array([65]), 'sample.txt');
    if (kind === 'forms') doc.getForm().createTextField('field').addToPage(page);
    if (kind === 'signatures')
      doc.context.register(doc.context.obj({ Type: 'Sig', ByteRange: [0, 4, 10, 12] }));
    if (kind === 'actions')
      doc.catalog.set(
        PDFName.of('OpenAction'),
        doc.context.obj({ S: 'GoTo', D: [page.ref, 'Fit'] }),
      );
    const original = new Blob([new Uint8Array(await doc.save())]);
    await expect(openStatic(original)).rejects.toThrow(/static PDF/);
    if (kind === 'links') {
      await doc.attach(new Uint8Array([66]), 'ordinary.txt');
      const { pagesOnly, omitted } = await preparePdf(new Blob([new Uint8Array(await doc.save())]));
      expect(omitted).toBe('links and attachments');
      expect((await openStatic(pagesOnly!)).getPage(0).node.Annots()).toBeUndefined();
    } else if (kind !== 'attachments') {
      await doc.attach(new Uint8Array([66]), 'ordinary.txt');
      await expect(preparePdf(new Blob([new Uint8Array(await doc.save())]))).rejects.toThrow(
        /static PDF/,
      );
    }
  },
);
it('keeps visible pages while excluding catalog attachments from imported and merged copies', async () => {
  const source = await PDFDocument.create();
  source.addPage([320, 200]).drawText('First');
  source.addPage([640, 480]).drawText('Last');
  const plain = new File([new Uint8Array(await source.save())], 'plain.pdf');
  expect((await preparePdf(plain)).pagesOnly).toBeUndefined();
  await source.attach(new TextEncoder().encode('ATTACHMENT ONLY'), 'extra.txt');
  const original = new File([new Uint8Array(await source.save())], 'notes.pdf');
  const { count, pagesOnly } = await preparePdf(original);
  expect(count).toBe(2);
  expect(pagesOnly).toBeDefined();
  const cleaned = new File([pagesOnly!], 'notes.pdf');
  const merged = await writePages({
    mode: 'merge',
    files: [plain, cleaned],
    pages: [0, 1].flatMap((file) => [0, 1].map((index) => ({ file, index, turn: 0 }))),
    numbers: false,
    separate: false,
    mark: '',
  });
  const checked = await openStatic(merged);
  expect(checked.getPages().map((p) => p.getWidth())).toEqual([320, 640, 320, 640]);
  expect(checked.catalog.has(PDFName.of('AF'))).toBe(false);
  expect(checked.catalog.has(PDFName.of('Names'))).toBe(false);
  await expect(openStatic(original)).rejects.toThrow(/static PDF/);
});
it('does not allow a file collection reachable from a copied page', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage();
  await doc.attach(new Uint8Array([65]), 'extra.txt');
  await doc.flush();
  page.node.set(PDFName.of('AF'), doc.catalog.get(PDFName.of('AF'))!);
  await expect(preparePdf(new Blob([new Uint8Array(await doc.save())]))).rejects.toThrow(
    /static PDF/,
  );
});
it('rejects protected and truncated files', async () => {
  await expect(
    openStatic(new Blob([readFileSync('tests/pdf-pilot/locked.pdf')])),
  ).rejects.toThrow();
  await expect(openStatic(new Blob(['%PDF-1.4\n']))).rejects.toThrow();
});
it('duplicates and rotates a page without changing the original', async () => {
  const doc = await PDFDocument.create();
  doc.addPage([360, 720]);
  const file = new File([new Uint8Array(await doc.save())], 'original.pdf');
  const blob = await writePages({
    mode: 'organize',
    pages: [0, 90].map((turn) => ({ turn, index: 0, file: 0 })),
    files: [file],
    numbers: false,
    separate: false,
    mark: '',
  });
  expect((await openStatic(blob)).getPages().map((p) => p.getRotation().angle)).toEqual([0, 90]);
  expect((await openStatic(file)).getPage(0).getRotation().angle).toBe(0);
});
it('imports a long book with indirect URI actions and internal links, then stamps every page', async () => {
  const doc = await PDFDocument.create();
  for (let i = 0; i < 273; i++) doc.addPage();
  const first = doc.getPage(0);
  const action = doc.context.register(
    doc.context.obj({ Type: 'Action', S: 'URI', URI: PDFString.of('https://example.invalid/') }),
  );
  first.node.set(
    PDFName.of('Annots'),
    doc.context.obj([
      { Subtype: 'Link', A: action },
      { Subtype: 'Link', Dest: [doc.getPage(1).ref, 'Fit'] },
    ]),
  );
  const original = new Blob([new Uint8Array(await doc.save())]);
  const { count, pagesOnly, omitted } = await preparePdf(original);
  expect(count).toBe(273);
  expect(omitted).toBe('links');
  const checked = await openStatic(pagesOnly!);
  expect(checked.getPage(0).node.Annots()).toBeUndefined();
  const result = await writePages({
    mode: 'stamp',
    pages: checked.getPageIndices().map((index) => ({ file: 0, index, turn: 0 })),
    files: [new File([pagesOnly!], 'book.pdf')],
    numbers: true,
    mark: 'DRAFT',
    separate: false,
  });
  expect((await openStatic(result)).getPageCount()).toBe(273);
}, 20000);
it.each(['JavaScript', 'Launch', 'Next', 'Text', 'Widget', 'FileAttachment'])(
  'blocks %s even alongside ordinary links',
  async (kind) => {
    const doc = await PDFDocument.create();
    const link = { Subtype: 'Link', A: { S: 'URI', URI: PDFString.of('https://example.invalid') } };
    const other =
      kind === 'Next'
        ? { Subtype: 'Link', A: { S: 'URI', Next: { S: 'Launch' } } }
        : kind === 'Launch' || kind === 'JavaScript'
          ? { Subtype: 'Link', A: { S: kind } }
          : { Subtype: kind };
    doc.addPage().node.set(PDFName.of('Annots'), doc.context.obj([link, other]));
    await expect(preparePdf(new Blob([new Uint8Array(await doc.save())]))).rejects.toThrow(
      /static PDF/,
    );
  },
);
