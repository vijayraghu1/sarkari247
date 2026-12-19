import { tools, recipeFor } from '../core/registry';
import { fileSize } from './logic';
import { offerResult } from './results';
export function attachWordPdf(send: (file: File) => void) {
  const get = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById('word-' + id) as T;
  const button = (id: string) => get<HTMLButtonElement>(id);
  const picker = get<HTMLInputElement>('picker'),
    link = get<HTMLAnchorElement>('download'),
    img = get<HTMLImageElement>('image'),
    drop = get('drop');
  const paper = get<HTMLSelectElement>('paper'),
    margin = get<HTMLSelectElement>('margin');
  let file: File | undefined;
  let pages: { blob: Blob }[] = [],
    index = 0,
    job: AbortController | undefined;
  const note = (text: string, bad = false) => {
    get('status').textContent = text;
    get('status').classList.toggle('bad', bad);
  };
  function release(el: HTMLAnchorElement | HTMLImageElement, key: 'href' | 'src') {
    const url = el.getAttribute(key);
    if (url) URL.revokeObjectURL(url);
    el.removeAttribute(key);
  }
  function busy(value: boolean) {
    paper.disabled = margin.disabled = button('add').disabled = value;
    button('create').disabled = !file || value;
    button('cancel').hidden = !value;
  }
  function invalidate() {
    job?.abort();
    job = undefined;
    release(link, 'href');
    release(img, 'src');
    pages = [];
    offerResult(link);
    get('preview').hidden = link.hidden = get('organize').hidden = true;
    get('organize').onclick = null;
    button('create').hidden = false;
    busy(false);
    note('');
  }
  function render() {
    invalidate();
    get('name').textContent = file?.name ?? 'Drop a Word document here';
    get('size').textContent = file ? fileSize(file.size) : 'One .docx file up to 12 MB';
    button('add').textContent = file ? 'Replace file' : 'Choose DOCX';
    button('clear').hidden = !file;
    drop.classList.toggle('compact', !!file);
  }
  function reset() {
    file = undefined;
    picker.value = '';
    paper.value = margin.value = 'auto';
    drop.classList.remove('dragging');
    render();
  }
  function add(input: File) {
    if (!/\.docx$/i.test(input.name) || !input.size || input.size > 12000000) {
      note('Choose a non-empty .docx up to 12 MB. Save older .doc files as .docx first.', true);
      return;
    }
    if (file && !window.confirm('Replace the current Word document and preview?')) return;
    file = input;
    render();
  }
  function preview(n: number) {
    index = n;
    get('preview').hidden = false;
    release(img, 'src');
    img.src = URL.createObjectURL(pages[n]!.blob);
    get('page').textContent = 'Page ' + (n + 1) + ' of ' + pages.length;
    img.alt = 'PDF preview, page ' + (n + 1);
    button('prev').disabled = n === 0;
    button('next').disabled = n === pages.length - 1;
  }
  button('prev').onclick = () => preview(index - 1);
  button('next').onclick = () => preview(index + 1);
  button('clear').onclick = () => {
    reset();
    button('add').focus();
  };
  button('cancel').onclick = () => {
    invalidate();
    note('Cancelled. Your document is unchanged.');
    button('create').focus();
  };
  paper.onchange = margin.onchange = invalidate;
  picker.onchange = () => {
    const input = picker.files?.[0];
    picker.value = '';
    if (input) add(input);
  };
  button('add').onclick = () => picker.click();
  drop.ondragover = (e) => {
    e.preventDefault();
    drop.classList.add('dragging');
  };
  drop.ondragleave = () => drop.classList.remove('dragging');
  drop.ondrop = (e) => {
    e.preventDefault();
    drop.classList.remove('dragging');
    const files = e.dataTransfer?.files;
    if (files?.length === 1 && files[0]) add(files[0]);
    else note('Choose one DOCX at a time.', true);
  };
  button('create').onclick = async () => {
    if (!file || job) return;
    const input = file;
    invalidate();
    job = new AbortController();
    const { signal } = job;
    busy(true);
    note('Reading your document…');
    try {
      tools.validate('docx', 1, recipeFor(['T27']));
      const { convertWord } = await import('./pdf-docx');
      signal.throwIfAborted();
      const { blob, images, omitted } = await convertWord(
        input,
        paper.value,
        margin.value,
        signal,
        (text) => {
          if (!signal.aborted) note(text);
        },
      );
      signal.throwIfAborted();
      pages = images;
      preview(0);
      link.href = URL.createObjectURL(blob);
      link.textContent = 'Download PDF · ' + fileSize(blob.size);
      offerResult(link, blob);
      link.hidden = false;
      button('create').hidden = true;
      button('organize').hidden = false;
      button('organize').onclick = () => send(new File([blob], link.download, { type: blob.type }));
      note(
        pages.length +
          (pages.length === 1 ? ' page' : ' pages') +
          ' · ' +
          (omitted
            ? 'Some elements were simplified or skipped. Check the preview.'
            : 'Review each page before sharing.'),
      );
      link.focus({ preventScroll: true });
      if (window.matchMedia('(max-width: 50rem)').matches)
        get('preview').scrollIntoView({ block: 'center' });
    } catch (e) {
      if (!signal.aborted)
        note(
          e instanceof Error &&
            /^(Choose |Use |Cannot |No supported |This document|PDF too|Tables |A table|A line|Invalid picture|PDF processing|The document|Output verification)/.test(
              e.message,
            )
            ? e.message
            : 'Unable to convert. Check the DOCX, embedded pictures and connection for the initial tool download.',
          true,
        );
    } finally {
      if (!signal.aborted) {
        job = undefined;
        busy(false);
      }
    }
  };
  window.addEventListener('pagehide', reset);
  return {
    add,
    reset,
    stop: () => {
      if (job) invalidate();
    },
  };
}
