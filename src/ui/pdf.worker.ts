import { openStatic, writePages } from '../core/pdf-edit';
import type { PdfJob } from '../core/pdf-pages';
globalThis.onmessage = async ({ data }: MessageEvent<PdfJob>) => {
  try {
    if (data.pages.length) globalThis.postMessage({ blob: await writePages(data) });
    else {
      const counts = [];
      for (const file of data.files) counts.push((await openStatic(file)).getPageCount());
      globalThis.postMessage({ counts });
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : '';
    globalThis.postMessage({
      error:
        /^(Use |Choose |This PDF|Unsupported page|Password-protected|Select fewer|Output verification)/.test(
          message,
        )
          ? message
          : 'Cannot read this PDF. Use an intact, unprotected static document.',
    });
  }
};
