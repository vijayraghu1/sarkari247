import { preparePdf, writePages, openForm } from '../core/pdf-edit';
import type { PdfJob } from '../core/pdf-pages';
import { wordDocument } from '../core/pdf-word';
import { unpackDocx } from '../core/docx';
import { fillForm, type FormJob } from '../core/pdf-form';
globalThis.onmessage = async ({
  data,
}: MessageEvent<PdfJob | FormJob | { unpack: File } | { checkPdf: File }>) => {
  try {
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
