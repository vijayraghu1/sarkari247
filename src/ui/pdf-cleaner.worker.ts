import { cleanPdf, cleanerSample, type CleanOptions } from '../core/pdf-cleaner';
globalThis.onmessage = async ({
  data,
}: MessageEvent<{ source?: File; options?: CleanOptions }>) => {
  try {
    const source = data.source ?? (await cleanerSample());
    const result = await cleanPdf(source, data.options);
    globalThis.postMessage({ ...result, source });
  } catch (e) {
    const message = e instanceof Error ? e.message : '';
    globalThis.postMessage({
      error:
        /^(Choose |Use |Some selected|The copy|This PDF|Invalid PDF|Password-protected|Unsupported page|An image)/.test(
          message,
        )
          ? message
          : 'Could not read this PDF. Try a complete, unsigned file.',
    });
  }
};
