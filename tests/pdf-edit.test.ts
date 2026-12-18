import { it, expect } from 'vitest';
import { PDFDocument, PDFName, PDFString } from 'pdf-lib';
import { openStatic, writePages } from '../src/core/pdf-edit';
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
    await expect(openStatic(new Blob([new Uint8Array(await doc.save())]))).rejects.toThrow(
      /static PDF/,
    );
  },
);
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
