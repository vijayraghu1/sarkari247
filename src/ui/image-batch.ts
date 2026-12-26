import { offerResult } from './results';
import { prepareImage } from './import-image';
import { runImage } from './image-job';
import type { Options, Size } from '../core/image';
import { problem } from '../core/errors';
import { fileSize } from './logic';
export function imageBatch(
  settings: () => { output?: string; params: Options; target?: Size | undefined; min: number },
) {
  const el = (id: string) => document.getElementById('batch-' + id)!;
  const output = el('link') as HTMLAnchorElement;
  const picker = el('picker') as HTMLInputElement;
  let controller: AbortController | undefined;
  function reset() {
    controller?.abort();
    controller = undefined;
    if (output.hasAttribute('href')) URL.revokeObjectURL(output.href);
    output.removeAttribute('href');
    output.hidden = true;
    offerResult(output);
    el('status').textContent = '';
    el('cancel').hidden = true;
    el('pick').hidden = false;
    picker.value = '';
  }
  el('cancel').onclick = reset;
  el('pick').onclick = () => picker.click();
  picker.onchange = async () => {
    const files = Array.from(picker.files ?? []);
    reset();
    if (!files.length) return;
    const status = el('status');
    if (files.length > 12 || files.reduce((s, f) => s + f.size, 0) > 36000000) {
      status.textContent = 'Choose up to 12 images totalling at most 36 MB.';
      return;
    }
    controller = new AbortController();
    const { signal } = controller;
    el('cancel').hidden = false;
    el('pick').hidden = true;
    try {
      const { params, target, min, output: format } = settings();
      const items: Record<string, Uint8Array> = {};
      const failed: string[] = [];
      let total = 0;
      for (const [i, file] of files.entries()) {
        signal.throwIfAborted();
        status.textContent = 'Processing ' + (i + 1) + ' of ' + files.length + '…';
        try {
          const { file: source } = await prepareImage(file, signal, () => {});
          signal.throwIfAborted();
          let { blob } = await runImage(source, params, signal, target);
          if (format === 'image/avif' || format === 'image/tiff')
            blob = await (
              await import('./import-image')
            ).decode(
              new File([blob], 'input.png'),
              signal,
              format === 'image/avif' ? true : 'tiff',
            );
          if (blob.size < min) {
            failed.push(file.name + ' (below minimum)');
            continue;
          }
          if (total + blob.size > 36000000) {
            failed.push(file.name + ' (ZIP limit)');
            continue;
          }
          total += blob.size;
          const extension = blob.type === 'image/jpeg' ? 'jpg' : blob.type.slice(6);
          items['image-' + (i + 1) + '.' + extension] = new Uint8Array(await blob.arrayBuffer());
        } catch (error) {
          signal.throwIfAborted();
          failed.push(file.name + ' (' + problem(error) + ')');
        }
      }
      signal.throwIfAborted();
      if (total) {
        const { zipSync } = await import('fflate');
        signal.throwIfAborted();
        const zip = new Blob([new Uint8Array(zipSync(items, { level: 0 }))], {
          type: 'application/zip',
        });
        output.href = URL.createObjectURL(zip);
        offerResult(output, zip);
        output.textContent = 'Download ZIP · ' + fileSize(zip.size);
        output.hidden = false;
      }
      status.textContent =
        Object.keys(items).length +
        ' of ' +
        files.length +
        ' ready.' +
        (failed.length ? ' Skipped ' + failed.join(', ') : '');
    } catch (error) {
      if (!signal.aborted) status.textContent = problem(error);
    } finally {
      if (!signal.aborted) {
        el('cancel').hidden = true;
        el('pick').hidden = false;
      }
    }
  };
  return reset;
}
