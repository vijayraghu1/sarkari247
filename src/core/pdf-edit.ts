import { searchLayer } from './pdf-ocr';
import {
  PDFDocument,
  ParseSpeeds,
  PDFDict,
  PDFStream,
  PDFArray,
  PDFName,
  PDFRef,
  PDFObject,
  PDFNumber,
  PDFString,
  EncryptedPDFError,
  degrees,
  rgb,
  StandardFonts,
  type PDFFont,
} from 'pdf-lib';
import { paintInk } from './pdf-ink';
import { applyLayout } from './pdf-layout';
import { zipSync } from 'fflate';
import { maxPdfPages, revisedPages, type PdfJob, type Sheet } from './pdf-pages';
const unsupported =
  'Use a static PDF without comments, forms, scripts, page attachments or signatures.';
const blocked = new Set(
  'OpenAction AA JS JavaScript AcroForm XFA EmbeddedFiles EmbeddedFile Filespec Launch RichMedia Movie Sound Screen SubmitForm ImportData GoToR GoToE URI Sig ByteRange Encrypt AF Collection 3D Rendition Action FileAttachment Annot Widget'.split(
    ' ',
  ),
);
// Only the import step can discard a document-level file collection.
// Page attachments and actions stay blocked. Recheck every rebuilt file strictly.
const collectionNames = new Set(['AF', 'EmbeddedFiles', 'EmbeddedFile', 'Filespec']);
// Drop ordinary navigation links from the in-memory input only. Never follow
// destinations or carry their annotation objects into the output document.
function detachLinks(doc: PDFDocument) {
  const removed = new Set<PDFDict>();
  const n = PDFName.of;
  for (const page of doc.getPages()) {
    const list = page.node.lookupMaybe(n('Annots'), PDFArray);
    if (!list?.size()) continue;
    for (const ref of list.asArray()) {
      const link = doc.context.lookup(ref);
      if (
        !(link instanceof PDFDict) ||
        link.get(n('Subtype')) !== n('Link') ||
        link.has(n('AA')) ||
        link.has(n('AP'))
      )
        throw new Error(
          'Use a static PDF without comments, form fields or other interactive annotations.',
        );
      if (link.has(n('A'))) {
        const action = link.lookup(n('A'));
        if (
          !(action instanceof PDFDict) ||
          action.has(n('Next')) ||
          ![n('URI'), n('GoTo')].includes(action.get(n('S')) as PDFName)
        )
          throw new Error(unsupported);
        removed.add(action);
      }
      removed.add(link);
    }
    page.node.delete(n('Annots'));
  }
  return removed;
}
function inspect(
  doc: PDFDocument,
  discardCollection = false,
  removed?: Set<PDFDict>,
  allowForm = false,
) {
  const disallowed = (name: string) =>
    blocked.has(name) && !(discardCollection && collectionNames.has(name));
  const seen = new Set<PDFObject>();
  function walk(item: PDFObject, depth: number) {
    if (depth > 80 || seen.size > 250000) throw new Error('This PDF is too complex.');
    if (item instanceof PDFRef || seen.has(item)) return;
    seen.add(item);
    if (item instanceof PDFName && disallowed(item.decodeText())) throw new Error(unsupported);
    if (item instanceof PDFStream) {
      const dict = item.dict;
      if (dict.get(PDFName.of('Subtype')) === PDFName.of('Image')) {
        const w = dict.lookupMaybe(PDFName.of('Width'), PDFNumber)?.asNumber() ?? 0;
        const h = dict.lookupMaybe(PDFName.of('Height'), PDFNumber)?.asNumber() ?? 0;
        if (!(w > 0 && h > 0 && w * h <= 24000000))
          throw new Error('This PDF contains an unsupported image or an image over 24 megapixels.');
      }
      walk(dict, depth + 1);
    }
    if (item instanceof PDFArray) for (const entry of item.asArray()) walk(entry, depth + 1);
    if (item instanceof PDFDict)
      for (const [key, value] of item.entries()) {
        const name = key.decodeText();
        // Permit field dictionaries only in the dedicated form reader. Other tools
        // and flattened output still require fully static pages.
        if (allowForm) {
          const n = PDFName.of;
          if (item === doc.catalog && name === 'AcroForm') {
            walk(value, depth + 1);
            continue;
          }
          if (item.get(n('Subtype')) === n('Widget')) {
            if ((name === 'Type' && value === n('Annot')) || name === 'Subtype') continue;
            if (name === 'A')
              throw new Error('This PDF contains a field action. Use a form without actions.');
          }
          if (name === 'Annots') {
            const a = doc.context.lookup(value);
            if (
              !(a instanceof PDFArray) ||
              a.size() > 1500 ||
              a.asArray().some((ref) => {
                const d = doc.context.lookup(ref);
                return !(d instanceof PDFDict) || d.get(n('Subtype')) !== n('Widget');
              })
            )
              throw new Error(
                'This PDF contains links or non-form annotations. Use a form with only fillable fields.',
              );
            walk(value, depth + 1);
            continue;
          }
        }
        // Only these entries of validated, detached dictionaries get an import exception.
        // Reopening the rebuilt file below uses the strict checks with no exceptions.
        if (removed?.has(item)) {
          if (name === 'Type' && (value === PDFName.of('Annot') || value === PDFName.of('Action')))
            continue;
          if (item.get(PDFName.of('S')) === PDFName.of('URI') && (name === 'S' || name === 'URI'))
            continue;
        }
        if (disallowed(name)) throw new Error(unsupported);
        if (name === 'Annots') {
          const annots = doc.context.lookup(value);
          if (!(annots instanceof PDFArray) || annots.size()) throw new Error(unsupported);
        }
        walk(value, depth + 1);
      }
  }
  if (doc.isEncrypted || doc.context.trailerInfo.Encrypt)
    throw new Error('Password-protected PDFs are not supported.');
  for (const [, value] of doc.context.enumerateIndirectObjects()) walk(value, 0);
  const count = doc.getPageCount();
  if (count < 1 || count > maxPdfPages || doc.getPages().length !== count)
    throw new Error('Use a PDF with 1 to ' + maxPdfPages + ' pages.');
  for (const p of doc.getPages()) {
    const { width, height } = p.getSize();
    if (
      !(width >= 1 && height >= 1 && width <= 14400 && height <= 14400) ||
      p.getRotation().angle % 90 !== 0
    )
      throw new Error('Unsupported page size or rotation.');
  }
  return count;
}
export async function readDocument(file: Blob) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const decoder = new TextDecoder('latin1');
  if (
    !decoder.decode(bytes.subarray(0, 8)).startsWith('%PDF-') ||
    !decoder.decode(bytes.slice(-1024)).includes('%%EOF')
  )
    throw new Error('Choose a complete PDF file.');
  const doc = await PDFDocument.load(bytes, {
    // Parsing runs in a cancellable worker. Yielding per 100 objects can take
    // longer than the worker deadline for tagged books with many small objects.
    parseSpeed: ParseSpeeds.Fastest,
    updateMetadata: false,
    throwOnInvalidObject: true,
  }).catch((error) => {
    // Encrypted object streams can fail parsing before pdf-lib reports encryption.
    // Use the trailer hint only for the error message, never to accept a file.
    if (
      error instanceof EncryptedPDFError ||
      /\/Encrypt\b/.test(decoder.decode(bytes.subarray(-65536)))
    )
      throw new Error('Password-protected PDFs are not supported.');
    throw error;
  });
  return doc;
}
export async function openStatic(file: Blob) {
  const doc = await readDocument(file);
  inspect(doc);
  return doc;
}
export async function openForm(file: Blob, onXfa?: (doc: PDFDocument, form: PDFDict) => void) {
  if (!file.size || file.size > 30000000) throw new Error('Choose a PDF up to 30 MB.');
  const doc = await readDocument(file);
  const acro = doc.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict);
  if (acro?.has(PDFName.of('XFA'))) {
    if (!onXfa)
      throw new Error('This PDF uses XFA. Open it in PDF Editor for supported XFA data fields.');
    onXfa(doc, acro);
  }
  try {
    inspect(doc, false, undefined, true);
  } catch (e) {
    if (e instanceof Error && e.message === unsupported)
      throw new Error(
        'This PDF contains unsupported actions, signatures or attachments. Choose an unsigned form without scripts.',
        { cause: e },
      );
    throw e;
  }
  return doc;
}
export async function preparePdf(
  file: Blob,
): Promise<{ count: number; pagesOnly?: Blob; omitted?: string }> {
  const doc = await readDocument(file);
  const names = doc.catalog.lookupMaybe(PDFName.of('Names'), PDFDict);
  const collection = doc.catalog.has(PDFName.of('AF')) || !!names?.has(PDFName.of('EmbeddedFiles'));
  if (doc.getPageCount() > maxPdfPages)
    throw new Error(
      'This PDF has ' + doc.getPageCount() + ' pages. Choose up to ' + maxPdfPages + '.',
    );
  const removed = detachLinks(doc);
  const count = inspect(doc, collection, removed);
  if (!collection && !removed.size) return { count };
  const omitted = [removed.size ? 'links' : '', collection ? 'attachments' : '']
    .filter(Boolean)
    .join(' and ');
  // Do not save the original document after removing just the catalog keys:
  // unreferenced files would still be serialized. Copy only reachable page objects.
  const clean = await PDFDocument.create();
  for (const page of await clean.copyPages(doc, doc.getPageIndices())) clean.addPage(page);
  const pagesOnly = new Blob([new Uint8Array(await clean.save({ objectsPerTick: Infinity }))], {
    type: 'application/pdf',
  });
  if ((await openStatic(pagesOnly)).getPageCount() !== count)
    throw new Error('Output verification failed.');
  return { count, pagesOnly, omitted };
}
export async function writePages(job: PdfJob) {
  const { files, pages } = revisedPages(job.files, job.pages);
  const { images } = job;
  const scans = job.mode === 'compressPdf' ? job.scanPages : undefined;
  if (!pages.length || pages.length > maxPdfPages)
    throw new Error('Choose 1 to ' + maxPdfPages + ' pages.');
  const sources: PDFDocument[] = [];
  if (!images) for (const file of files) sources.push(await openStatic(file));
  async function build(group: Sheet[]) {
    const out = await PDFDocument.create();
    const font = job.mode === 'stamp' ? await out.embedFont(StandardFonts.HelveticaBold) : null;
    const stamp =
      font && job.markImage ? await out.embedPng(await job.markImage.arrayBuffer()) : undefined;
    const inkFonts = new Map<string, PDFFont>();
    if (images) {
      const textLayer =
        job.mode === 'wordPdf' && job.positions ? searchLayer(out, job.positions) : undefined;
      for (const [index, image] of images.entries()) {
        const page = out.addPage([image.width, image.height]);
        page.drawImage(await out.embedJpg(await image.blob.arrayBuffer()), {
          x: 0,
          y: 0,
          width: image.width,
          height: image.height,
        });
        textLayer?.(page, index);
      }
    } else {
      const addLayer =
        job.mode === 'ocr' && job.positions ? searchLayer(out, job.positions) : undefined;
      const positions = new Map<Sheet, import('pdf-lib').PDFPage>();
      for (const [n, source] of sources.entries()) {
        const refs = group.filter((p, i) => p.file === n && !scans?.has(i));
        if (!refs.length) continue;
        const copied = await out.copyPages(
          source,
          refs.map((p) => p.index),
        );
        refs.forEach((ref, i) => positions.set(ref, copied[i]!));
      }
      for (const [i, ref] of group.entries()) {
        const scan = scans?.get(i);
        if (scan) {
          const { width, height } = scan;
          const page = out.addPage([width, height]);
          page.drawImage(await out.embedJpg(await scan.blob.arrayBuffer()), {
            x: 0,
            y: 0,
            width,
            height,
          });
          continue;
        }
        const page = out.addPage(positions.get(ref)!);
        page.setRotation(degrees((page.getRotation().angle + ref.turn + 360) % 360));
        addLayer?.(page, i);
        if (job.mode === 'annotate' && ref.ink?.length) await paintInk(page, ref, inkFonts);
        if (job.mode === 'layout' && job.layout?.selected.includes(i))
          applyLayout(page, job.layout, i);
        if (font) {
          const { x, y, width, height } = page.getCropBox();
          const angle = (page.getRotation().angle + 360) % 360;
          const w = angle % 180 ? height : width,
            h = angle % 180 ? width : height;

          const draw = (text: string, size: number, baseline: number, opacity: number) => {
            const left = (w - font.widthOfTextAtSize(text, size)) / 2;
            const [dx, dy] =
              angle === 90
                ? [width - baseline, left]
                : angle === 180
                  ? [width - left, height - baseline]
                  : angle === 270
                    ? [baseline, height - left]
                    : [left, baseline];
            page.drawText(text, {
              font,
              size,
              x: x + dx!,
              y: y + dy!,
              rotate: degrees(angle),
              opacity,
              color: rgb(0.16, 0.23, 0.38),
            });
          };
          if (stamp) {
            const fit = stamp.scaleToFit(w * 0.8, h * 0.18),
              left = (w - fit.width) / 2,
              base =
                h *
                  (job.stampPosition === 'top'
                    ? 0.84
                    : job.stampPosition === 'bottom'
                      ? 0.17
                      : 0.5) -
                fit.height / 2;
            page.drawImage(stamp, {
              ...fit,
              x:
                x +
                (angle === 90
                  ? width - base
                  : angle === 180
                    ? width - left
                    : angle === 270
                      ? base
                      : left),
              y:
                y +
                (angle === 90
                  ? left
                  : angle === 180
                    ? height - base
                    : angle === 270
                      ? height - left
                      : base),
              rotate: degrees(angle),
              opacity: job.opacity ?? 0.3,
            });
          } else if (job.mark)
            draw(
              job.mark,
              Math.min(h * 0.12, (w * 0.8) / font.widthOfTextAtSize(job.mark, 1)),
              h *
                (job.stampPosition === 'top' ? 0.82 : job.stampPosition === 'bottom' ? 0.15 : 0.48),
              job.opacity ?? 0.3,
            );
          if (job.numbers)
            draw(
              i + (job.firstPage ?? 1) + ' / ' + (group.length + (job.firstPage ?? 1) - 1),
              Math.min(11, w / 10, h / 16),
              h * 0.03,
              1,
            );
        }
      }
    }
    if (job.extras) {
      const { key, label, detail, attachment, index } = job.extras;
      const page = out.getPage(index);
      const { x, y, width, height } = page.getCropBox();
      if (attachment) {
        if (attachment.size > 5000000 || !/[.](csv|txt|png|jpe?g)$/i.test(attachment.name))
          throw new Error('Unsupported attachment.');
        await out.attach(await attachment.arrayBuffer(), attachment.name);
      } else if (key === 'Header & footer') {
        const font = await out.embedFont(StandardFonts.Helvetica);
        for (const sheet of out.getPages()) {
          const box = sheet.getCropBox();
          if (sheet.getRotation().angle % 360 || box.height < 64 || box.width < 64)
            throw new Error('Use upright pages for headers and footers.');
          for (const [text, base] of [
            [label, box.height - 22],
            [detail, 12],
          ] as const) {
            if (!text) continue;
            const size = Math.min(11, (box.width - 32) / font.widthOfTextAtSize(text, 1));
            if (size < 6) throw new Error('Choose a shorter label.');
            sheet.drawText(text, { x: box.x + 16, y: box.y + base, size, font });
          }
        }
      } else {
        if (width < 200 || height < 90 || page.getRotation().angle % 360)
          throw new Error('Choose a larger upright page.');
        const rect = [x + 18, y + 18, x + 182, y + 54];
        if (key === 'Link') {
          if (new URL(detail).protocol !== 'https:') throw new Error('Use HTTPS.');
          const font = await out.embedFont(StandardFonts.Helvetica);
          const size = Math.min(12, 164 / font.widthOfTextAtSize(label, 1));
          if (size < 6) throw new Error('Shorten the link label.');
          const link = out.context.obj({
            Type: 'Annot',
            Subtype: 'Link',
            Rect: rect,
            Border: [0, 0, 0],
            A: {
              S: 'URI',
              URI: PDFString.of(new URL(detail).href.replaceAll('(', '%28').replaceAll(')', '%29')),
            },
          });
          page.node.addAnnot(out.context.register(link));
          page.drawText(label, { x: x + 18, y: y + 28, font, size, color: rgb(0.1, 0.24, 0.72) });
        } else if (key === 'Signature field') {
          const widget = out.context.obj({
            Type: 'Annot',
            Subtype: 'Widget',
            FT: 'Sig',
            F: 4,
            T: PDFString.of(label.replace(/[^a-zA-Z0-9 _-]/g, '_')),
            Rect: rect,
            P: page.ref,
          });
          const ref = out.context.register(widget);
          page.node.addAnnot(ref);
          out.catalog.set(PDFName.of('AcroForm'), out.context.obj({ Fields: [ref], SigFlags: 1 }));
          page.drawRectangle({
            x: x + 18,
            y: y + 18,
            width: 164,
            height: 36,
            borderColor: rgb(0.2, 0.3, 0.5),
            borderWidth: 0.6,
          });
        }
      }
    }
    const data = await out.save({ objectsPerTick: Infinity });
    const blob = new Blob([new Uint8Array(data)], { type: 'application/pdf' });
    if (
      (await (job.extras ? PDFDocument.load(data) : openStatic(blob))).getPageCount() !==
      group.length
    )
      throw new Error('Output verification failed.');
    return data;
  }
  if (job.mode === 'split' && (job.separate || job.partLengths)) {
    const lengths = job.separate ? pages.map(() => 1) : job.partLengths!;
    if (
      lengths.length > pages.length ||
      lengths.some((n) => !Number.isSafeInteger(n) || n < 1) ||
      lengths.reduce((sum, n) => sum + n, 0) !== pages.length
    )
      throw new Error('Choose valid split sizes for the selected pages.');
    if (lengths.length === 1)
      return new Blob([new Uint8Array(await build(pages))], { type: 'application/pdf' });
    const items: Record<string, Uint8Array> = {};
    let total = 0,
      offset = 0;
    for (const [i, length] of lengths.entries()) {
      const data = await build(pages.slice(offset, offset + length));
      offset += length;
      total += data.length;
      if (total > 60000000) throw new Error('Select fewer pages to keep the ZIP under 60 MB.');
      items[(job.separate ? 'page-' : 'part-') + String(i + 1).padStart(3, '0') + '.pdf'] = data;
    }
    const archive = zipSync(items, { level: 0 });
    if (archive.byteLength > 60000000)
      throw new Error('Select fewer pages to keep the ZIP under 60 MB.');
    return new Blob([new Uint8Array(archive)], { type: 'application/zip' });
  }
  return new Blob([new Uint8Array(await build(pages))], { type: 'application/pdf' });
}
