import { PDFDocument, degrees } from 'pdf-lib';
import { searchLayer } from '../core/pdf-ocr';
import type { ScanWord } from '../core/pdf-pages';

type ScanJob = { image: Blob; width: number; height: number; turn: number; words: ScanWord[] };
globalThis.onmessage = async ({ data }: MessageEvent<ScanJob>) => {
  try {
    const { image, width, height, words, turn } = data;
    const doc = await PDFDocument.create();
    const page = doc.addPage([width, height]);
    page.drawImage(await doc.embedPng(await image.arrayBuffer()), { width, height });
    if (words.length) searchLayer(doc, [words])(page, 0);
    // Pixels and text are already in display orientation. The organizer reapplies its turn on export.
    page.setRotation(degrees((360 - turn) % 360));
    const file = new File([new Uint8Array(await doc.save())], 'Corrected scan.pdf', {
      type: 'application/pdf',
    });
    globalThis.postMessage(file);
  } catch {
    globalThis.postMessage(null);
  }
};
