import { fileSize } from './logic';
import { renderPdf } from './pdf-render';
import { runPdfTask } from './pdf-desk';
import { offerResult } from './results';
import type { PdfJob } from '../core/pdf-pages';
const field = (id: string) => document.getElementById('pages-' + id) as HTMLInputElement;
// Only use the alternate reading for two decimal columns sharing an exact row label.
export function reviewDecimals(first: string, second: string) {
  const rows = new Map<string, string>();
  for (const line of second.split('\n')) {
    const match = line.match(/^([^\d\n]{1,80}?)\s+(\d+\.\d+)\s+(\d+\.\d+)$/);
    if (match) rows.set(match[1]!, rows.has(match[1]!) ? '' : line);
  }
  return first
    .split('\n')
    .map((line) => {
      const m = line.match(/^([^\d\n]{1,80}?)\s+([\d .]{3,40})$/);
      if (!m || /^\d+\.\d+\s+\d+\.\d+$/.test(m[2]!)) return line;
      const other = rows.get(m[1]!);
      if (!other) return line;
      const alternate = other.slice(m[1]!.length).trim().split(/\s+/);
      const cells = m[2]!.split(/\s+/);
      if (
        cells.length === 3 &&
        cells[2]!.includes('.') &&
        !cells[0]!.includes('.') &&
        !cells[1]!.includes('.')
      )
        cells.splice(0, 2, cells[0] + ' ' + cells[1]);
      if (cells.length !== 2) return line;
      return (
        m[1] +
        ' ' +
        cells
          .map((cell, i) =>
            !cell.includes('.') && cell.replace(/ /g, '') === alternate[i]!.replace('.', '')
              ? alternate[i]
              : cell,
          )
          .join(' ')
      );
    })
    .join('\n');
}
export async function convert(
  request: PdfJob,
  selected: number[],
  signal: AbortSignal,
  note: (s: string, b?: boolean) => void,
) {
  const { files } = request;

  const source = field('word-source').value;
  let pageText: string[];
  let review: number[];
  if (source === 'text') {
    const result = await renderPdf(files, request.pages, 'pdfWord', signal, (i) =>
      note('Reading page ' + (selected[i]! + 1) + '…'),
    );
    if (!result.pageText) throw new Error('Could not extract text.');
    pageText = result.pageText;
    review = pageText.flatMap((text, i) => (text.trim() ? [] : [i]));
  } else {
    const { recognize } = await import('./ocr');
    const result = await recognize(files, request.pages, source, signal, note, false, true);
    pageText = result.pageText;
    review = result.uncertain;
  }
  signal.throwIfAborted();
  request.word = {
    pages: pageText,
    lines: field('word-format').value === 'lines',
    breaks: field('word-breaks').checked,
  };
  note('Creating editable Word document…');
  const labels =
    review
      .slice(0, 10)
      .map((i) => selected[i]! + 1)
      .join(', ') + (review.length > 10 ? '…' : '');
  const summary =
    selected.length +
    (selected.length === 1 ? ' page processed' : ' pages processed') +
    ' · ' +
    (review.length
      ? source === 'text'
        ? 'No text on pages ' + labels + '. Try OCR for scans.'
        : 'Check OCR and decimal values on pages ' + labels + '.'
      : source === 'text'
        ? 'Review the reading order in Word.'
        : 'Check the recognized text in Word.');

  const blob = (await runPdfTask(request, signal)).blob;
  signal.throwIfAborted();
  const box = field('proof'),
    img = document.getElementById('proof-img') as HTMLImageElement,
    select = document.getElementById('proof-page') as HTMLSelectElement,
    input = document.getElementById('proof-input') as HTMLTextAreaElement,
    save = document.getElementById('proof-apply') as HTMLButtonElement,
    link = document.getElementById('pages-download') as HTMLAnchorElement;
  let active = 0,
    job = new AbortController(),
    url = '';
  function clear() {
    job.abort();
    box.hidden = true;
    input.value = '';
    img.removeAttribute('src');
    URL.revokeObjectURL(url);
    save.onclick = input.oninput = select.onchange = null;
  }
  select.replaceChildren(...selected.map((n, i) => new Option('Page ' + (n + 1), String(i))));
  async function show() {
    job.abort();
    job = new AbortController();
    const token = job.signal;
    URL.revokeObjectURL(url);
    img.removeAttribute('src');
    active = Number(select.value);
    input.value = pageText[active]!;
    try {
      const result = await renderPdf(files, [request.pages[active]!], 'compare', token, () => {});
      token.throwIfAborted();
      img.src = url = URL.createObjectURL(result.images[0]!.blob);
    } catch {
      if (!token.aborted) img.alt = 'Unable to preview this page.';
    }
  }
  select.onchange = () => void show();
  input.oninput = () => {
    pageText[active] = input.value;
    save.disabled = false;
    link.hidden = true;
    offerResult(link);
    note('Apply corrections to update the DOCX.');
  };
  save.disabled = true;
  save.onclick = async () => {
    const token = job.signal;
    save.disabled = true;
    select.disabled = input.disabled = true;
    try {
      const { blob: updated } = await runPdfTask(request, token);
      token.throwIfAborted();
      URL.revokeObjectURL(link.href);
      link.href = URL.createObjectURL(updated);
      link.textContent = 'Download corrected DOCX';
      offerResult(link, updated);
      link.hidden = false;
      note('DOCX updated. Check names and numbers.');
    } catch {
      if (!token.aborted) {
        save.disabled = false;
        note('Could not update. Check the corrected text.', true);
      }
    } finally {
      select.disabled = input.disabled = false;
    }
  };
  box.hidden = false;
  void show();
  return { blob, summary, clear };
}

const get = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById('pages-' + id) as T;
export async function compare(
  files: File[],
  pages: PdfJob['pages'],
  output: Blob,
  index: number,
  signal: AbortSignal,
) {
  const original = await renderPdf(files, [pages[index]!], 'compare', signal, () => {});
  const edited = await renderPdf(
    [new File([output], 'preview.pdf')],
    [{ file: 0, index, turn: 0 }],
    'compare',
    signal,
    () => {},
  );
  signal.throwIfAborted();
  const after = edited.images[0]!;
  get<HTMLImageElement>('before').src = URL.createObjectURL(original.images[0]!.blob);
  get<HTMLImageElement>('after').src = URL.createObjectURL(after.blob);
  const mm = (points: number) => Number(((points * 25.4) / 72).toFixed(2));
  get('caption').textContent =
    'Page ' + (index + 1) + ' · ' + mm(after.width) + ' × ' + mm(after.height) + ' mm';
  get('comparison').hidden = false;
  get('comparison').focus({ preventScroll: true });
  get('comparison').scrollIntoView({ block: 'start' });
}
export async function readScan(
  request: PdfJob,
  all: PdfJob['pages'],
  signal: AbortSignal,
  note: (s: string) => void,
) {
  const { files } = request,
    searchable = get<HTMLAnchorElement>('searchable');
  const { recognize, reviewMessage, layerWarning, layerNote } = await import('./ocr');
  const result = await recognize(files, request.pages, field('language').value, signal, note);
  signal.throwIfAborted();
  if (field('search-layer').checked) {
    try {
      const n = result.positions.reduce((sum, words) => sum + words.length, 0);
      if ((!n && !result.existingText) || n > 50000) throw new Error();
      note('Adding the search layer…');
      const keep = field('retain').checked;
      const pages = keep ? all : request.pages;
      const byPage = new Map(request.pages.map((p, i) => [p, result.positions[i]!]));
      const positions = pages.map((p) => byPage.get(p) ?? []);
      const { blob } = await runPdfTask({ ...request, pages, ...(n ? { positions } : {}) }, signal);
      signal.throwIfAborted();
      searchable.href = URL.createObjectURL(blob);
      offerResult(searchable, blob);
      searchable.hidden = false;
      get('layer').textContent =
        pages.length +
        ' page(s) · ' +
        fileSize(blob.size) +
        (result.existingText ? ' · Existing text detected. Overlapping OCR words skipped.' : '') +
        layerNote;
    } catch {
      signal.throwIfAborted();
      get('layer').textContent = layerWarning;
    }
  }
  return { result, reviewMessage };
}
