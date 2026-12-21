import { preparePdf, writePages, openForm } from '../core/pdf-edit';
import type { PdfJob } from '../core/pdf-pages';
import { wordDocument } from '../core/pdf-word';
import { unpackDocx } from '../core/docx';
import { fillForm, type FormJob } from '../core/pdf-form';
import { PDFDocument, rgb } from 'pdf-lib';

type Sample = 'merge' | 'split' | 'organize';
async function sampleScan(back: boolean, mode: Sample = 'merge') {
  const split = mode === 'split',
    organize = mode === 'organize';
  const doc = await PDFDocument.create();
  const ink = back ? rgb(0.03, 0.39, 0.36) : rgb(0.12, 0.27, 0.76);
  for (const n of organize
    ? [1, 4, 3, 2, 5, 6]
    : split
      ? [1, 2, 3, 4, 5, 6, 7]
      : back
        ? [6, 4, 2]
        : [1, 3, 5]) {
    const page = doc.addPage([360, 480]);
    page.drawRectangle({ x: 0, y: 320, width: 360, height: 160, color: ink });
    page.drawText('SARKARI247    /    SAMPLE SCAN', {
      x: 28,
      y: 438,
      size: 12,
      color: rgb(1, 1, 1),
    });
    page.drawText(
      organize ? 'Page organizer' : split ? 'Split & extract' : back ? 'Back sides' : 'Front sides',
      {
        x: 28,
        y: 355,
        size: 38,
        color: rgb(1, 1, 1),
      },
    );
    page.drawText('0' + n, { x: 28, y: 150, size: 120, color: ink });
    page.drawText(
      organize
        ? 'Page ' + n + ' of 6'
        : split
          ? 'Page ' + n + ' of 7'
          : 'Sheet ' + Math.ceil(n / 2) + ' of 3',
      {
        x: 32,
        y: 105,
        size: 20,
        color: ink,
      },
    );
    page.drawText(
      organize
        ? 'Put these pages in order from 01 to 06.'
        : split
          ? 'Try splitting every 3 pages.'
          : 'Read the merged pages from 01 to 06.',
      {
        x: 32,
        y: 40,
        size: 14,
      },
    );
  }
  return new File(
    [new Uint8Array(await doc.save())],
    organize
      ? 'Reverse pages 2-4.pdf'
      : split
        ? 'Seven pages.pdf'
        : back
          ? 'Backs (reversed).pdf'
          : 'Fronts.pdf',
    { type: 'application/pdf' },
  );
}
globalThis.onmessage = async ({
  data,
}: MessageEvent<PdfJob | FormJob | { sample: Sample } | { unpack: File } | { checkPdf: File }>) => {
  try {
    if ('sample' in data) {
      globalThis.postMessage({
        samples:
          data.sample !== 'merge'
            ? [await sampleScan(false, data.sample)]
            : [await sampleScan(false), await sampleScan(true)],
      });
      return;
    }
    if ('checkPdf' in data) {
      const doc = await openForm(data.checkPdf);
      globalThis.postMessage({ count: doc.getPageCount() });
      return;
    }
    if ('formFile' in data) {
      globalThis.postMessage(await fillForm(data));
      return;
    }
    if ('unpack' in data) {
      const parts = unpackDocx(new Uint8Array(await data.unpack.arrayBuffer()));
      globalThis.postMessage({ parts });
      return;
    }
    if (data.mode === 'pdfWord' && data.word) {
      const { pages, lines, breaks } = data.word;
      globalThis.postMessage({ blob: wordDocument(pages, lines, breaks) });
    } else if (data.pages.length) globalThis.postMessage({ blob: await writePages(data) });
    else globalThis.postMessage(await preparePdf(data.files[0]!));
  } catch (e) {
    const message = e instanceof Error ? e.message : '';
    globalThis.postMessage({
      error:
        /^(Use |Choose |This PDF|Unsupported page|Password-protected|Select fewer|Output verification)/.test(
          message,
        )
          ? message
          : 'unpack' in data
            ? 'Cannot read this DOCX. Use an intact copy without password protection.'
            : 'Cannot read this PDF. Use an intact, unprotected static document.',
    });
  }
};
