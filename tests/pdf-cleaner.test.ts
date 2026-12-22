import { it, expect } from 'vitest';
import { PDFDocument, PDFName, PDFString, PDFArray, degrees } from 'pdf-lib';
import { cleanPdf, cleanerSample } from '../src/core/pdf-cleaner';
import { openStatic } from '../src/core/pdf-edit';
const all = { links: true, comments: true, metadata: true, bookmarks: true };
const n = PDFName.of;
const bytes = async (doc: PDFDocument) => new Blob([new Uint8Array(await doc.save())]);
it('inspects the original, preserves comments unless selected and drops attachments', async () => {
  const source = await cleanerSample();
  const { before } = await cleanPdf(source);
  expect(before.counts).toMatchObject({ links: 1, comments: 1, attachments: 1 });
  expect(before.fields).toContainEqual(['Author', 'Sample author']);
  const copy = await cleanPdf(source, { ...all, comments: false });
  expect(copy.after!.counts).toMatchObject({ metadata: 0, links: 0, comments: 1, attachments: 0 });
  const doc = await PDFDocument.load(await copy.blob!.arrayBuffer(), { updateMetadata: false });
  expect(doc.getAuthor()).toBeUndefined();
  expect(doc.getPage(0).node.lookup(n('Annots'), PDFArray).size()).toBe(1);
  expect((await cleanPdf(source)).before).toEqual(before);
});
it('retains ordinary links or document properties independently', async () => {
  const source = await cleanerSample();
  const linked = await cleanPdf(source, { ...all, links: false });
  expect(linked.after!.counts).toMatchObject({ links: 1, metadata: 0 });
  const named = await cleanPdf(source, { ...all, metadata: false });
  expect(named.after!.fields).toContainEqual(['Author', 'Sample author']);
  expect(named.after!.counts.links).toBe(0);
});
it('drops unreachable objects, XMP, IDs, internal links, outlines, automatic actions and scripts without rasterizing pages', async () => {
  const doc = await PDFDocument.create();
  const ctx = doc.context,
    p = doc.addPage([330, 440]);
  p.drawText('Keep this text');
  const second = doc.addPage([450, 620]);
  second.setRotation(degrees(90));
  const meta = ctx.register(ctx.stream('private-xmp-unique', { Type: 'Metadata', Subtype: 'XML' }));
  doc.catalog.set(n('Metadata'), meta);
  p.node.set(n('Metadata'), meta);
  ctx.trailerInfo.ID = ctx.obj([PDFString.of('private-id')]);
  const root = ctx.obj({ Type: 'Outlines', Count: 1 });
  const bookmark = ctx.register(
    ctx.obj({ Title: PDFString.of('Bookmark'), Parent: ctx.register(root), Dest: [p.ref, 'Fit'] }),
  );
  root.set(n('First'), bookmark);
  doc.catalog.set(n('Outlines'), ctx.getObjectRef(root)!);
  const hidden = ctx.register(ctx.obj({ S: 'JavaScript', JS: PDFString.of('never run') }));
  doc.catalog.set(n('OpenAction'), hidden);
  p.node.set(
    n('Annots'),
    ctx.obj([
      ctx.register(
        ctx.obj({
          Type: 'Annot',
          Subtype: 'Link',
          Dest: [second.ref, 'Fit'],
          Rect: [1, 1, 80, 15],
        }),
      ),
    ]),
  );
  p.node.set(n('AA'), ctx.obj({ O: hidden }));
  ctx.register(ctx.stream('abandoned-private-stream'));
  const result = await cleanPdf(await bytes(doc), all);
  expect(result.before.counts.bookmarks).toBe(1);
  expect(result.after!.counts).toEqual({
    actions: 0,
    links: 0,
    metadata: 0,
    comments: 0,
    attachments: 0,
    bookmarks: 0,
  });
  const output = await openStatic(result.blob!);
  expect(output.getPageCount()).toBe(2);
  expect(output.getPage(1).getRotation().angle).toBe(90);
  expect(output.getPage(0).getWidth()).toBe(330);
  expect(output.getPage(0).node.has(n('Contents'))).toBe(true);
  expect(output.context.trailerInfo.Info).toBeUndefined();
  expect(output.context.trailerInfo.ID).toBeUndefined();
  const raw = await result.blob!.text();
  expect(raw).not.toContain('private-xmp-unique');
  expect(raw).not.toContain('abandoned-private-stream');
});
it('keeps 250 linked bookmarks on request and preserves an image named Thumb', async () => {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const page = doc.addPage();
  const ctx = doc.context;
  const root = ctx.obj({ Type: 'Outlines', Count: 250 });
  const parent = ctx.register(root);
  doc.catalog.set(n('Outlines'), parent);
  let previous = root;
  for (let i = 0; i < 250; i++) {
    const entry = ctx.obj({
      Parent: parent,
      Title: PDFString.of('Chapter ' + i),
      A: { S: 'GoTo', D: [page.ref, 'Fit'] },
    });
    previous.set(n(i ? 'Next' : 'First'), ctx.register(entry));
    previous = entry;
  }
  root.set(n('Last'), ctx.getObjectRef(previous)!);
  const image = ctx.register(
    ctx.stream(new Uint8Array([128]), {
      Type: 'XObject',
      Subtype: 'Image',
      Width: 1,
      Height: 1,
      BitsPerComponent: 8,
      ColorSpace: 'DeviceGray',
    }),
  );
  page.node.set(n('Resources'), ctx.obj({ XObject: { Thumb: image } }));
  const file = await bytes(doc);
  expect((await cleanPdf(file, { ...all, bookmarks: false })).after!.counts.bookmarks).toBe(250);
  const cleaned = await cleanPdf(file, all);
  expect(cleaned.after!.counts.bookmarks).toBe(0);
  const check = await openStatic(cleaned.blob!);
  const { PDFDict } = await import('pdf-lib');
  expect(check.getPage(0).node.Resources()!.lookup(n('XObject'), PDFDict).has(n('Thumb'))).toBe(
    true,
  );
});
it('rejects forms, signed documents, corrupt and oversized inputs', async () => {
  const form = await PDFDocument.create();
  form.getForm().createTextField('visible').addToPage(form.addPage());
  await expect(cleanPdf(await bytes(form), all)).rejects.toThrow(/unsigned/);
  const signed = await PDFDocument.create();
  signed.addPage();
  signed.context.register(signed.context.obj({ Type: 'Sig', ByteRange: [0, 4, 10, 12] }));
  await expect(cleanPdf(await bytes(signed), all)).rejects.toThrow(/unsigned/);
  signed.catalog.set(n('Perms'), signed.context.obj({ DocMDP: { Type: 'Sig' } }));
  await expect(cleanPdf(await bytes(signed), all)).rejects.toThrow(/unsigned/);
  await expect(cleanPdf(new Blob(['broken']), all)).rejects.toThrow();
  await expect(cleanPdf(new Blob([new Uint8Array(30000001)]), all)).rejects.toThrow(/30 MB/);
});
