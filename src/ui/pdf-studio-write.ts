import type { Sheet } from '../core/pdf-pages';

// The PDF writer is only needed for a PDF download.
export function write(file: File, pages: Sheet[], signal: AbortSignal) {
  return new Promise<File>((resolve, reject) => {
    const worker = new Worker(new URL('./pdf.worker.ts', import.meta.url), { type: 'module' });
    const timer = window.setTimeout(() => finish(), 60000);
    const abort = () => finish();
    function finish(blob?: Blob) {
      worker.terminate();
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      if (!blob || signal.aborted) {
        reject(new Error('Export failed'));
        return;
      }
      resolve(new File([blob], file.name, { type: 'application/pdf' }));
    }
    if (signal.aborted) return abort();
    signal.addEventListener('abort', abort, { once: true });
    worker.onmessage = (e) => finish(e.data.blob);
    worker.onerror = abort;
    worker.postMessage({
      mode: 'annotate',
      files: [file],
      pages,
      separate: false,
      numbers: false,
      mark: '',
    });
  });
}
export function download(file: File, suffix: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name.replace(/\.pdf$/i, '') + suffix + '.pdf';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
