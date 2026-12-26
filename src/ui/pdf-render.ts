import { getDocument, GlobalWorkerOptions, AnnotationMode, OPS, Util } from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { zipSync } from 'fflate';
import { pngDensity, tiff } from '../core/pdf-render-raster';
import { setDensity } from '../core/print-size';
import { imageScale, imageName } from '../core/page-image';
import { revisedPages, type Sheet, type ScanWord } from '../core/pdf-pages';
GlobalWorkerOptions.workerSrc = worker;
// Only the form desk requests XFA. Return layout data, never install the
// document's attributes, links or event handlers in the browsing context.
export async function xfaLayouts(file: File, signal: AbortSignal) {
  const data = await file.arrayBuffer();
  signal.throwIfAborted();
  const task = getDocument({
    data,
    enableXfa: true,
    disableWorkerRendering: true,
    disableFontFace: true,
    useWasm: false,
    stopAtErrors: true,
  });
  const stop = () => void task.destroy();
  const timer = setTimeout(stop, 20000);
  signal.addEventListener('abort', stop, { once: true });
  try {
    const pdf = await task.promise;
    const pages: unknown[] = [];
    if (pdf.isPureXfa && pdf.numPages <= 300) {
      for (let i = 1; i <= pdf.numPages; i++) {
        signal.throwIfAborted();
        pages.push(await (await pdf.getPage(i)).getXfa());
      }
    }
    return pages;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', stop);
    await task.destroy();
  }
}
// Verify with a second implementation. Never offer a file that opens without a prompt.
export async function verifyProtected(
  blob: Blob,
  password: string,
  pages: number,
  signal: AbortSignal,
) {
  const data = await blob.arrayBuffer();
  signal.throwIfAborted();
  const task = getDocument({
    data,
    stopAtErrors: true,
    enableXfa: false,
    disableWorkerRendering: true,
    useWasm: false,
    disableFontFace: true,
  });
  let prompted = false;
  const stop = () => void task.destroy();
  const timer = setTimeout(stop, 45000);
  signal.addEventListener('abort', stop, { once: true });
  task.onPassword = (provide: (value: string | Error) => void, reason: number) => {
    if (prompted || reason !== 1) {
      provide(new Error('Password validation failed.'));
      return;
    }
    prompted = true;
    provide(password);
  };
  try {
    const pdf = await task.promise;
    if (!prompted || pdf.numPages !== pages) throw new Error('Invalid protected PDF.');
    await pdf.getPage(1);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', stop);
    await task.destroy();
  }
}
type Action =
  | 'scanCheck'
  | 'ocr'
  | 'scanEdit'
  | 'reader'
  | 'formPreview'
  | 'compare'
  | 'preview'
  | 'compressPdf'
  | 'pdfImages'
  | 'pdfText'
  | 'pdfWord';
export async function renderPdf(
  files: File[],
  pages: Sheet[],
  action: Action,
  signal: AbortSignal,
  update: (i: number) => void,
  quality = 0.76,
  format = 'jpeg',
  readScan?: (
    canvas: HTMLCanvasElement,
    i: number,
    width: number,
    height: number,
    words: ScanWord[],
  ) => Promise<void>,
  dpi = 144,
  edge = 0,
  sourcePages?: number[],
) {
  ({ files, pages } = revisedPages(files, pages));
  const images: {
    width: number;
    height: number;
    blob: Blob;
    preview?: Blob | undefined;
    pixelsWide: number;
    pixelsHigh: number;
    limited: boolean;
  }[] = [];
  const text: string[] = [];
  const scanIndices: number[] = [];
  let total = 0;
  for (const [n, file] of files.entries()) {
    const refs = pages.map((p, i) => ({ ...p, i })).filter((p) => p.file === n);
    if (!refs.length) continue;
    signal.throwIfAborted();
    const data = await file.arrayBuffer();
    signal.throwIfAborted();
    const task = getDocument({
      data,
      stopAtErrors: true,
      enableXfa: false,
      disableWorkerRendering: true,
      useWasm: false,
      disableFontFace: true,
      canvasMaxAreaInBytes: 32000000,
    });
    const stop = () => void task.destroy();
    signal.addEventListener('abort', stop, { once: true });
    try {
      const doc = await task.promise;
      for (const ref of refs) {
        signal.throwIfAborted();
        update(ref.i);
        const p = await doc.getPage(ref.index + 1);
        if (action === 'scanCheck') {
          const { fnArray } = await p.getOperatorList({ annotationMode: AnnotationMode.DISABLE });
          // Preserve unfamiliar drawing operations, OCR layers and vector content.
          const allowed: number[] = [
            OPS.save,
            OPS.restore,
            OPS.transform,
            OPS.dependency,
            OPS.paintImageXObject,
            OPS.paintInlineImageXObject,
          ];
          if (
            fnArray.every((op) => allowed.includes(op)) &&
            (fnArray.includes(OPS.paintImageXObject) ||
              fnArray.includes(OPS.paintInlineImageXObject))
          )
            scanIndices.push(ref.i);
        } else if (action === 'pdfText' || action === 'pdfWord') {
          const content = await p.getTextContent();
          text[ref.i] = content.items
            .map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : ''))
            .join('')
            .trim();
          total += text[ref.i]!.length;
          if (total > 3000000) throw new Error('Extract fewer pages at once.');
        } else {
          const rotation = (p.rotate + ref.turn + 360) % 360;
          const { width, height } = p.getViewport({ scale: 1, rotation });
          const max =
            action === 'reader' || action === 'formPreview'
              ? 2200
              : action === 'compare'
                ? 800
                : action === 'preview'
                  ? 180
                  : action === 'compressPdf'
                    ? 2400
                    : 2800;
          const output = action === 'pdfImages' ? imageScale(width, height, dpi, edge) : undefined;
          const scale =
            output?.scale ??
            Math.min(
              max / Math.max(width, height),
              action === 'ocr'
                ? 4
                : action === 'reader' || action === 'scanEdit'
                  ? 8
                  : action === 'compressPdf'
                    ? dpi / 72
                    : 2,
            );
          const viewport = p.getViewport({ scale, rotation });
          const canvas = document.createElement('canvas');
          const round = output?.limited ? Math.floor : Math.round;
          const pixelsWide = (canvas.width = Math.max(1, round(viewport.width)));
          const pixelsHigh = (canvas.height = Math.max(1, round(viewport.height)));
          await p.render({
            canvas,
            viewport,
            annotationMode:
              action === 'formPreview' ? AnnotationMode.ENABLE : AnnotationMode.DISABLE,
            background: 'white',
          }).promise;
          if (readScan) {
            const words: ScanWord[] = [];
            if (action === 'ocr') {
              const frame = p.getViewport({ scale: 1, rotation });
              for (const t of (await p.getTextContent()).items) {
                if (!('str' in t) || !t.str.trim()) continue;
                const [, , , , x, y] = Util.transform(frame.transform, t.transform);
                words.push({
                  text: t.str,
                  x: x / width,
                  y: (y - t.height) / height,
                  w: t.width / width,
                  h: t.height / height,
                });
              }
            }
            if (action === 'scanEdit') {
              const frame = p.getViewport({ scale: 1, rotation });
              // Text extraction joins neighbours into lines. Read positioned invisible words
              // individually when their matrices and glyph widths describe the complete layer.
              const { fnArray, argsArray } = await p.getOperatorList({
                annotationMode: AnnotationMode.DISABLE,
              });
              const runs = new Map<string, ScanWord[]>();
              let state = { matrix: frame.transform, mode: 0, font: '', size: 0 };
              const stack: (typeof state)[] = [];
              let matrix: number[] | undefined;
              for (const [i, op] of fnArray.entries()) {
                const args = argsArray[i];
                if (op === OPS.save) stack.push({ ...state });
                else if (op === OPS.restore) state = stack.pop() ?? state;
                else if (op === OPS.transform) state.matrix = Util.transform(state.matrix, args);
                else if (op === OPS.setFont) {
                  state.font = args[0];
                  state.size = Math.abs(args[1]);
                } else if (op === OPS.setTextRenderingMode) state.mode = args[0];
                else if (op === OPS.setTextMatrix)
                  matrix = Util.transform(state.matrix, args.length === 1 ? args[0] : args);
                else if (op === OPS.showText && matrix && state.mode === 3) {
                  const [a, b, , d, x, y] = matrix;
                  matrix = undefined;
                  if (
                    !a ||
                    !d ||
                    a <= 0 ||
                    d >= 0 ||
                    Math.abs(b!) > a * 0.05 ||
                    x === undefined ||
                    y === undefined
                  )
                    continue;
                  const glyphs = args[0] as { width: number; unicode: string }[];
                  if (
                    !glyphs.every(
                      (g) => g && typeof g.unicode === 'string' && Number.isFinite(g.width),
                    )
                  )
                    continue;
                  const text = glyphs
                    .map((g) => g.unicode)
                    .join('')
                    .trim();
                  const w =
                      (a * state.size * glyphs.reduce((n, g) => n + g.width, 0)) / 1000 / width,
                    h = (-d * state.size) / height;
                  const top = y / height - 0.9 * h;
                  if (!text || !(w > 0 && h > 0) || x < 0 || x >= width || top < -0.01 || top >= 1)
                    continue;
                  if (!runs.has(state.font)) runs.set(state.font, []);
                  runs.get(state.font)!.push({
                    text,
                    x: x / width,
                    y: Math.max(0, top),
                    w: Math.min(w, 1 - x / width),
                    h: Math.min(h, 1 - top),
                  });
                }
              }
              const items = (await p.getTextContent({ disableNormalization: true })).items;
              const normalize = (s: string) => s.replace(/\s+/g, '');
              const byFont = new Map<string, string[]>();
              for (const item of items) {
                if (!('str' in item) || !runs.has(item.fontName)) continue;
                if (!byFont.has(item.fontName)) byFont.set(item.fontName, []);
                byFont.get(item.fontName)!.push(item.str);
              }
              for (const [font, areas] of runs) {
                const complete = byFont.get(font)?.join('') ?? '';
                if (normalize(complete) !== normalize(areas.map((a) => a.text).join('')))
                  runs.delete(font);
              }
              const added = new Set<string>();
              for (const t of items) {
                if (!('str' in t) || !t.str.trim() || !t.width || !t.height) continue;
                const areas = runs.get(t.fontName);
                if (areas) {
                  if (!added.has(t.fontName)) for (const area of areas) words.push(area);
                  added.add(t.fontName);
                  continue;
                }
                const [a, b, , , x, y] = Util.transform(frame.transform, t.transform);
                if (a <= 0 || Math.abs(b) > 0.05 * Math.abs(a)) continue;
                const top = (y - t.height * 0.9) / height;
                if (x < -0.1 || x >= width || top < -0.01 || top >= 1) continue;
                words.push({
                  text: t.str.trim(),
                  x: Math.max(0, x / width),
                  y: Math.max(0, top),
                  w: Math.min(t.width, width - x) / width,
                  h: Math.min(t.height / height, 1 - top),
                });
              }
            }
            await readScan(canvas, ref.i, width, height, words);
            p.cleanup();
            continue;
          }
          const tif = !!output && format === 'tiff',
            avif = !!output && format === 'avif';
          let blob = await new Promise<Blob>((resolve, reject) =>
            canvas.toBlob(
              (b) => (b ? resolve(b) : reject(new Error('Cannot encode this page.'))),
              action === 'compare' || tif || avif ? 'image/png' : 'image/' + format,
              quality,
            ),
          );
          const preview = tif ? blob : undefined;
          if (output) {
            const density = Math.max(1, Math.min(1200, Math.round(scale * 72)));
            if (avif)
              blob = await (
                await import('./import-image')
              ).decode(new File([blob], 'input.png'), signal, true);
            else if (tif) blob = tiff(canvas, density);
            else if (!edge && format === 'png') blob = await pngDensity(blob, density);
            else if (!edge && format === 'jpeg') blob = await setDensity(blob, density);
          }
          canvas.width = canvas.height = 0;
          if (action === 'pdfImages' && blob.type !== 'image/' + format)
            throw new Error('This browser cannot save that format. Choose JPG or PNG.');
          total += blob.size;
          if (total > 50000000) throw new Error('Image output exceeds 50 MB. Choose fewer pages.');
          images[ref.i] = {
            width,
            height,
            blob,
            preview,
            pixelsWide,
            pixelsHigh,
            limited: output?.limited ?? false,
          };
        }
        p.cleanup();
      }
    } finally {
      signal.removeEventListener('abort', stop);
      await task.destroy();
    }
  }
  signal.throwIfAborted();
  if (action === 'pdfWord') return { pageText: text, images };
  if (action === 'pdfText') {
    if (!text.some(Boolean)) throw new Error('No selectable text found. Scanned images need OCR.');
    return { blob: new Blob([text.join('\n\n')], { type: 'text/plain' }), images };
  }
  if (action === 'pdfImages') {
    if (images.length === 1) return { blob: images[0]!.blob, images };
    const items: Record<string, Uint8Array> = {};
    for (const [i, image] of images.entries()) {
      signal.throwIfAborted();
      items[imageName(sourcePages?.[i] ?? i, format)] = new Uint8Array(
        await image.blob.arrayBuffer(),
      );
    }
    signal.throwIfAborted();
    const archive = zipSync(items, { level: 0 });
    if (archive.byteLength > 50000000) throw new Error('ZIP exceeds 50 MB. Choose fewer pages.');
    return {
      blob: new Blob([new Uint8Array(archive)], { type: 'application/zip' }),
      images,
    };
  }
  return { images, scanIndices };
}
