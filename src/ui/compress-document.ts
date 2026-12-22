import { fitScans, targetBytes } from '../core/pdf-compression';
import type { PdfJob } from '../core/pdf-pages';
import { fileSize } from './logic';

export async function compressDocument(
  request: PdfJob,
  signal: AbortSignal,
  write: (job: PdfJob, signal: AbortSignal) => Promise<{ blob: Blob }>,
  unchanged: boolean,
  detached: boolean,
  note: (text: string) => void,
) {
  const field = (id: string) => document.getElementById('pages-' + id) as HTMLInputElement;
  const mode = field('policy').value;
  const target = field('target');
  if (!target.validity.valid) throw new Error('Enter a valid size or leave the target blank.');
  const goal = targetBytes(target.value, field('unit').value);
  const protect = field('protect').checked;
  const { files, pages } = request;
  const total = files.reduce((sum, file) => sum + file.size, 0);
  const first = files[0]!;
  let best = (await write(request, signal)).blob;
  let method = 'Kept page content';
  let preview = 0;
  if (unchanged && first.size <= best.size) {
    best = first.slice(0, first.size, 'application/pdf');
    method = detached ? 'Kept pages-only copy' : 'Kept original';
  }
  let detail = 'No pages converted to JPEG.';
  if (goal && best.size <= goal) detail = 'Within the limit without converting pages to images.';
  else if (mode !== 'keep') {
    try {
      const engine = await import('./pdf-render');
      signal.throwIfAborted();
      const indices =
        mode === 'scan'
          ? pages.map((_, i) => i)
          : (
              await engine.renderPdf(files, pages, 'scanCheck', signal, (i) =>
                note('Checking page ' + (i + 1) + ' of ' + pages.length + '…'),
              )
            ).scanIndices!.sort((a, b) => a - b);
      if (!indices.length) detail = 'No image-only pages found. Text and graphics were kept.';
      else {
        const scans = indices.map((i) => pages[i]!);
        let pass = 0;
        const result = await fitScans(
          best,
          goal,
          { quality: Number(field('quality').value), dpi: Number(field('dpi').value) },
          protect,
          indices.length,
          async ({ quality, dpi }) => {
            signal.throwIfAborted();
            pass++;
            const { images } = await engine.renderPdf(
              files,
              scans,
              'compressPdf',
              signal,
              (i) =>
                note(
                  'Pass ' +
                    pass +
                    ' · Encoding page ' +
                    (indices[i]! + 1) +
                    ' of ' +
                    pages.length +
                    '…',
                ),
              quality,
              'jpeg',
              undefined,
              dpi,
            );
            signal.throwIfAborted();
            const job =
              indices.length === pages.length
                ? { ...request, images }
                : { ...request, scanPages: new Map(indices.map((p, i) => [p, images[i]!])) };
            return (await write(job, signal)).blob;
          },
        );
        if (result.used) {
          best = result.blob;
          preview = indices[0]!;
          method =
            mode === 'scan'
              ? 'Flattened · no selectable text'
              : indices.length === pages.length
                ? 'Compressed scans'
                : 'Kept text and graphics';
          detail =
            indices.length +
            ' of ' +
            pages.length +
            ' pages encoded as JPEG · ' +
            Math.round(result.used.quality * 100) +
            '% quality · up to ' +
            result.used.dpi +
            ' DPI.';
        } else detail = 'JPEG compression did not make this PDF smaller.';
        if (goal && goal < best.size && protect)
          detail += ' Turn off Protect scan detail to try lower settings.';
      }
    } catch {
      signal.throwIfAborted();
      detail = 'Scan compression unavailable. Page content was kept.';
    }
  }
  signal.throwIfAborted();
  const delta = total - best.size;
  const show = (id: string, text: string) => {
    document.getElementById('pdf-' + id)!.textContent = text;
  };
  show('input-size', fileSize(total));
  show('output-size', fileSize(best.size));
  show(
    'delta',
    delta > 0
      ? 'Saved ' + fileSize(delta) + ' (' + ((100 * delta) / total).toFixed(1) + '%)'
      : 'No size saving',
  );
  show('method', detail);
  document.getElementById('pdf-savings')!.hidden = false;
  return {
    blob: best,
    preview,
    over: goal > 0 && best.size > goal,
    summary:
      method +
      (goal
        ? best.size <= goal
          ? ' · Target met'
          : ' · Above target by ' + fileSize(best.size - goal)
        : ''),
  };
}
