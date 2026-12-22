import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFObject,
  PDFRef,
  PDFStream,
  PDFString,
  StandardFonts,
  rgb,
} from 'pdf-lib';
import { readDocument } from './pdf-edit';
import { maxPdfPages } from './pdf-pages';

export type CleanOptions = {
  links: boolean;
  metadata: boolean;
  comments: boolean;
  bookmarks: boolean;
};
const n = PDFName.of;
const kind = (obj: PDFObject | undefined) => (obj instanceof PDFName ? obj.decodeText() : '');
const string = (obj: PDFObject | undefined) =>
  obj instanceof PDFString || obj instanceof PDFHexString ? obj.decodeText() : '';
const extras = new Set([
  'JavaScript',
  'JS',
  'AA',
  'OpenAction',
  'RichMediaContent',
  'RichMediaSettings',
  'PresSteps',
]);
const personal = new Set(['Metadata', 'PieceInfo', 'LastModified', 'Thumb', 'SpiderInfo']);
const interactive = new Set(['FileAttachment', 'Sound', 'Movie', 'RichMedia', 'Screen', '3D']);
const prohibited = new Set([
  'JavaScript',
  'Launch',
  'GoToR',
  'GoToE',
  'SubmitForm',
  'ImportData',
  'Rendition',
  'Sound',
  'Movie',
  'ResetForm',
  'GoTo3DView',
  'Thread',
  'Hide',
  'SetOCGState',
  'Trans',
  'Named',
]);
const unsupported =
  'Use an unsigned PDF without form fields. Flatten a copy of a filled form first.';

// Traverse only the current revision. A page-only copy loses named destinations and tags.
// Prune the unreachable objects after unlinking, including detached streams and old revisions.
function inspect(doc: PDFDocument, options?: CleanOptions) {
  const ctx = doc.context;
  if (doc.isEncrypted || ctx.trailerInfo.Encrypt) throw new Error('Choose an unencrypted PDF.');
  for (const [, value] of ctx.enumerateIndirectObjects()) {
    if (
      value instanceof PDFDict &&
      (value.has(n('ByteRange')) || value.get(n('Type')) === n('Sig'))
    )
      throw new Error(unsupported);
  }
  if (doc.catalog.has(n('Perms'))) throw new Error(unsupported);
  const form = doc.catalog.lookup(n('AcroForm'));
  if (
    form &&
    (!(form instanceof PDFDict) ||
      form.has(n('XFA')) ||
      form.lookupMaybe(n('Fields'), PDFArray)?.size())
  )
    throw new Error(unsupported);
  const pages = doc.getPages();
  if (!pages.length || pages.length > maxPdfPages || pages.length !== doc.getPageCount())
    throw new Error('Use a PDF with 1 to 300 pages.');
  const counts = { links: 0, metadata: 0, comments: 0, bookmarks: 0, attachments: 0, actions: 0 };
  const fields: [string, string][] = [];
  const info = ctx.lookup(ctx.trailerInfo.Info);
  if (info instanceof PDFDict) {
    for (const [key, value] of info.entries()) {
      counts.metadata++;
      if (fields.length < 40)
        fields.push([
          key.decodeText().slice(0, 80),
          string(ctx.lookup(value)).slice(0, 250) || 'Other value',
        ]);
    }
  }
  if (ctx.trailerInfo.ID) counts.metadata++;
  if (options?.metadata) {
    delete ctx.trailerInfo.Info;
    delete ctx.trailerInfo.ID;
  }
  const removed = new Set<PDFObject>();
  const actionAllowed = (action: PDFObject | undefined) => {
    if (!(action instanceof PDFDict)) return false;
    const type = kind(action.lookup(n('S')));
    if (type === 'GoTo') return true;
    return type === 'URI' && /^(?:https?:\/\/|mailto:|tel:)/i.test(string(action.lookup(n('URI'))));
  };
  for (const page of pages) {
    const { width, height } = page.getSize();
    if (
      !(width >= 1 && height >= 1 && width <= 14400 && height <= 14400) ||
      page.getRotation().angle % 90
    )
      throw new Error('Unsupported page dimensions or rotation.');
    const annots = page.node.lookupMaybe(n('Annots'), PDFArray);
    if (!annots) continue;
    for (const ref of annots.asArray()) {
      const obj = ctx.lookup(ref);
      if (!(obj instanceof PDFDict)) throw new Error('Invalid PDF annotation.');
      const type = kind(obj.lookup(n('Subtype')));
      if (type === 'Widget') throw new Error(unsupported);
      if (type === 'Link') {
        counts.links++;
        const unsafe = obj.has(n('A')) && !actionAllowed(obj.lookup(n('A')));
        if (unsafe) counts.actions++;
        if (options && (options.links || unsafe)) removed.add(obj);
      } else if (interactive.has(type)) {
        if (options) removed.add(obj);
        if (type !== 'FileAttachment') counts.actions++;
      } else {
        counts.comments++;
        if (options?.comments) removed.add(obj);
      }
    }
  }
  const seen = new Set<PDFObject>();
  const refs = new Set<PDFRef>();
  const pending: PDFObject[] = [];
  const attachments = new Set<PDFObject>();
  const resourceMaps = new Set<PDFObject>();
  function resources(dict: PDFDict) {
    const res = dict.lookup(n('Resources'));
    if (!(res instanceof PDFDict)) return;
    for (const name of [
      'XObject',
      'Font',
      'ExtGState',
      'ColorSpace',
      'Pattern',
      'Shading',
      'Properties',
    ]) {
      const map = res.lookup(n(name));
      if (map instanceof PDFDict) resourceMaps.add(map);
    }
  }
  for (const page of pages) resources(page.node);
  function walk(value: PDFObject | undefined, depth = 0) {
    if (!value || seen.has(value)) return;
    if (depth > 150 || seen.size > 300000) throw new Error('This PDF is too complex to clean.');
    seen.add(value);
    if (value instanceof PDFRef) {
      refs.add(value);
      // Long bookmark and page chains are normally indirect. Avoid recursing down them.
      const target = ctx.lookup(value);
      if (target) pending.push(target);
    } else if (value instanceof PDFStream) {
      walk(value.dict, depth + 1);
    } else if (value instanceof PDFArray) {
      for (let i = value.size() - 1; i >= 0; i--) {
        const child = value.get(i);
        if (removed.has(ctx.lookup(child)!)) value.remove(i);
        else walk(child, depth + 1);
      }
    } else if (value instanceof PDFDict) {
      // Resource names are arbitrary. An image named /Thumb is still artwork.
      if (resourceMaps.has(value)) {
        for (const [, entry] of value.entries()) walk(entry, depth + 1);
        return;
      }
      resources(value);
      const type = kind(value.lookup(n('Type'))),
        subtype = kind(value.lookup(n('Subtype')));
      const action = kind(value.lookup(n('S')));
      if (
        type === 'Sig' ||
        type === 'DocTimeStamp' ||
        value.has(n('ByteRange')) ||
        kind(value.lookup(n('FT'))) === 'Sig'
      )
        throw new Error(unsupported);
      if (subtype === 'Image') {
        const w = value.lookupMaybe(n('Width'), PDFNumber)?.asNumber() ?? 0,
          h = value.lookupMaybe(n('Height'), PDFNumber)?.asNumber() ?? 0;
        if (!(w > 0 && h > 0 && w * h <= 24000000))
          throw new Error('An image exceeds the 24 MP limit.');
      }
      if (type === 'EmbeddedFile') attachments.add(value);
      const embedded = value.lookup(n('EF'));
      if (embedded instanceof PDFDict) {
        for (const [, entry] of embedded.entries()) {
          const stream = ctx.lookup(entry);
          if (stream instanceof PDFStream) attachments.add(stream.dict);
        }
      }
      if (value.has(n('Title')) && value.has(n('Parent'))) counts.bookmarks++;
      for (const [key, child] of value.entries()) {
        const name = key.decodeText();
        const target = ctx.lookup(child);
        let drop = removed.has(target!);
        if (personal.has(name)) {
          counts.metadata++;
          if (name === 'Metadata' && fields.length < 40) fields.push(['XMP', 'Metadata stream']);
          drop = !!options?.metadata;
        }
        if (name === 'Outlines' && options?.bookmarks) drop = true;
        if (name === 'EmbeddedFiles' || name === 'AF' || name === 'EF' || name === 'Collection')
          drop = true;
        if (extras.has(name)) {
          counts.actions++;
          drop = true;
        }
        if (
          name === 'A' &&
          target instanceof PDFDict &&
          target.has(n('S')) &&
          (type === 'Annot' ||
            subtype === 'Link' ||
            value.has(n('Title')) ||
            prohibited.has(kind(target.lookup(n('S')))))
        ) {
          if (!actionAllowed(target) || (options?.links && kind(target.lookup(n('S'))) === 'URI')) {
            drop = true;
            if (subtype !== 'Link') counts.actions++;
          }
        }
        if (name === 'Next' && (action === 'URI' || action === 'GoTo' || prohibited.has(action))) {
          drop = true;
          counts.actions++;
        }
        if (options?.links && name === 'URI') drop = true;
        if (options?.links && name === 'Dest' && subtype === 'Link') drop = true;
        if (options && drop) value.delete(key);
        else walk(child, depth + 1);
      }
    }
  }
  walk(ctx.trailerInfo.Root);
  walk(ctx.trailerInfo.Info);
  while (pending.length) walk(pending.pop());
  counts.attachments = attachments.size;
  if (options) {
    for (const [ref] of ctx.enumerateIndirectObjects()) if (!refs.has(ref)) ctx.delete(ref);
    for (const page of pages)
      if (!page.node.lookupMaybe(n('Annots'), PDFArray)?.size()) page.node.delete(n('Annots'));
  }
  return { pages: pages.length, counts, fields };
}
export type CleanReport = ReturnType<typeof inspect>;
export async function cleanPdf(source: Blob, options?: CleanOptions) {
  if (!source.size || source.size > 30000000) throw new Error('Choose one PDF up to 30 MB.');
  const doc = await readDocument(source);
  const before = inspect(doc);
  if (!options) return { before };
  inspect(doc, options);
  const bytes = await doc.save({
    useObjectStreams: true,
    addDefaultPage: false,
    objectsPerTick: Infinity,
  });
  if (bytes.length > 50000000) throw new Error('The copy exceeds 50 MB. Try a smaller PDF.');
  const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
  const reopened = await readDocument(blob);
  const after = inspect(reopened);
  const original = doc.getPages();
  for (const [i, page] of reopened.getPages().entries()) {
    const p = original[i];
    if (
      !p ||
      page.getWidth() !== p.getWidth() ||
      page.getHeight() !== p.getHeight() ||
      page.getRotation().angle !== p.getRotation().angle
    )
      throw new Error('The page layout changed. No copy was offered.');
  }
  const c = after.counts;
  if (
    after.pages !== before.pages ||
    c.actions ||
    c.attachments ||
    (options.links && c.links) ||
    (options.comments && c.comments) ||
    (options.bookmarks && c.bookmarks) ||
    (options.metadata && c.metadata)
  )
    throw new Error('Some selected items could not be removed. No copy was offered.');
  return { before, after, blob };
}

export async function cleanerSample() {
  const doc = await PDFDocument.create({ updateMetadata: false });
  doc.setTitle('Workshop handout');
  doc.setAuthor('Sample author');
  doc.setSubject('Draft for review');
  const page = doc.addPage([500, 340]);
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  page.drawText('Workshop handout', { x: 38, y: 259, size: 30, font });
  page.drawText('The address stays visible after cleanup.', { x: 38, y: 208, size: 17 });
  page.drawText('https://example.org', { x: 38, y: 160, size: 18, color: rgb(0.08, 0.3, 0.75) });
  const annots = [
    {
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [38, 157, 208, 181],
      A: { S: 'URI', URI: PDFString.of('https://example.org') },
    },
    {
      Type: 'Annot',
      Subtype: 'Text',
      Rect: [400, 252, 420, 272],
      Contents: PDFString.of('Sample review note'),
    },
  ].map((a) => doc.context.register(doc.context.obj(a)));
  page.node.set(n('Annots'), doc.context.obj(annots));
  await doc.attach(new Uint8Array([72, 105]), 'draft.txt');
  return new File([new Uint8Array(await doc.save())], 'Workshop handout.pdf', {
    type: 'application/pdf',
  });
}
