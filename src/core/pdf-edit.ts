import {
  PDFDocument,
  PDFDict,
  PDFStream,
  PDFArray,
  PDFName,
  PDFRef,
  PDFObject,
  PDFNumber,
  EncryptedPDFError,
  degrees,
  rgb,
  StandardFonts,
} from 'pdf-lib';
import { zipSync } from 'fflate';
import type { PdfJob, Sheet } from './pdf-pages';
const unsupported =
  'Use a static PDF without links, comments, forms, scripts, attachments or signatures.';
const blocked = new Set(
  'OpenAction AA JS JavaScript AcroForm XFA EmbeddedFiles EmbeddedFile Filespec Launch RichMedia Movie Sound Screen SubmitForm ImportData GoToR GoToE URI Sig ByteRange Encrypt AF Collection 3D Rendition Action FileAttachment Annot Widget'.split(
    ' ',
  ),
);
function inspect(doc: PDFDocument) {
  const seen = new Set<PDFObject>();
  function walk(item: PDFObject, depth: number) {
    if (depth > 80 || seen.size > 250000) throw new Error('This PDF is too complex.');
    if (item instanceof PDFRef || seen.has(item)) return;
    seen.add(item);
    if (item instanceof PDFName && blocked.has(item.decodeText())) throw new Error(unsupported);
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
        if (blocked.has(name)) throw new Error(unsupported);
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
  if (count < 1 || count > 100 || doc.getPages().length !== count)
    throw new Error('Use a PDF with 1 to 100 pages.');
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
export async function openStatic(file: Blob) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const decoder = new TextDecoder('latin1');
  if (
    !decoder.decode(bytes.subarray(0, 8)).startsWith('%PDF-') ||
    !decoder.decode(bytes.slice(-1024)).includes('%%EOF')
  )
    throw new Error('Choose a complete PDF file.');
  const doc = await PDFDocument.load(bytes, {
    updateMetadata: false,
    throwOnInvalidObject: true,
  }).catch((error) => {
    if (error instanceof EncryptedPDFError)
      throw new Error('Password-protected PDFs are not supported.');
    throw error;
  });
  inspect(doc);
  return doc;
}
export async function writePages(job: PdfJob) {
  const { files, pages, images } = job;
  if (!pages.length || pages.length > 100) throw new Error('Choose 1 to 100 pages.');
  const sources: PDFDocument[] = [];
  if (!images) for (const file of files) sources.push(await openStatic(file));
  async function build(group: Sheet[]) {
    const out = await PDFDocument.create();
    const font = job.mode === 'stamp' ? await out.embedFont(StandardFonts.HelveticaBold) : null;
    if (images) {
      for (const image of images) {
        const page = out.addPage([image.width, image.height]);
        page.drawImage(await out.embedJpg(await image.blob.arrayBuffer()), {
          x: 0,
          y: 0,
          width: image.width,
          height: image.height,
        });
      }
    } else {
      const positions = new Map<Sheet, import('pdf-lib').PDFPage>();
      for (const [n, source] of sources.entries()) {
        const refs = group.filter((p) => p.file === n);
        const copied = await out.copyPages(
          source,
          refs.map((p) => p.index),
        );
        refs.forEach((ref, i) => positions.set(ref, copied[i]!));
      }
      for (const [i, ref] of group.entries()) {
        const page = out.addPage(positions.get(ref)!);
        page.setRotation(degrees((page.getRotation().angle + ref.turn + 360) % 360));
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
          if (job.mark)
            draw(
              job.mark,
              Math.min(h * 0.12, (w * 0.8) / font.widthOfTextAtSize(job.mark, 1)),
              h * 0.48,
              0.3,
            );
          if (job.numbers)
            draw(i + 1 + ' / ' + group.length, Math.min(11, w / 10, h / 16), h * 0.03, 1);
        }
      }
    }
    const data = await out.save();
    const blob = new Blob([new Uint8Array(data)], { type: 'application/pdf' });
    if ((await openStatic(blob)).getPageCount() !== group.length)
      throw new Error('Output verification failed.');
    return data;
  }
  if (job.mode === 'split' && job.separate && pages.length > 1) {
    const items: Record<string, Uint8Array> = {};
    let total = 0;
    for (const [i, page] of pages.entries()) {
      const data = await build([page]);
      total += data.length;
      if (total > 60000000) throw new Error('Select fewer pages to keep the ZIP under 60 MB.');
      items['page-' + String(i + 1).padStart(3, '0') + '.pdf'] = data;
    }
    return new Blob([new Uint8Array(zipSync(items, { level: 0 }))], { type: 'application/zip' });
  }
  return new Blob([new Uint8Array(await build(pages))], { type: 'application/pdf' });
}
