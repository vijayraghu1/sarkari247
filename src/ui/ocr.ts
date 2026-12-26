import type { Sheet, ScanWord } from '../core/pdf-pages';
import { renderPdf } from './pdf-render';
export function reviewMessage(uncertain: number[], selected: number[]) {
  return uncertain.length
    ? 'Check for missing or unclear text on pages ' +
        uncertain.map((i) => selected[i]! + 1).join(', ') +
        '.'
    : 'Check the recognized text against the original.';
}
export const layerWarning = 'Search layer unavailable. Try fewer pages or download the text.';
export const layerNote = ' · TXT corrections do not change this PDF.';
export async function recognize(
  files: File[],
  pages: Sheet[],
  language: string,
  signal: AbortSignal,
  note: (message: string) => void,
  table = false,
  wordOutput = false,
) {
  signal.throwIfAborted();
  if (!/^(?:hin\+eng|[a-z]{3}(?:_[a-z]{3,4})?)$/.test(language))
    throw new Error('Choose an OCR language.');
  note('Loading OCR on this device…');
  const worker = new Worker(new URL('./ocr.worker.ts', import.meta.url), { type: 'module' });
  const failure =
    'Could not run OCR. Check your connection for the initial download or try fewer pages.';
  let failed = false;
  worker.onerror = () => {
    failed = true;
  };
  function ask(data: unknown, transfer: Transferable[] = []) {
    signal.throwIfAborted();
    return new Promise<{ text: string; score: number; words: ScanWord[] }>((resolve, reject) => {
      if (failed) return reject(new Error(failure));
      const done = () => {
        clearTimeout(timer);
        signal.removeEventListener('abort', stop);
      };
      const stop = () => {
        done();
        reject(new Error(failure));
      };
      const timer = setTimeout(stop, 120000);
      signal.addEventListener('abort', stop, { once: true });
      worker.onerror = stop;
      worker.onmessage = (e) => {
        done();
        if (e.data.error) reject(new Error(failure));
        else resolve(e.data);
      };
      worker.postMessage(data, transfer);
    });
  }
  const positions: ScanWord[][] = [];
  const results: string[] = [],
    scores: number[] = [];
  let existingText = false;
  let count = 0,
    total = 0;
  try {
    const models = await Promise.all(
      language.split('+').map(async (name) => ({
        name,
        data:
          name === 'eng'
            ? (await import('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url&inline'))
                .default
            : name === 'hin'
              ? (
                  await import('@tesseract.js-data/hin/4.0.0_best_int/hin.traineddata.gz?url&inline')
                ).default
              : (await import(/* @vite-ignore */ '/ocr-data/' + name + '-874164186573.js')).default,
      })),
    ).catch(() => {
      throw new Error(
        'Could not load the selected OCR language. Connect to the internet for extra languages and retry.',
      );
    });
    await ask({ models, table });
    await renderPdf(
      files,
      pages,
      'ocr',
      signal,
      () => note('Recognizing page ' + ++count + ' of ' + pages.length + '…'),
      1,
      'png',
      async (canvas, i, _w, _h, existing) => {
        const { width, height } = canvas;
        const rgba = canvas.getContext('2d')!.getImageData(0, 0, width, height).data;
        const pixels = new Uint8Array(width * height);
        for (let j = 0; j < pixels.length; j++)
          pixels[j] = (77 * rgba[j * 4]! + 150 * rgba[j * 4 + 1]! + 29 * rgba[j * 4 + 2]!) >> 8;

        if (table) (await import('../core/pdf-tables')).removeGrid(pixels, width, height);
        const primary = await ask({ pixels, width, height }, [pixels.buffer]);
        let { text } = primary;
        const { score, words } = primary;
        let disagreement = false;
        if (
          wordOutput &&
          language === 'eng' &&
          height > 1200 &&
          (text.match(/\d+[.,]\d+/g)?.length ?? 0) > 2
        ) {
          const small = document.createElement('canvas');
          const alternate = await renderPdf(files, [pages[i]!], 'compare', signal, () => {});
          const bitmap = await createImageBitmap(alternate.images[0]!.blob);
          small.width = bitmap.width;
          small.height = bitmap.height;
          const ctx = small.getContext('2d')!;
          ctx.drawImage(bitmap, 0, 0);
          bitmap.close();
          const bytes = ctx.getImageData(0, 0, small.width, small.height).data;
          const reduced = new Uint8Array(small.width * small.height);
          for (let k = 0; k < reduced.length; k++) reduced[k] = bytes[4 * k + 1]!;
          const second = await ask({ pixels: reduced, width: small.width, height: small.height }, [
            reduced.buffer,
          ]);
          const { reviewDecimals } = await import('./pdf-render-review');
          text = reviewDecimals(text, second.text);
          disagreement = text !== second.text;
          small.width = small.height = 0;
        }
        canvas.width = canvas.height = 0;
        if ((total += text.length) > 3000000) throw new Error('Extract fewer pages at once.');
        // Keep the source text layer. Add OCR only outside its text boxes.
        if (existing.length) existingText = true;
        positions[i] = existing.length
          ? words.filter(
              (word) =>
                !existing.some((t) => {
                  const x = word.x + word.w / 2,
                    y = word.y + word.h / 2;
                  return (
                    x >= t.x - 0.003 &&
                    x <= t.x + t.w + 0.003 &&
                    y >= t.y - 0.005 &&
                    y <= t.y + t.h + 0.005
                  );
                }),
            )
          : words;
        results[i] = text;
        scores[i] = disagreement ? 0 : score;
      },
    );
    if (!results.some(Boolean))
      throw new Error('No printed text found. Check page rotation, scan quality and language.');
    return {
      existingText,
      positions,
      pageText: results,
      text: results.join('\n\n'),
      uncertain: scores.flatMap((score, i) => (!results[i] || score < 70 ? [i] : [])),
    };
  } finally {
    worker.terminate();
  }
}
