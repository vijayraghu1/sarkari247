import { preparePdf, writePages, openForm, openStatic } from '../core/pdf-edit';
import type { PdfJob } from '../core/pdf-pages';
import { wordDocument } from '../core/pdf-word';
import { unpackDocx } from '../core/docx';
import { fillForm, type FormJob } from '../core/pdf-form';
import { PDFDocument, rgb } from 'pdf-lib';
import { compose, type ComposeJob } from '../core/pdf-compose';

type Sample = 'merge' | 'split' | 'organize';
async function sampleDocument(images: boolean) {
  const doc = await PDFDocument.create();
  const cover = doc.addPage([400, 520]);
  const blue = rgb(0.11, 0.25, 0.69);
  cover.drawRectangle({ x: 0, y: 380, width: 400, height: 140, color: blue });
  cover.drawText('SARKARI247   /   SAMPLE PDF', { x: 32, y: 474, size: 12, color: rgb(1, 1, 1) });
  cover.drawText('Field notes', { x: 32, y: 414, size: 34, color: rgb(1, 1, 1) });
  cover.drawText(images ? '01   Text and graphics' : '01   Selectable text', {
    x: 32,
    y: 324,
    size: 22,
    color: blue,
  });
  cover.drawText(
    images ? 'Try PNG for sharp letters and lines.' : 'Try copying this line after compression.',
    { x: 32, y: 292, size: 15 },
  );
  cover.drawText('02   Scanned page', { x: 32, y: 218, size: 22, color: blue });
  cover.drawText('Compare the table and its small print.', { x: 32, y: 186, size: 15 });
  const canvas = new OffscreenCanvas(1600, 2080);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fcfaf4';
  ctx.fillRect(0, 0, 1600, 2080);
  ctx.scale(4, 4);
  ctx.fillStyle = '#163974';
  ctx.font = 'bold 25px sans-serif';
  ctx.fillText('Field observations', 28, 62);
  ctx.font = '13px sans-serif';
  ctx.fillText('Weekly rainfall in millimetres', 28, 90);
  ctx.fillRect(28, 117, 344, 32);
  ctx.fillStyle = '#fff';
  ctx.fillText('Station', 40, 138);
  ctx.fillText('Week 1          Week 2', 190, 138);
  const rows = [
    'Lake Road',
    'West Hill',
    'Orchard',
    'South Gate',
    'Old Town',
    'River Bend',
    'North Park',
    'East Ridge',
  ];
  rows.forEach((name, i) => {
    const y = 170 + i * 32;
    ctx.fillStyle = i % 2 ? '#e2ecfa' : '#fff';
    ctx.fillRect(28, y - 21, 344, 32);
    ctx.fillStyle = '#132b49';
    ctx.fillText(name, 40, y);
    ctx.fillText((7 + i * 1.7).toFixed(1), 190, y);
    ctx.fillText((12 + i * 1.3).toFixed(1), 286, y);
  });
  ctx.font = '10px sans-serif';
  ctx.fillText('Sample data  /  Readings rounded to the nearest 0.1 mm.', 28, 445);
  ctx.fillText('SARKARI247     /     SCAN                                          02', 28, 491);
  // Reproducible light paper grain makes the scan a realistic compression example.
  const grain = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let seed = 37;
  for (let i = 0; i < grain.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const shade = (seed >>> 28) - 8;
    for (let c = 0; c < 3; c++) grain.data[i + c] = grain.data[i + c]! + shade;
  }
  ctx.putImageData(grain, 0, 0);
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.96 });
  doc.addPage([400, 520]).drawImage(await doc.embedJpg(await blob.arrayBuffer()), {
    x: 0,
    y: 0,
    width: 400,
    height: 520,
  });
  return new File([new Uint8Array(await doc.save())], 'Field notes.pdf', {
    type: 'application/pdf',
  });
}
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
}: MessageEvent<
  | PdfJob
  | ComposeJob
  | FormJob
  | { sample: Sample | 'compressPdf' | 'pdfImages' | 'annotate' }
  | { highlight: File; marks: { page: number; box: number[] }[] }
  | { unpack: File }
  | { checkPdf: File }
>) => {
  try {
    if ('highlight' in data) {
      const doc = await openStatic(data.highlight);
      for (const mark of data.marks) {
        const [x = 0, y = 0, right = 0, top = 0] = mark.box;
        const annotation = doc.context.obj({
          Type: 'Annot',
          Subtype: 'Highlight',
          Rect: mark.box,
          QuadPoints: [x, top, right, top, x, y, right, y],
          C: [1, 0.85, 0],
          F: 4,
        });
        doc.getPage(mark.page).node.addAnnot(doc.context.register(annotation));
      }
      const bytes = new Uint8Array(await doc.save());
      globalThis.postMessage({ blob: new Blob([bytes], { type: 'application/pdf' }) });
      return;
    }
    if ('composeFile' in data) {
      globalThis.postMessage(await compose(data));
      return;
    }
    if ('sample' in data) {
      globalThis.postMessage({
        samples:
          data.sample === 'compressPdf' || data.sample === 'pdfImages' || data.sample === 'annotate'
            ? [await sampleDocument(data.sample !== 'compressPdf')]
            : data.sample !== 'merge'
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
