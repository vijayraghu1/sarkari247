import { offerResult } from './results';
import type { FormJob, FormResult } from '../core/pdf-form';
import type { ComposeJob, ComposeResult } from '../core/pdf-compose';
import {
  maxPdfPages,
  pageNumbers,
  pdfModes,
  type PdfJob,
  type PdfMode,
  type Sheet,
} from '../core/pdf-pages';
import { maxText } from '../core/text';
import { fileSize } from './logic';
import { tools, recipeFor } from '../core/registry';
type PdfResult = { count: number; pagesOnly?: Blob; omitted?: string; blob: Blob };
type SampleJob = { sample: PdfMode };
export function runPdfTask(job: ComposeJob, signal: AbortSignal): Promise<ComposeResult>;
export function runPdfTask(job: SampleJob, signal: AbortSignal): Promise<{ samples: File[] }>;
export function runPdfTask(job: PdfJob, signal: AbortSignal): Promise<PdfResult>;
export function runPdfTask(job: FormJob, signal: AbortSignal): Promise<FormResult>;
export function runPdfTask(
  job: { checkPdf: File },
  signal: AbortSignal,
): Promise<{ count: number }>;
export function runPdfTask(
  job: { unpack: File },
  signal: AbortSignal,
): Promise<{ parts: import('../core/docx').Parts }>;
export function runPdfTask(
  job: PdfJob | FormJob | ComposeJob | SampleJob | { unpack: File } | { checkPdf: File },
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  return new Promise<
    | PdfResult
    | FormResult
    | ComposeResult
    | { samples: File[] }
    | { parts: import('../core/docx').Parts }
    | { count: number }
  >((resolve, reject) => {
    const worker = new Worker(new URL('./pdf.worker.ts', import.meta.url), { type: 'module' });
    const stop = () => {
      worker.terminate();
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
    };
    const cancel = () => {
      stop();
      reject(new Error('PDF processing stopped. Try a smaller file.'));
    };
    const timer = setTimeout(cancel, 45000);
    signal.addEventListener('abort', cancel, { once: true });
    worker.onmessage = ({ data }) => {
      stop();
      if (data.error) reject(new Error(data.error));
      else resolve(data);
    };
    worker.onerror = cancel;
    worker.postMessage(job);
  });
}
const process = runPdfTask;
export function attachPdfDesk(navigate: (path: string) => void, sendText: (text: string) => void) {
  const get = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById('pages-' + id) as T;
  const btn = (id: string) => get<HTMLButtonElement>(id);
  const field = (id: string) => get<HTMLInputElement>(id);
  const picker = field('picker'),
    range = field('range'),
    link = get<HTMLAnchorElement>('download'),
    select = get<HTMLSelectElement>('mode');
  let files: File[] = [],
    pages: Sheet[] = [],
    mode: PdfMode = 'merge';
  let history: { files: File[]; pages: Sheet[] }[] = [];
  let future: typeof history = [];
  let previewTask: AbortController | undefined,
    previewLimit = 12;
  const chosen = new Set<Sheet>();
  let organizer: ReturnType<typeof import('./organizer').attachOrganizer> | undefined;
  async function updateOrganizer() {
    if (!organizer && mode === 'organize') {
      try {
        const { attachOrganizer } = await import('./organizer');
        organizer ??= attachOrganizer(chosen, selection, (next) =>
          groupAction(() => {
            pages = next;
          }),
        );
      } catch {
        if (mode === 'organize')
          note('Reload for group edits. Individual page controls are available.', true);
        return;
      }
    }
    organizer?.render(mode === 'organize' ? pages : []);
  }
  let split: ReturnType<typeof import('./split-output').attachSplit> | undefined;
  let loadingSplit = false;
  const rangeExport = () => mode === 'split' || mode === 'pdfImages';
  let clearGallery: (() => void) | undefined;
  function updateSplit() {
    if (!rangeExport()) return;
    if (split) return split.render(pages.length, mode === 'pdfImages');
    btn('run').disabled = true;
    if (loadingSplit) return;
    loadingSplit = true;
    void import('./split-output')
      .then(({ attachSplit }) => {
        split = attachSplit(
          () => {
            refresh();
            updateSplit();
          },
          () => pages.flatMap((p, i) => (chosen.has(p) ? [i] : [])),
        );
        updateSplit();
      })
      .catch(() => {
        loadingSplit = false;
        if (rangeExport()) note('Export controls unavailable. Reload to retry.', true);
      });
  }
  let dragging: Sheet | undefined;
  function selection() {
    organizer?.sync();
    btn('use-checked').hidden = !rangeExport();
    get('selection').hidden = !chosen.size;
    get('chosen').textContent = chosen.size + ' selected';
    btn('remove').disabled = chosen.size >= pages.length;
    field('position').max = String(pages.length - chosen.size + 1);
    btn('move').disabled = !field('position').value || !field('position').validity.valid;
  }
  field('position').oninput = selection;
  function moveGroup(position: number) {
    const moving = pages.filter((p) => chosen.has(p));
    pages = pages.filter((p) => !chosen.has(p));
    pages.splice(position, 0, ...moving);
  }
  function groupAction(action: () => void, keepRange = false) {
    if (task || !chosen.size) return;
    record();
    action();
    if (!keepRange) range.value = '';
    render();
  }
  btn('move').onclick = () => groupAction(() => moveGroup(field('position').valueAsNumber - 1));
  btn('turn').onclick = () =>
    groupAction(() => chosen.forEach((p) => (p.turn = (p.turn + 90) % 360)), rangeExport());
  btn('remove').onclick = () =>
    groupAction(() => {
      pages = pages.filter((p) => !chosen.has(p));
    });
  function clearChecks() {
    chosen.clear();
    selection();
    get('grid')
      .querySelectorAll('input')
      .forEach((el) => (el.checked = false));
  }
  btn('deselect').onclick = () => {
    clearChecks();
    if (rangeExport()) split?.useChecked();
  };
  btn('jump').onclick = () => get('mode').focus();
  btn('review-order').onclick = () => {
    get('grid').focus({ preventScroll: true });
    get('actions').scrollIntoView({ block: 'start' });
  };
  const thumbs = new Map<string | File, string>();
  const counts = new WeakMap<File, number>();
  const plan = document.querySelector<HTMLDialogElement>('#merge-dialog')!;
  const detached = new WeakMap<File, string>();
  let task: AbortController | undefined;
  const key = (p: Sheet) => p.revision ?? p.file + '-' + p.index;
  const size = () => files.reduce((s, f) => s + f.size, 0);
  function note(message: string, bad = false) {
    get('status').textContent = message;
    get('status').classList.toggle('bad', bad);
  }
  const searchable = get<HTMLAnchorElement>('searchable');
  const transcript = get<HTMLTextAreaElement>('transcript');
  function revoke() {
    clearGallery?.();
    clearGallery = undefined;
    document.getElementById('pdf-savings')!.hidden = true;
    offerResult(searchable);
    offerResult(link);
    if (searchable.hasAttribute('href')) URL.revokeObjectURL(searchable.href);
    searchable.removeAttribute('href');
    searchable.hidden = true;
    get('layer').textContent = '';
    transcript.value = '';
    get('review').hidden = true;
    get('accuracy').textContent = '';
    get('comparison').hidden = true;
    for (const id of ['before', 'after']) {
      const img = get<HTMLImageElement>(id);
      if (img.hasAttribute('src')) URL.revokeObjectURL(img.src);
      img.removeAttribute('src');
    }
    if (link.hasAttribute('href')) URL.revokeObjectURL(link.href);
    link.removeAttribute('href');
    link.hidden = true;
    btn('next').hidden = true;
    btn('next').onclick = null;
  }
  function cleanup() {
    thumbs.forEach((url) => URL.revokeObjectURL(url));
    thumbs.clear();
  }
  function refresh() {
    revoke();
    note(
      pages.length
        ? files.length +
            (files.length === 1 ? ' file · ' : ' files · ') +
            pages.length +
            (pages.length === 1 ? ' page · ' : ' pages · ') +
            fileSize(size())
        : '',
    );
  }
  function inkChanged() {
    refresh();
    cleanup();
    if (mode === 'annotate') btn('run').disabled = !hasEdits();
  }
  const composed = new WeakSet<File>();
  const hasEdits = () =>
    files.some((f) => composed.has(f)) || pages.some((p) => p.revision || p.ink?.length);
  async function advanced(
    source: File,
    index: number,
    signal: AbortSignal,
    form = false,
    text = '',
  ) {
    const meta = await process({ composeFile: source }, signal);
    if (form && !meta.fields.length && !meta.xfa) return false;
    const { composeDialog } = await import('./pdf-compose');
    signal.throwIfAborted();
    const edited = await composeDialog(meta, index, signal, text);
    signal.throwIfAborted();
    if (edited) {
      cleanup();
      files = [edited.file];
      counts.set(edited.file, edited.sizes.length);
      composed.add(edited.file);
      pages = edited.sizes.map((_, i) => ({ file: 0, index: i, turn: 0 }));
      history = [];
      future = [];
      range.value = '';
      render();
      note('Updated document ready. Use Save PDF to download.');
    }
    return true;
  }
  const openLayout = (text: string) =>
    void work(async (signal) => {
      const { prepareInk } = await import('./pdf-ink');
      const copy = await process({ ...job(), pages: await prepareInk(pages, signal) }, signal);
      await advanced(
        new File([copy.blob], 'document.pdf', { type: 'application/pdf' }),
        (document.getElementById('ink-page') as HTMLSelectElement).selectedIndex,
        signal,
        false,
        text,
      );
    });
  let ink: ReturnType<typeof import('./pdf-ink').attachInk> | undefined;
  async function loadEditor() {
    try {
      const { attachInk } = await import('./pdf-ink');
      if (ink || mode !== 'annotate' || !pages.length) return;
      ink = attachInk(inkChanged, openLayout);
      render();
    } catch {
      if (mode === 'annotate')
        note('Cannot load the editor. Check your connection and reopen the PDF.', true);
    }
  }
  document.getElementById('ink-exit')!.onclick = () => {
    if (
      hasEdits() &&
      !window.confirm(
        'Close this document and discard the current workspace? Download your edits first.',
      )
    )
      return;
    reset();
    btn('add').focus();
  };
  const snapshot = () => ({ files: [...files], pages: pages.map((p) => ({ ...p })) });
  function record() {
    future = [];
    history.push(snapshot());
    if (history.length > 15) history.shift();
  }
  function button(
    parent: Element,
    label: string,
    name: string,
    change: () => void,
    disabled = false,
    keepRange = false,
  ) {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = label;
    el.setAttribute('aria-label', name);
    el.disabled = disabled;
    el.onclick = () => {
      if (task) return;
      record();
      change();
      if (!keepRange) range.value = '';
      render();
    };
    parent.append(el);
  }
  function render() {
    plan.close();
    btn('sample').hidden =
      !['merge', 'split', 'organize', 'compressPdf', 'pdfImages', 'annotate'].includes(mode) ||
      !!files.length;
    btn('sample').textContent = mode === 'merge' ? 'Try two sample PDFs' : 'Try a sample PDF';
    btn('plan').hidden = mode !== 'merge' || !files.length;
    refresh();
    const editor = mode === 'annotate';
    get('desk').classList.toggle('editor-mode', editor);
    get('desk').classList.toggle('reading', editor && !!pages.length && !!ink);
    get('prompt').textContent = editor ? 'Open a PDF to start editing' : 'Drop PDF files here';
    if (ink) ink(editor, files, pages);
    else if (editor && pages.length) void loadEditor();
    if (mode !== 'annotate' && pages.some((p) => p.ink?.length))
      note(
        'Draft marks are only included in PDF Editor exports. Save there and choose Continue with this PDF.',
      );
    chosen.clear();
    selection();
    dragging = undefined;
    get('review-order').hidden = get('jump').hidden = !pages.length || editor;
    get('drop').classList.toggle('compact', !!pages.length && !editor);
    get('actions').hidden = !pages.length;

    btn('undo').disabled = !history.length;
    btn('redo').hidden = mode !== 'organize';
    btn('redo').disabled = !future.length;
    btn('run').disabled =
      !pages.length ||
      (mode === 'annotate' && !hasEdits()) ||
      (mode === 'merge' && new Set(pages.map((p) => p.file)).size < 2);
    btn('add').textContent = editor ? 'Open PDF' : files.length ? 'Add PDFs' : 'Choose PDFs';
    get('files').replaceChildren(
      ...files.map((file, i) => {
        const row = document.createElement('li'),
          name = document.createElement('bdi');
        name.textContent = i + 1 + '. ' + file.name + ' · ' + fileSize(file.size);
        if (mode === 'merge') {
          const used = pages.filter((p) => p.file === i).length;
          name.textContent += ' · ' + used + (used === 1 ? ' page' : ' pages') + ' in output';
        }
        if (detached.has(file))
          name.textContent += ' · Pages only (' + detached.get(file) + ' omitted)';
        row.append(name);
        function move(by: number) {
          const j = i + by;
          [files[i], files[j]] = [files[j]!, files[i]!];
          pages = pages
            .map((p) => ({ ...p, file: p.file === i ? j : p.file === j ? i : p.file }))
            .sort((a, b) => a.file - b.file);
          cleanup();
        }
        button(row, '↑', 'Move file ' + (i + 1) + ' up', () => move(-1), i === 0);
        button(row, '↓', 'Move file ' + (i + 1) + ' down', () => move(1), i === files.length - 1);
        button(row, 'Remove', 'Remove file ' + (i + 1), () => {
          files.splice(i, 1);
          pages = pages
            .filter((p) => p.file !== i)
            .map((p) => ({ ...p, file: p.file > i ? p.file - 1 : p.file }));
          cleanup();
          if (mode !== 'merge' || !files.length) history = [];
        });
        return row;
      }),
    );
    get('grid').replaceChildren(
      ...pages.map((p, i) => {
        const row = document.createElement('li'),
          label = document.createElement('strong'),
          actions = document.createElement('div');
        const number = i + 1;
        label.textContent =
          number +
          ' · File ' +
          (p.file + 1) +
          ', p. ' +
          (p.index + 1) +
          (p.turn ? ' · +' + p.turn + '°' : '');
        const choose = document.createElement('input');
        choose.type = 'checkbox';
        choose.setAttribute('aria-label', 'Select page ' + number);
        choose.onchange = () => {
          if (choose.checked) chosen.add(p);
          else chosen.delete(p);
          selection();
          if (rangeExport()) split?.useChecked();
        };
        row.append(choose, label);
        row.draggable = true;
        row.ondragstart = (e) => {
          dragging = p;
          e.dataTransfer?.setData('text/plain', String(number));
        };
        row.ondragend = () => {
          dragging = undefined;
        };
        row.ondragover = (e) => {
          if (dragging) e.preventDefault();
        };
        row.ondrop = (e) => {
          e.preventDefault();
          if (!dragging || dragging === p) return;
          if (!chosen.has(dragging)) {
            chosen.clear();
            chosen.add(dragging);
          }
          if (!chosen.has(p)) groupAction(() => moveGroup(i));
        };
        function move(by: number) {
          pages.splice(i, 1);
          pages.splice(i + by, 0, p);
        }
        button(actions, '←', 'Move page ' + number + ' earlier', () => move(-1), !i);
        button(
          actions,
          '→',
          'Move page ' + number + ' later',
          () => move(1),
          number === pages.length,
        );
        button(
          actions,
          '↻',
          'Rotate page ' + number,
          () => {
            p.turn = (p.turn + 90) % 360;
          },
          false,
          rangeExport(),
        );
        button(
          actions,
          'Duplicate',
          'Duplicate page ' + number,
          () => pages.splice(i + 1, 0, { ...p }),
          pages.length >= maxPdfPages,
        );
        button(
          actions,
          'Remove',
          'Remove page ' + number,
          () => pages.splice(i, 1),
          pages.length === 1,
        );
        row.append(actions);
        return row;
      }),
    );
    updateSplit();
    void updateOrganizer();
    void previews();
  }
  async function previews() {
    previewTask?.abort();
    const control = new AbortController();
    previewTask = control;
    const { signal } = control;
    if (mode === 'annotate' || !pages.length) return;
    function paint() {
      pages.forEach((p, i) => {
        const row = get('grid').children[i]!;
        const url = thumbs.get(key(p));
        if (!url || row.querySelector('img')) return;
        const img = document.createElement('img');
        img.draggable = false;
        img.src = url;
        img.alt = 'Page ' + (i + 1);
        img.dataset['turn'] = String(p.turn);
        row.insertBefore(img, row.lastChild);
      });
    }
    paint();
    const pending = pages
      .slice(0, previewLimit)
      .filter((p) => !thumbs.has(key(p)))
      .map((p) => ({ ...p, turn: 0 }));
    const button = btn('preview');
    button.textContent = !previewLimit
      ? 'Show previews'
      : previewLimit < pages.length
        ? 'Load all previews'
        : 'Hide previews';
    if (!pending.length) return;
    try {
      const engine = await import('./pdf-render');
      signal.throwIfAborted();
      const result = await engine.renderPdf([...files], pending, 'preview', signal, () => {});
      signal.throwIfAborted();
      pending.forEach((p, i) => {
        if (!thumbs.has(key(p))) thumbs.set(key(p), URL.createObjectURL(result.images[i]!.blob));
      });
      paint();
    } catch {
      if (!signal.aborted) button.textContent = 'Retry previews';
    }
  }
  function stop() {
    document.getElementById('split-shortcuts')!.inert = false;
    get('compress').inert = false;
    get('separate-wrap').inert = false;
    plan.close();
    task?.abort();
    task = undefined;
    for (const el of document.querySelectorAll<HTMLElement>(
      '.pages-layout > div:first-child, .pages-layout input, .pages-layout select, #pages-run, #pages-plan',
    ))
      el.inert = false;
    get('cancel').hidden = true;
  }
  async function work(fn: (signal: AbortSignal) => Promise<void>) {
    if (task) return;
    document.getElementById('split-shortcuts')!.inert = true;
    get('compress').inert = true;
    get('separate-wrap').inert = true;
    refresh();
    const current = new AbortController();
    task = current;
    for (const el of document.querySelectorAll<HTMLElement>(
      '.pages-layout > div:first-child, .pages-layout input, .pages-layout select, #pages-run, #pages-plan',
    ))
      el.inert = true;
    get('cancel').hidden = false;
    try {
      await fn(current.signal);
    } catch (e) {
      if (!current.signal.aborted)
        note(e instanceof Error ? e.message : 'Could not process this document.', true);
    } finally {
      if (task === current) stop();
    }
  }
  function job(): PdfJob {
    return {
      files,
      pages,
      mode,
      separate: field('separate').checked,
      numbers: field('numbers').checked,
      mark: field('mark').value.trim(),
      stampPosition: field('location').value,
      opacity: Number(field('fade').value),
      firstPage: field('start').valueAsNumber,
    };
  }
  function add(incoming: File[], sample = false) {
    if (!incoming.length && !sample) return;
    return work(async (signal) => {
      if (sample) {
        note('Preparing sample…');
        incoming = (await process({ sample: mode }, signal)).samples;
        signal.throwIfAborted();
      }
      if (incoming.length > 10) throw new Error('Choose at most 10 files at a time.');
      const errors: string[] = [];
      const accepted: { source: File; count: number }[] = [];
      let bytes = size(),
        total = pages.length;
      for (const [i, source] of incoming.entries()) {
        signal.throwIfAborted();
        note('Checking file ' + (i + 1) + ' of ' + incoming.length + '…');
        try {
          if (files.length + accepted.length >= 10)
            throw new Error('Remove a file first. The limit is 10 PDFs.');
          if (bytes + source.size > 30000000)
            throw new Error(
              'This would exceed 30 MB. Remaining space is ' + fileSize(30000000 - bytes) + '.',
            );
          const { count, pagesOnly, omitted } = await process(
            { ...job(), files: [source], pages: [] },
            signal,
          );
          if (total + count > maxPdfPages)
            throw new Error(
              'This would exceed ' + maxPdfPages + ' pages. Remove some pages first.',
            );
          const ready = pagesOnly
            ? new File([pagesOnly], source.name, { type: 'application/pdf' })
            : source;
          if (bytes + ready.size > 30000000)
            throw new Error('The pages-only copy would exceed the 30 MB limit.');
          if (omitted) detached.set(ready, omitted);
          counts.set(ready, count);
          accepted.push({ source: ready, count });
          bytes += ready.size;
          total += count;
        } catch (e) {
          signal.throwIfAborted();
          if (
            mode === 'annotate' &&
            !files.length &&
            incoming.length === 1 &&
            source.size <= 30000000 &&
            e instanceof Error &&
            /form/i.test(e.message)
          ) {
            if (await advanced(source, 0, signal, true)) {
              note('');
              return;
            }
          }
          errors.push(
            '“' +
              source.name +
              '” was not added. ' +
              (e instanceof Error ? e.message : 'Cannot read the file.'),
          );
        }
      }
      if (accepted.length) {
        future = [];
        history = [];
        for (const entry of accepted) {
          const file = files.push(entry.source) - 1;
          for (let index = 0; index < entry.count; index++) pages.push({ file, index, turn: 0 });
        }
        range.value = '';
        render();
      }
      if (errors.length)
        note(
          errors.join(' ') +
            (files.length
              ? ' Only the ' +
                files.length +
                ' listed file' +
                (files.length === 1 ? ' is' : 's are') +
                ' included.'
              : ''),
          true,
        );
    });
  }
  function show(next: PdfMode) {
    if (mode !== next) {
      future = [];
      split?.reset();
      stop();
      refresh();
      range.value = '';
    }
    mode = next;
    select.value = mode;
    const [, title, , label] = pdfModes[mode];
    get('title').textContent = title;
    btn('run').textContent = mode === 'annotate' ? 'Save PDF' : label;
    get('help').textContent = select.selectedOptions[0]!.dataset['hint']!;
    document.getElementById('split-shortcuts')!.hidden = !rangeExport();
    get('separate-wrap').hidden = mode !== 'split';
    get('ocr').hidden = mode !== 'ocr';
    get('word').hidden = mode !== 'pdfWord';
    get('range-wrap').hidden = ![
      'ocr',
      'split',
      'pdfImages',
      'pdfText',
      'pdfWord',
      'layout',
    ].includes(mode);
    get('layout').hidden = mode !== 'layout';
    get('compress').hidden = mode !== 'compressPdf';
    if (mode === 'compressPdf') compressionSettings();
    get('images').hidden = mode !== 'pdfImages';
    get('stamp').hidden = mode !== 'stamp';
    if (!task) render();
  }
  function layoutFields() {
    const paper = field('paper').value;
    get('custom').hidden = paper !== 'custom';
    get('orientation-wrap').hidden = paper === 'custom' || paper === 'fit';
    refresh();
  }
  function resetLayout() {
    for (const input of get('layout').querySelectorAll('input')) input.value = input.defaultValue;
    field('paper').value = 'fit';
    field('orientation').value = 'auto';
    layoutFields();
  }
  get('layout').oninput = layoutFields;
  btn('reset-layout').onclick = () => {
    range.value = '';
    resetLayout();
  };
  btn('back').onclick = () => {
    link.focus();
    link.scrollIntoView({ block: 'center' });
  };
  async function compare(output: Blob, index: number, signal: AbortSignal) {
    const engine = await import('./pdf-render');
    const original = await engine.renderPdf(files, [pages[index]!], 'compare', signal, () => {});
    const edited = await engine.renderPdf(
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
  function reset() {
    stop();
    previewLimit = 12;
    field('position').value = '1';
    cleanup();
    files = [];
    pages = [];
    future = [];
    history = [];
    resetLayout();
    field('policy').value = 'auto';
    field('dpi').value = '144';
    field('target').value = '';
    field('unit').value = 'KB';
    field('protect').checked = true;
    compressionSettings();
    get('scans').hidden = false;
    range.value = field('mark').value = picker.value = '';
    field('search-layer').checked = false;
    field('word-source').value = 'text';
    field('word-format').value = 'paragraphs';
    field('word-breaks').checked = true;
    get('word-scan').hidden = true;
    field('location').value = 'middle';
    field('fade').value = '0.3';
    field('start').value = '1';
    field('numbers').checked = true;
    split?.reset();
    get<HTMLSelectElement>('quality').selectedIndex = get<HTMLSelectElement>('type').selectedIndex =
      0;
    render();
  }
  const caps = document.querySelectorAll<HTMLButtonElement>('#pdf-limits button');
  function compressionSettings() {
    get('scans').hidden = field('policy').value === 'keep';
    document.getElementById('pdf-detail-hint')!.textContent = field('protect').checked
      ? 'Keep your scan settings even if the result exceeds the target. Scans are capped at 2,400 px per side.'
      : 'Allow lower quality and resolution to approach a target. Check small print before sharing.';
    for (const cap of caps)
      cap.setAttribute(
        'aria-pressed',
        String(cap.textContent === field('target').value + ' ' + field('unit').value),
      );
  }
  for (const cap of caps)
    cap.onclick = () => {
      const [amount, unit] = cap.textContent!.split(' ');
      field('target').value = amount!;
      field('unit').value = unit!;
      compressionSettings();
      refresh();
    };
  get('compress').oninput = () => {
    compressionSettings();
    refresh();
  };
  btn('run').onclick = () =>
    void work(async (signal) => {
      const request = job();
      const plan = mode === 'split' ? split?.plan() : undefined;
      const selected =
        plan?.selected ?? pageNumbers(get('range-wrap').hidden ? '' : range.value, pages.length);
      if (plan) request.partLengths = plan.lengths;
      if (mode === 'layout') {
        const number = (id: string) => field(id).valueAsNumber;
        request.layout = {
          paper: field('paper').value,
          orientation: field('orientation').value,
          width: number('width'),
          height: number('height'),
          margin: number('margin'),
          top: number('top'),
          bottom: number('bottom'),
          left: number('left'),
          right: number('right'),
          selected,
        };
      } else request.pages = selected.map((i) => pages[i]!);
      tools.validate('pdf', files.length, recipeFor([pdfModes[mode][0]]));
      if (mode === 'stamp' && ((!request.numbers && !request.mark) || /[^ -~]/.test(request.mark)))
        throw new Error(
          'Choose page numbers or type a watermark using English letters, numbers and basic punctuation.',
        );
      if (
        mode === 'stamp' &&
        request.numbers &&
        (!field('start').value || !field('start').validity.valid)
      )
        throw new Error('Enter a first page number between 1 and 99,999.');
      note('Preparing output…');
      let blob: Blob | undefined;
      let comparisonPage = selected[0]!;
      let over = false;
      if (mode === 'ocr') {
        const { recognize, reviewMessage, layerWarning, layerNote } = await import('./ocr');
        const result = await recognize(files, request.pages, field('language').value, signal, note);
        signal.throwIfAborted();
        if (field('search-layer').checked) {
          try {
            const n = result.positions.reduce((sum, words) => sum + words.length, 0);
            if (!n || n > 50000) throw new Error();
            note('Adding the search layer…');
            const { blob } = await process({ ...request, positions: result.positions }, signal);
            signal.throwIfAborted();
            searchable.href = URL.createObjectURL(blob);
            offerResult(searchable, blob);
            searchable.hidden = false;
            get('layer').textContent = 'Searchable copy · ' + fileSize(blob.size) + layerNote;
          } catch {
            signal.throwIfAborted();
            get('layer').textContent = layerWarning;
          }
        }
        transcript.value = result.text;
        get('accuracy').textContent = reviewMessage(result.uncertain, selected);
        get('review').hidden = false;
        updateTranscript();
        get('review').scrollIntoView({ block: 'center' });
        return;
      }
      let summary = '';
      if (mode === 'pdfWord') {
        const source = field('word-source').value;
        let pageText: string[];
        let review: number[];
        if (source === 'text') {
          const { renderPdf } = await import('./pdf-render');
          const result = await renderPdf(files, request.pages, 'pdfWord', signal, (i) =>
            note('Reading page ' + (selected[i]! + 1) + '…'),
          );
          if (!result.pageText) throw new Error('Could not extract text.');
          pageText = result.pageText;
          review = pageText.flatMap((text, i) => (text.trim() ? [] : [i]));
        } else {
          const { recognize } = await import('./ocr');
          const result = await recognize(files, request.pages, source, signal, note);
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
        summary =
          selected.length +
          (selected.length === 1 ? ' page processed' : ' pages processed') +
          ' · ' +
          (review.length
            ? source === 'text'
              ? 'No text on pages ' + labels + '. Try OCR for scans.'
              : 'Check OCR on pages ' + labels + '.'
            : source === 'text'
              ? 'Review the reading order in Word.'
              : 'Check the recognized text in Word.');
      } else if (mode === 'compressPdf') {
        const { compressDocument } = await import('./compress-document');
        signal.throwIfAborted();
        const first = files[0]!;
        const unchanged =
          files.length === 1 &&
          pages.length === counts.get(first) &&
          pages.every((p, i) => p.index === i && !p.turn && !p.revision);
        ({
          blob,
          summary,
          preview: comparisonPage,
          over,
        } = await compressDocument(request, signal, process, unchanged, detached.has(first), note));
      } else if (mode === 'pdfImages') {
        const { exportImages } = await import('./page-gallery');
        signal.throwIfAborted();
        ({
          blob,
          clear: clearGallery,
          summary,
        } = await exportImages(files, request.pages, selected, signal, note));
      } else if (mode === 'pdfText') {
        const engine = await import('./pdf-render');
        signal.throwIfAborted();
        const result = await engine.renderPdf(files, request.pages, mode, signal, (i) =>
          note('Reading page ' + (i + 1) + '…'),
        );
        signal.throwIfAborted();
        blob = result.blob;
      }
      if (mode === 'annotate') {
        const { prepareInk } = await import('./pdf-ink');
        signal.throwIfAborted();
        request.pages = await prepareInk(request.pages, signal);
      }
      if (!blob) blob = (await process(request, signal)).blob;
      signal.throwIfAborted();
      let previewFailed = false;
      if (mode === 'layout' || mode === 'compressPdf') {
        note('Preparing comparison…');
        try {
          await compare(blob, comparisonPage, signal);
        } catch {
          signal.throwIfAborted();
          previewFailed = true;
        }
      }
      const ext =
        mode === 'pdfWord'
          ? 'docx'
          : blob.type === 'text/plain'
            ? 'txt'
            : blob.type === 'image/jpeg'
              ? 'jpg'
              : blob.type.split('/')[1]!;
      const next = btn('next');
      if (ext === 'txt') {
        const text = await blob.text();
        signal.throwIfAborted();
        if (text.length <= maxText) {
          next.hidden = false;
          next.textContent = 'Open in Text Cleaner';
          next.onclick = () => sendText(text);
        }
      } else if (ext === 'pdf' && blob.size <= 30000000) {
        const output = new File([blob], pdfModes[mode][2] + '.pdf', { type: 'application/pdf' });
        next.hidden = false;
        next.textContent = 'Continue with this PDF';
        next.onclick = () => {
          if (
            !window.confirm(
              'Replace the current file list and undo history with this result? Original files on your device stay unchanged.',
            )
          )
            return;
          reset();
          navigate('#organize');
          void add([output]);
        };
      }
      link.download = pdfModes[mode][2] + '.' + ext;
      link.href = URL.createObjectURL(blob);
      offerResult(link, blob);
      link.hidden = false;
      link.textContent = 'Download ' + ext.toUpperCase() + ' · ' + fileSize(blob.size);
      note(
        summary
          ? summary + (previewFailed ? ' · Preview unavailable' : '')
          : previewFailed
            ? 'Preview unavailable. Check the downloaded PDF.'
            : mode === 'layout'
              ? selected.length + ' of ' + pages.length + ' pages adjusted.'
              : 'Ready · ' + selected.length + ' pages · ' + fileSize(blob.size),
        over,
      );
    });
  function updateTranscript() {
    offerResult(link);
    const text = transcript.value;
    if (link.hasAttribute('href')) URL.revokeObjectURL(link.href);
    link.removeAttribute('href');
    link.hidden = !text;
    btn('copy').disabled = !text;
    btn('next').hidden = !text || text.length > maxText;
    btn('next').textContent = 'Open in Text Cleaner';
    btn('next').onclick = () => sendText(transcript.value);
    if (!text) {
      note('Enter text to download.');
      return;
    }
    const blob = new Blob([text], { type: 'text/plain' });
    link.download = 'pdf-ocr.txt';
    link.href = URL.createObjectURL(blob);
    offerResult(link, blob);
    link.textContent = 'Download TXT · ' + fileSize(blob.size);
    note('Ready · ' + text.length.toLocaleString('en-US') + ' characters');
  }
  transcript.oninput = updateTranscript;
  btn('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(transcript.value);
      note('Text copied.');
    } catch {
      transcript.focus();
      transcript.select();
      note('Text selected. Use the Copy command.');
    }
  };
  btn('preview').onclick = () => {
    if (previewLimit >= pages.length && btn('preview').textContent !== 'Retry previews') {
      previewLimit = 0;
      cleanup();
      get('grid')
        .querySelectorAll('img')
        .forEach((el) => el.remove());
    } else previewLimit = maxPdfPages;
    void previews();
  };
  btn('reverse').onclick = () => {
    record();
    pages.reverse();
    range.value = '';
    render();
  };
  function restore(from: typeof history, to: typeof history) {
    const last = from.pop();
    if (last) {
      if (mode === 'organize') to.push(snapshot());
      files = last.files;
      pages = last.pages;
      cleanup();
      range.value = '';
      render();
    }
  }
  btn('undo').onclick = () => restore(history, future);
  btn('redo').onclick = () => restore(future, history);
  btn('clear').onclick = reset;
  btn('cancel').onclick = () => {
    stop();
    note('Cancelled.');
  };
  btn('add').onclick = () => picker.click();
  btn('sample').onclick = () => void add([], true);
  btn('plan').onclick = async () => {
    const button = btn('plan');
    button.disabled = true;
    try {
      const { editMerge } = await import('./merge-plan');
      if (task || mode !== 'merge' || !files.length || get('desk').hidden) return;
      editMerge(files, counts, pages, (draft) => {
        record();
        pages = draft;
        range.value = '';
        render();
        btn('review-order').focus({ preventScroll: true });
      });
    } catch {
      note('Page selection unavailable. Use the page controls or reload to retry.', true);
    } finally {
      button.disabled = false;
    }
  };
  picker.onchange = () => {
    void add(Array.from(picker.files ?? []));
    picker.value = '';
  };
  get('drop').ondrop = (e) => {
    e.preventDefault();
    void add(Array.from(e.dataTransfer?.files ?? []));
  };
  select.onchange = () => navigate('#' + select.value);
  field('word-source').oninput = () => {
    get('word-scan').hidden = field('word-source').value === 'text';
    refresh();
  };
  for (const id of [
    'search-layer',
    'word-format',
    'word-breaks',
    'location',
    'fade',
    'start',
    'language',
    'mark',
    'numbers',
  ])
    get(id).oninput = refresh;
  range.oninput = () => {
    if (rangeExport() && chosen.size) clearChecks();
    refresh();
    updateSplit();
  };
  window.addEventListener('pagehide', reset);
  return {
    show,
    reset,
    add,
    stop: () => {
      stop();
      previewTask?.abort();
    },
    hasFiles: () => files.length > 0,
  };
}
