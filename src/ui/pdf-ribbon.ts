import type { Ink, Sheet, PdfJob } from '../core/pdf-pages';
import { pageNumbers } from '../core/pdf-pages';
import { runPdfTask } from './pdf-desk';
import { encrypt } from './protect';
import { passwordProblem } from '../core/pdf-password';
import '../styles/pdf-ribbon.css';

const groups: Record<string, string[]> = {
  Home: [
    'Select,Pan|Print|Fit width,Fit page,Actual size|Single,Double,Continuous|Auto scroll,Slide show|Screenshot,OCR|All tools,Find,User guide,Mobile',
  ],
  Comment: [
    'Select,Pan|Highlight,Underline,Strike,Area highlight|Line,Rectangle,Oval,Ink,Arrow|Text box,Add text,Note,Stamp|Hide comments,Manage comments',
  ],
  Edit: [
    'Edit text,Edit object,Add text,Add image,Paragraph|Link,Attachment|Watermark,Page number,Header & footer,Stamp,Signature|Reflow,Tables',
  ],
  'Fill & Sign': [
    'Add text,Add image|Check,Cross,Dot,Line,Rectangle,Square|Signature,Signature field,Request signature,Fill forms|Flatten,Share',
  ],
  Page: [
    'New file,Extract pages,Delete pages,Insert pages|Crop pages,Page resize|Rotate left,Rotate right,Undo pages|Select all,Clear selection',
  ],
  Protect: [
    'Password,Clean PDF|Stamp,Signature,Signature field|Mark redaction,Export redacted,Flatten',
  ],
  Tools: [
    'Convert,Batch print,Compress,Enhance scan|Merge PDF,Split PDF|Reader,Translate,Find|All tools',
  ],
  Help: ['User guide,Shortcuts,Document properties|Settings,Mobile,Updates,About'],
};
const glyphs: Record<string, string> = {
  'Batch print': 'M4 9h16v9h-3M7 18H4M7 9V4h10v5M7 14h10v8H7zM10 2h9v4',
  'Undo pages': 'M3 10h11q7 0 7 9M9 4l-6 6 6 6',
  'Request signature': 'M3 5h18v13h-6M3 5v13h5M3 5l9 7 9-7M10 22l2-4 5-5 2 2-5 5z',
  Bookmarks: 'M5 3h14v19l-7-5-7 5z',
  Print: 'M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM17 11h1',
  Single: 'M5 2h14v20H5zM8 7h7m-7 4h5',
  Double: 'M2 5h20v14H2zM12 5v14',
  Continuous: 'M5 2v4h14V2M5 9h14v6H5zM5 22v-4h14v4',
  'Fit width': 'M2 5v14M22 5v14M5 12h14M8 9l-3 3 3 3m8-6 3 3-3 3',
  'Fit page': 'M3 8V3h5m8 0h5v5m0 8v5h-5M8 21H3v-5M7 7h10v10H7z',
  'Actual size': 'M2 4h20v16H2zM6 10l2-2v8m7-6 2-2v8m-5-5v.2m0 3v.2',
  'Auto scroll': 'M4 3h11v18H4zM8 8h4M8 12h4M19 4v16m-2-2 2 2 2-2',
  'Slide show': 'M2 4h20M4 4v13h16V4M10 8l5 3-5 3zM12 17v4',
  Screenshot: 'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  Find: 'M16 10a6 6 0 1 1-12 0 6 6 0 1 1 12 0m-2 5 6 6',
  OCR: 'M2 7V3h5m10 0h5v4M2 17v4h5m10 0h5v-4M7 10V7h10v3m-5-3v10M8 17h8',
  'All tools': 'M3 4h7v7H3zM14 4h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  'User guide': 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  Mobile: 'M6 2h12v20H6zM10 19h4',
  Underline: 'M6 4v7a6 6 0 0 0 12 0V4M4 21h16',
  Strike: 'M18 6Q9 0 6 6t6 6q9 2 5 6t-12-1M2 12h20',
  'Area highlight': 'M4 2h11l5 5v15H4zM7 11h10M7 15h10M7 7h5',
  Stamp: 'M4 17v-4q6 0 5-5a3.5 3.5 0 1 1 6 0q-1 5 5 5v4zM6 21h12',
  'Add image': 'M3 4h18v10M3 4v16h11M4 17l6-6 5 5m-1-8h1m4 8v6m-3-3h6',
  Note: 'M3 4h18v13h-6l-4 4v-4H3zM7 8h10M7 12h7',
  Link: 'M10 8l4-4a4 4 0 0 1 6 6l-4 4M8 10l-4 4a4 4 0 0 0 6 6l4-4M8 16l8-8',
  Attachment: 'M21 9 10 20a5 5 0 0 1-7-7L14 2a3.5 3.5 0 0 1 5 5L8 18a2 2 0 0 1-3-3l10-10',
  Password: 'M4 10h16v11H4zM7 10V7a5 5 0 0 1 10 0v3M12 14v3',
  'Rotate left': 'M4 5v6h6M4 11a8 8 0 1 1 2 7',
  'Rotate right': 'M20 5v6h-6M20 11a8 8 0 1 0-2 7',
  Check: 'M3 12l6 6L21 6',
  Cross: 'M5 5l14 14M19 5 5 19',
  Dot: 'M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  'Hide comments': 'M2 12q10-14 20 0-10 14-20 0M4 21 20 3',
  Settings: 'M4 6h10m4 0h2M4 12h3m4 0h9M4 18h9m4 0h3M14 4v4h4V4zM7 10v4h4v-4zM13 16v4h4v-4z',
  'Delete pages': 'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
  Share: 'M4 10v11h16V10M12 15V2M7 7l5-5 5 5',
  'Crop pages': 'M6 2v16h16M2 6h16v16',
  Flatten: 'M3 18h18M4 21h16M12 3v11m-4-4 4 4 4-4',
  Watermark: 'M12 2Q-2 21 12 21T12 2M3 14h18',
  Reader: 'M8 6a4 4 0 1 1 8 0v6a4 4 0 1 1-8 0zM5 10q0 9 7 9t7-9M12 19v3',
  'Header & footer': 'M5 2h14v20H5zM8 6h8M8 18h8',
  Tables: 'M2 4h20v16H2zM2 9h20M2 14h20M9 4v16',
  'New file': 'M4 2h11l5 5v5m-16-10v20h8m6-8v8m-4-4h8',
  About: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10v.2',
  'Manage comments': 'M2 4h20v14H9l-4 4v-4H2zM6 8h12M6 12h9',
  'Text box': 'M3 3h18v18H3zM7 8V7h10v1M12 7v10M9 17h6',
  'Page number': 'M9 4 6 20M18 4l-3 16M4 9h17M3 15h17',
  'Extract pages': 'M4 4h9v4m0 8v4H4zM8 12h14m-4-4 4 4-4 4',
  'Insert pages': 'M12 3h9v18h-9v-5M2 12h14m-4-4 4 4-4 4',
  Convert: 'M3 8h17l-5-5m6 13H4l5 5',
  'Merge PDF': 'M2 5h3l6 7h10M2 19h3l6-7m6-4 4 4-4 4',
  'Split PDF': 'M2 12h7l6-7h6m-12 7 6 7h6M18 2l3 3-3 3m0 8 3 3-3 3',
};
const marks: Record<string, string> = {
  Select: 'select',
  Pan: 'hand',
  Highlight: 'highlight',
  'Area highlight': 'highlight',
  Line: 'line',
  Rectangle: 'box',
  Oval: 'ellipse',
  Ink: 'pen',
  Arrow: 'arrow',
  Signature: 'sign',
  'Add text': 'text',
};
const modes: Record<string, string> = {
  'Crop pages': 'layout',
  'Page resize': 'layout',
  Watermark: 'stamp',
  'Page number': 'stamp',
  Convert: 'pdfWord',
  Compress: 'compressPdf',
  'Merge PDF': 'merge',
  'Split PDF': 'split',
};
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const node = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '') => {
  const n = document.createElement(tag);
  n.className = cls;
  return n;
};
function button(label: string, action: () => void, cls = '') {
  const n = node('button', cls);
  n.type = 'button';
  n.title = label;
  n.setAttribute('aria-label', label);
  n.onclick = action;
  n.textContent = label;
  return n;
}
function icon(n: HTMLElement, key: string, label = true) {
  const found = marks[key] && document.querySelector('[data-ink="' + marks[key] + '"] svg');
  if (found) n.replaceChildren(found.cloneNode(true));
  else {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(svg.namespaceURI, 'path');
    p.setAttribute(
      'd',
      glyphs[key] ??
        glyphs[
          (
            {
              'Edit text': 'Text box',
              'Edit object': 'Crop pages',
              'Signature field': 'Text box',
              'Clean PDF': 'Delete pages',
              Shortcuts: 'Tables',
              Updates: 'Convert',
              'Document properties': 'Area highlight',
              Reflow: 'Area highlight',
              Paragraph: 'Area highlight',
              Compress: 'Flatten',
              Square: 'Text box',
              'Enhance scan': 'OCR',
              'Select all': 'Check',
              'Clear selection': 'Cross',
              Translate: 'Text box',
              'Export redacted': 'Extract pages',
              'Mark redaction': 'Hide comments',
            } as Record<string, string>
          )[key] ?? 'Single'
        ]!,
    );
    svg.append(p);
    n.replaceChildren(svg);
  }
  if (label) n.append(key);
}
export function ribbon(api: {
  files: () => File[];
  sheets: () => Sheet[];
  jump: (index: number) => void;
  toggle: (v: boolean) => void;
  info: (message: string) => void;
  fit: () => void;
  reload: () => void;
  insert: (mark: Ink) => void;
  prepareInk: (pages: Sheet[], signal: AbortSignal) => Promise<Sheet[]>;
}) {
  const panel = el('ink-panel'),
    tools = panel.querySelector<HTMLElement>('.reader-tools')!,
    bar = panel.querySelector<HTMLElement>('.reader-bar')!,
    thumbs = el('ink-thumbs'),
    page = el<HTMLSelectElement>('ink-page'),
    zoom = el<HTMLSelectElement>('ink-zoom'),
    layout = panel.closest<HTMLElement>('.pages-layout')!;
  const header = node('div', 'rb-head'),
    tabs = node('div', 'rb-tabs'),
    row = node('div', 'rb-row'),
    belt = node('div', 'rb-belt'),
    quick = node('div', 'rb-quick');
  layout.classList.add('rb');
  el('ink-info').tabIndex = 0;
  panel.prepend(header);
  header.append(row, belt);
  row.append(quick, tabs);
  let tab = 'Home',
    controller: AbortController | undefined;
  const hidden = new Set<string>(),
    chosen = new Set<number>();
  const bookmarks = new Set<Sheet>();
  const pageHistory: {
    sheets: Sheet[];
    turns: number[];
    chosen: number[];
    bookmarks: Sheet[];
    index: number;
  }[] = [];
  const privateMarks = () => api.sheets().some((p) => p.ink?.some((m) => m.tool === 'redact'));
  const bookmark = button('Bookmarks', () => dispatch('Bookmarks'));
  icon(bookmark, 'Bookmarks', false);
  const plus = button('New editor tab', () => dispatch('New file'), 'rb-new');
  plus.textContent = '+';
  el('ink-name').after(plus);
  function toggleFocus() {
    if (tab === 'Page') show('Home');
    layout.classList.toggle('rb-focus');
    restore.hidden = !layout.classList.contains('rb-focus');
  }
  const restore = button('Show tools', toggleFocus, 'rb-restore');
  restore.hidden = true;
  panel.append(restore);
  const collapse = button('Hide ribbon', () => {
    belt.hidden = !belt.hidden;
    collapse.textContent = belt.hidden ? '⌄' : '⌃';
    collapse.title = belt.hidden ? 'Show ribbon' : 'Hide ribbon';
    collapse.setAttribute('aria-label', collapse.title);
    collapse.setAttribute('aria-expanded', String(!belt.hidden));
  });
  collapse.textContent = '⌃';
  const focus = button('Hide all tools', toggleFocus);
  focus.textContent = '⛶';
  const settings = button('Customize tools', () => dispatch('Settings'));
  icon(settings, 'Settings', false);
  const files = button('Files', () => dispatch('Files'), 'rb-files');
  const print = button('Print PDF', () => dispatch('Print'));
  icon(print, 'Print', false);
  quick.append(files, print, el('ink-undo'), el('ink-redo'));
  const small = matchMedia('(max-width:880px)');
  function positionHistory() {
    const target = small.matches ? bar : quick;
    target.append(el('ink-undo'), el('ink-redo'));
  }
  small.addEventListener('change', positionHistory);
  positionHistory();
  row.append(settings, focus, collapse);
  const range = node('input');
  range.placeholder = 'Pages e.g. 1,3-5';
  range.setAttribute('aria-label', 'Page range');
  function selectRange() {
    Array.from(thumbs.children).forEach((b, i) => {
      if (tab === 'Page') b.setAttribute('aria-pressed', String(chosen.has(i)));
      else b.removeAttribute('aria-pressed');
    });
  }
  range.oninput = () => {
    chosen.clear();
    try {
      if (range.value.trim())
        for (const i of pageNumbers(range.value, api.sheets().length)) chosen.add(i);
      range.setCustomValidity('');
    } catch {
      range.setCustomValidity('Check your page range.');
    }
    selectRange();
  };
  thumbs.addEventListener(
    'click',
    (e) => {
      if (tab !== 'Page') return;
      const b = (e.target as Element).closest('button');
      if (!b) return;
      e.stopImmediatePropagation();
      const i = Array.from(thumbs.children).indexOf(b);
      if (chosen.has(i)) chosen.delete(i);
      else chosen.add(i);
      range.value = [...chosen]
        .sort((a, b) => a - b)
        .map((x) => x + 1)
        .join(',');
      range.setCustomValidity('');
      selectRange();
    },
    true,
  );
  function show(next: string) {
    for (const b of tools.querySelectorAll<HTMLButtonElement>('[data-ink]')) {
      if (b.dataset.ink !== 'redact')
        b.hidden = Object.entries(marks).some(
          ([label, tool]) => tool === b.dataset.ink && hidden.has(label),
        );
    }
    for (const b of bar.querySelectorAll<HTMLButtonElement>('.rb-view'))
      b.hidden = hidden.has(b.title);
    print.hidden = hidden.has('Print');
    if (tab === 'Page' && next !== tab) api.toggle(previousThumbs);
    if (next === 'Page' && tab !== 'Page') {
      previousThumbs = !thumbs.hidden;
      api.toggle(true);
    }
    if (next === 'Page' && thumbs.hidden) api.toggle(true);
    tab = next;
    panel.classList.toggle('rb-grid', next === 'Page');
    selectRange();
    for (const t of tabs.children) t.setAttribute('aria-pressed', String(t.textContent === next));
    if (belt.hidden) collapse.click();
    belt.replaceChildren();
    for (const group of groups[next]![0]!.split('|')) {
      const part = node('div', 'rb-group');
      for (const key of group.split(',')) {
        if (hidden.has(key)) continue;
        const b = button(key, () => dispatch(key));
        icon(b, key);
        b.dataset.action = key;
        part.append(b);
      }
      if (part.childElementCount) belt.append(part);
    }
    if (next === 'Page') belt.append(range);
    sync();
  }
  let previousThumbs = true;
  for (const key of Object.keys(groups)) {
    const b = button(key, () => {
      show(key);
      b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    tabs.append(b);
  }
  function sync() {
    const current = panel.querySelector<HTMLButtonElement>('[data-ink][aria-pressed="true"]')
      ?.dataset.ink;
    for (const b of belt.querySelectorAll<HTMLButtonElement>('button')) {
      const key = b.dataset.action!;
      if (key === 'Undo pages') b.disabled = !pageHistory.length;
      if (marks[key]) b.setAttribute('aria-pressed', String(current === marks[key]));
      if (key === 'Hide comments')
        b.setAttribute('aria-pressed', String(panel.classList.contains('rb-muted')));
    }
  }
  const mute = (hide: boolean) => {
    panel.classList.toggle('rb-muted', hide);
    sync();
  };
  el('ink-tools').addEventListener('click', () => mute(false));
  const slider = node('input');
  slider.type = 'range';
  slider.min = '5';
  slider.max = '800';
  slider.setAttribute('aria-label', 'Page zoom');
  slider.oninput = () => {
    const value = slider.value;
    zoom.querySelector('[data-custom]')?.remove();
    if (!Array.from(zoom.options).some((o) => o.value === value)) {
      const o = new Option(value + '%', value);
      o.dataset.custom = 'true';
      zoom.add(o);
    }
    zoom.value = value;
    zoom.dispatchEvent(new Event('change'));
  };
  const first = button('First page', () => api.jump(0)),
    last = button('Last page', () => api.jump(api.sheets().length - 1));
  first.textContent = '|◀';
  last.textContent = '▶|';
  bar.prepend(first);
  el('ink-forward').after(last);
  const manage = el('ink-manage');
  icon(manage, 'Manage comments', false);
  manage.title = 'Manage marks';
  manage.setAttribute('aria-label', manage.title);
  bar.append(el('ink-properties'), manage, slider);
  for (const k of ['Double', 'Continuous', 'Slide show']) {
    const b = button(k, () => dispatch(k), 'rb-view');
    icon(b, k, false);
    bar.append(b);
  }
  tools.prepend(el('ink-toggle'), bookmark);
  for (const [id, key] of [
    ['content', 'Edit text'],
    ['ocr', 'OCR'],
    ['paragraph', 'Paragraph'],
    ['layout', 'Tables'],
  ] as const) {
    const b = el('ink-' + id);
    b.title = b.textContent!.trim();
    b.setAttribute('aria-label', b.title);
    icon(b, key, false);
  }
  const popup = node('dialog', 'rb-dialog');
  popup.setAttribute('aria-labelledby', 'rb-caption');
  panel.append(popup);
  const body = node('div', 'rb-body'),
    title = node('h2');
  title.id = 'rb-caption';
  const exit = button('Close', () => popup.close());
  exit.textContent = '×';
  popup.append(title, exit, body);
  function dialog(name: string, copy = '') {
    title.textContent = name;
    body.replaceChildren();
    popup.classList.remove('rb-wide');
    if (copy) {
      const p = node('p');
      p.textContent = copy;
      body.append(p);
    }
    el<HTMLDialogElement>('ink-marks').close();
    if (!popup.open) popup.show();
    popup.scrollTop = 0;
  }
  let cleanup = () => {};
  popup.onclose = () => {
    if (popup.open) return;
    controller?.abort();
    cleanup();
    cleanup = () => {};
    body.replaceChildren();
  };
  function run(fn: (signal: AbortSignal) => Promise<void>) {
    controller?.abort();
    const c = (controller = new AbortController());
    void fn(c.signal).catch((e) => {
      if (!c.signal.aborted)
        dialog(
          'Could not complete this action',
          e instanceof Error ? e.message : 'Please try again.',
        );
    });
  }
  function download(blob: Blob, name: string) {
    const a = node('a');
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function snapshot(signal: AbortSignal, sheets = api.sheets(), opts: Partial<PdfJob> = {}) {
    const files = api.files();
    const job: PdfJob = {
      files,
      mode: 'annotate',
      pages: await api.prepareInk(sheets, signal),
      numbers: false,
      mark: '',
      separate: false,
      ...opts,
    };
    const { blob } = await runPdfTask(job, signal);
    signal.throwIfAborted();
    return new File([blob], 'edited.pdf', { type: 'application/pdf' });
  }

  const refs = (count: number) =>
    Array.from({ length: count }, (_, index) => ({ file: 0, index, turn: 0 }));
  async function reader(key: string, signal: AbortSignal) {
    dialog(key, 'Preparing your edited copy…');
    const file = await snapshot(signal),
      sheets = refs(api.sheets().length);
    const { renderPdf } = await import('./pdf-render');
    signal.throwIfAborted();
    if (['Find', 'Reader', 'Translate'].includes(key)) {
      const text = (await renderPdf([file], sheets, 'pdfWord', signal, () => {})).pageText!;
      signal.throwIfAborted();
      if (!text.some(Boolean)) throw new Error('No selectable text. Try OCR for a scan.');
      dialog(key);
      if (key === 'Find') {
        const input = node('input'),
          results = node('div');
        input.type = 'search';
        input.placeholder = 'Search all pages';
        input.setAttribute('aria-label', input.placeholder);
        body.append(input, results);
        input.focus();
        input.oninput = () => {
          results.replaceChildren();
          const search = input.value.trim().toLowerCase();
          if (!search) return;
          for (const [i, line] of text.entries()) {
            const at = line.toLowerCase().indexOf(search);
            if (at !== -1)
              results.append(
                button(
                  'Page ' + (i + 1) + ' · ' + line.slice(Math.max(at - 32, 0), at + 70),
                  () => {
                    popup.close();
                    api.jump(i);
                  },
                ),
              );
          }
          if (!results.childElementCount) results.textContent = 'No matches.';
        };
        return;
      }
      const source = text[page.selectedIndex]!;
      if (!source) throw new Error('Use OCR to read this page.');
      const p = node('p');
      p.textContent = source;
      body.append(p);
      if (key === 'Reader') {
        const voices = window.speechSynthesis?.getVoices().filter((v) => v.localService);
        if (voices?.length) {
          const list = node('select');
          list.setAttribute('aria-label', 'Device voice');
          voices.forEach((v) => list.add(new Option(v.name)));
          body.prepend(
            list,
            button('Read aloud', () => {
              speechSynthesis.cancel();
              const u = new SpeechSynthesisUtterance(source);
              u.voice = voices[list.selectedIndex]!;
              speechSynthesis.speak(u);
            }),
            button('Stop', () => speechSynthesis.cancel()),
          );
          cleanup = () => speechSynthesis.cancel();
        }
        return;
      }
      type Local = {
        availability: (o: object) => Promise<string>;
        create: (
          o: object,
        ) => Promise<{ translate: (s: string) => Promise<string>; destroy: () => void }>;
      };
      const translator = (window as Window & { Translator?: Local }).Translator;
      if (!translator)
        throw new Error('This browser has no on-device translator. No text was sent.');
      const from = node('select'),
        to = node('select');
      for (const list of [from, to]) {
        list.setAttribute('aria-label', list === from ? 'Source language' : 'Target language');
        for (const lang of ['en', 'hi', 'es', 'fr', 'de', 'ja', 'zh', 'ar', 'pt', 'it', 'bn', 'ta'])
          list.add(new Option(new Intl.DisplayNames('en', { type: 'language' }).of(lang), lang));
      }
      to.selectedIndex = 1;
      body.prepend(
        from,
        to,
        button('Translate locally', () =>
          run(async (s) => {
            const opts = { sourceLanguage: from.value, targetLanguage: to.value };
            if ((await translator.availability(opts)) !== 'available')
              throw new Error('This language pair is not installed on your device.');
            const t = await translator.create(opts);
            try {
              const out = await t.translate(source);
              s.throwIfAborted();
              p.textContent = out;
            } finally {
              t.destroy();
            }
          }),
        ),
      );
      return;
    }
    if (['Flatten', 'Export redacted', 'Enhance scan', 'Screenshot', 'Print'].includes(key)) {
      const screenshot = key === 'Screenshot';
      const images = (
        await renderPdf(
          [file],
          screenshot ? [sheets[page.selectedIndex]!] : sheets,
          'reader',
          signal,
          () => {},
          0.97,
          screenshot ? 'png' : 'jpeg',
        )
      ).images;
      signal.throwIfAborted();
      if (screenshot) {
        download(images[0]!.blob, 'page-' + page.value + '.png');
        popup.close();
        return;
      }
      if (key === 'Print') {
        dialog('Print', 'Print the edited pages with your browser.');
        const area = node('div', 'rb-print'),
          urls: string[] = [];
        body.append(area);
        cleanup = () => {
          urls.forEach((u) => URL.revokeObjectURL(u));
        };
        for (const { blob } of images) {
          const img = node('img');
          img.alt = '';
          img.src = URL.createObjectURL(blob);
          urls.push(img.src);
          area.append(img);
        }
        body.replaceChildren(area);
        const printNow = button('Open print dialog', () => window.print());
        printNow.disabled = true;
        body.prepend(printNow);
        await Promise.all(Array.from(area.querySelectorAll('img'), (img) => img.decode()));
        signal.throwIfAborted();
        printNow.disabled = false;
        return;
      }
      if (key === 'Enhance scan') {
        for (const image of images) {
          signal.throwIfAborted();
          const bitmap = await createImageBitmap(image.blob);
          const canvas = node('canvas');
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          const ctx = canvas.getContext('2d')!;
          ctx.filter = 'grayscale(1) contrast(1.3)';
          ctx.drawImage(bitmap, 0, 0);
          bitmap.close();
          image.blob = await new Promise<Blob>((ok, fail) =>
            canvas.toBlob(
              (b) => (b ? ok(b) : fail(new Error('Cannot encode scan.'))),
              'image/jpeg',
              0.96,
            ),
          );
          canvas.width = 0;
        }
      }
      const out = await snapshot(signal, sheets, { images });
      download(out, key === 'Export redacted' ? 'redacted-review.pdf' : 'image-copy.pdf');
      popup.close();
      return;
    }
    dialog(key);
    popup.classList.add('rb-wide');
    const deck = node('div', 'rb-deck'),
      nav = node('div', 'rb-nav');
    const urls = new Map<number, string>();
    let current = page.selectedIndex,
      auto = key === 'Auto scroll',
      timer = 0,
      serial = 0;
    const continuous = auto || key === 'Continuous';
    const both = key === 'Double';
    const stop = () => {
      clearInterval(timer);
      auto = false;
    };
    cleanup = () => {
      stop();
      urls.forEach((u) => URL.revokeObjectURL(u));
      popup.onkeydown = null;
    };
    const indicator = node('span');
    if (continuous) {
      deck.classList.add('rb-stack');
      deck.tabIndex = 0;
      deck.setAttribute('aria-label', 'Continuous reading');
      deck.setAttribute('role', 'region');
      body.append(nav, deck);
      indicator.textContent = 'Preparing pages…';
      nav.append(indicator);
      // Keep only the visible page and its neighbours at reading resolution.
      const previews = (await renderPdf([file], sheets, 'preview', signal, () => {})).images;
      signal.throwIfAborted();
      const small = previews.map(({ blob }) => URL.createObjectURL(blob));
      const cards = previews.map(({ width, height }, i) => {
        const img = node('img');
        img.src = small[i]!;
        img.alt = 'Page ' + (i + 1);
        img.style.aspectRatio = width + '/' + height;
        img.onclick = () => {
          popup.close();
          api.jump(i);
        };
        deck.append(img);
        return img;
      });
      let pending = false,
        failed = false;
      async function update() {
        const y = deck.getBoundingClientRect().top + deck.clientHeight * 0.25;
        const visible = cards.findIndex((img) => img.getBoundingClientRect().bottom > y);
        current = visible === -1 ? cards.length - 1 : visible;
        indicator.textContent = current + 1 + ' / ' + cards.length;
        if (pending || failed || signal.aborted) return;
        for (const [i, url] of urls)
          if (Math.abs(i - current) > 1) {
            cards[i]!.src = small[i]!;
            urls.delete(i);
            URL.revokeObjectURL(url);
          }
        const missing = [current, current + 1, current - 1].filter(
          (i) => i >= 0 && i < cards.length && !urls.has(i),
        );
        if (!missing.length) return;
        pending = true;
        try {
          const pages = await renderPdf(
            [file],
            missing.map((i) => sheets[i]!),
            'reader',
            signal,
            () => {},
            0.94,
          );
          signal.throwIfAborted();
          pages.images.forEach(({ blob }, n) => {
            const i = missing[n]!,
              url = URL.createObjectURL(blob);
            cards[i]!.src = url;
            urls.set(i, url);
          });
        } catch {
          failed = true;
          if (!signal.aborted) indicator.textContent = 'Low resolution preview';
        } finally {
          pending = false;
        }
        if (!failed) void update();
      }
      const close = cleanup;
      cleanup = () => {
        close();
        small.forEach((u) => URL.revokeObjectURL(u));
        deck.onscroll = null;
      };
      const scroll = (by: number) => {
        cards[Math.max(0, Math.min(current + by, cards.length - 1))]!.scrollIntoView({
          block: 'start',
        });
        void update();
      };
      nav.prepend(button('Previous', () => scroll(-1)));
      nav.append(
        button('Next', () => scroll(1)),
        button('Edit page', () => {
          popup.close();
          api.jump(current);
        }),
      );
      deck.onscroll = () => void update();
      scroll(0);
      if (auto) {
        const toggle = button('Pause', () => {
          auto = !auto;
          if (auto && deck.scrollTop + deck.clientHeight + 1 >= deck.scrollHeight)
            deck.scrollTop = 0;
          toggle.textContent = auto ? 'Pause' : 'Resume';
        });
        nav.append(toggle);
        timer = window.setInterval(() => {
          if (!auto || !popup.open || pending) return;
          if (deck.scrollTop + deck.clientHeight + 1 >= deck.scrollHeight) {
            auto = false;
            toggle.textContent = 'Restart';
          } else deck.scrollTop += 1;
        }, 36);
      }
      return;
    }
    const draw = async (i: number) => {
      const ticket = ++serial;
      current = Math.min(Math.max(i, 0), sheets.length - 1);
      indicator.textContent = current + 1 + ' / ' + sheets.length;
      const count = Math.min(both ? 2 : 1, sheets.length - current);
      const images = (
        await renderPdf(
          [file],
          sheets.slice(current, current + count),
          'reader',
          signal,
          () => {},
          0.94,
        )
      ).images;
      if (ticket !== serial || signal.aborted) return;
      urls.forEach((u) => URL.revokeObjectURL(u));
      urls.clear();
      deck.replaceChildren();
      images.forEach(({ blob }, j) => {
        const img = node('img');
        img.alt = 'Page ' + (current + j + 1);
        img.src = URL.createObjectURL(blob);
        urls.set(j, img.src);
        const at = current + j;
        img.onclick = () => {
          popup.close();
          api.jump(at);
        };
        deck.append(img);
      });
      deck.scrollTop = 0;
    };
    deck.classList.toggle('rb-pair', both);
    const step = both ? 2 : 1;
    function go(by: number) {
      if (by > 0 && current + step >= sheets.length) {
        stop();
        return;
      }
      void draw(current + step * by).catch(() => {
        if (!signal.aborted) dialog('Preview unavailable');
      });
    }
    nav.append(
      button('Previous', () => go(-1)),
      indicator,
      button('Next', () => go(1)),
      button('Edit page', () => {
        popup.close();
        api.jump(current);
      }),
    );
    popup.onkeydown = (e) => {
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    body.append(nav, deck);
    await draw(current);
  }
  function protectCopy() {
    dialog(
      'Protect this copy',
      'Use at least 8 characters. Store the password separately. It cannot be recovered here.',
    );
    const first = node('input'),
      confirm = node('input'),
      error = node('p');
    error.setAttribute('role', 'alert');
    for (const field of [first, confirm]) {
      field.type = 'password';
      field.autocomplete = 'new-password';
      field.maxLength = 127;
      field.placeholder = field === first ? 'New password' : 'Confirm password';
      field.setAttribute('aria-label', field.placeholder);
      body.append(field);
    }
    body.append(
      error,
      button('Encrypt and download', () => {
        const password = first.value;
        const reason = passwordProblem(password);
        if (reason || confirm.value !== password) {
          error.textContent = reason || 'Passwords do not match.';
          (reason ? first : confirm).focus();
          return;
        }
        first.value = confirm.value = '';
        dialog('Protect this copy', 'Encrypting and checking your edited PDF on this device…');
        run(async (signal) => {
          const count = api.sheets().length;
          const file = await snapshot(signal);
          const encrypted = await encrypt(file, password, signal);
          const { verifyProtected } = await import('./pdf-render');
          signal.throwIfAborted();
          await verifyProtected(encrypted, password, count, signal);
          signal.throwIfAborted();
          download(encrypted, 'protected.pdf');
          popup.close();
        });
      }),
    );
    first.focus();
  }
  function fields(key: string) {
    const requesting = key === 'Request signature';
    dialog(
      key,
      key === 'Signature field' || requesting
        ? 'Add an unsigned field at the lower left of this page. Sign the copy in a certificate-capable reader.'
        : 'Download a new copy. The open document stays unchanged.',
    );
    const value = node('input'),
      other = node('input');
    value.setAttribute('aria-label', key);
    value.maxLength = 80;
    if (key === 'Attachment') {
      value.type = 'file';
      value.accept = '.txt,.csv,.png,.jpg,.jpeg';
    }
    if (key === 'Header & footer') {
      value.placeholder = 'Header';
      other.placeholder = 'Footer';
      other.setAttribute('aria-label', 'Footer');
      other.maxLength = 80;
    }
    if (key === 'Signature field' || requesting) value.value = 'Signature';
    if (key === 'Link') {
      value.placeholder = 'Link label';
      other.type = 'url';
      other.placeholder = 'https://';
      other.setAttribute('aria-label', 'Destination URL');
    }
    body.append(value);
    if (other.placeholder) body.append(other);
    body.append(
      button(requesting ? 'Prepare request' : 'Download copy', () =>
        run(async (s) => {
          const label = value.value.trim(),
            detail = other.value.trim(),
            attachment = value.files?.[0];
          if (key === 'Attachment') {
            if (
              !attachment ||
              attachment.size > 5000000 ||
              !/\.(txt|csv|png|jpe?g)$/i.test(attachment.name)
            )
              throw new Error('Choose a TXT, CSV, PNG or JPEG up to 5 MB.');
          } else if (
            !/^[ -~]{0,80}$/.test(label) ||
            (!label && !(key === 'Header & footer' && detail)) ||
            !/^[ -~]*$/.test(detail)
          )
            throw new Error('Use a short English label.');
          if (key === 'Link' && (!/^https:\/\//i.test(detail) || !other.checkValidity()))
            throw new Error('Use a valid HTTPS URL.');
          const extras = {
            key: requesting ? 'Signature field' : key,
            label,
            detail,
            index: page.selectedIndex,
            ...(attachment ? { attachment } : {}),
          };
          dialog(key, 'Preparing copy…');
          const result = await snapshot(s, api.sheets(), { extras });
          if (requesting) {
            const file = new File([result], 'please-sign.pdf', { type: 'application/pdf' });
            const payload = {
              files: [file],
              text:
                'Please sign the signature field on page ' +
                (extras.index + 1) +
                ' and return the completed PDF.',
            };
            dialog(
              key,
              'This copy has an empty signature field. Download it and send it to the signer. Delivery and signing are not tracked.',
            );
            if (navigator.canShare?.(payload))
              body.append(
                button(
                  'Choose recipient',
                  () => void navigator.share(payload).catch(() => api.info('Sharing cancelled.')),
                ),
              );
            body.append(button('Download unsigned PDF', () => download(file, file.name)));
            return;
          }
          download(result, 'document.pdf');
          popup.close();
        }),
      ),
    );
  }
  function place(key: string) {
    const mark: Ink = { tool: 'pen', turn: 0, color: '#19253c', size: 3, text: '', points: [] };
    const w = el<HTMLCanvasElement>('ink-layer');
    const ratio = w.width / w.height;
    const path: Record<string, number[][]> = {
      Check: [
        [0, 12],
        [8, 20],
        [24, 0],
      ],
      Cross: [
        [0, 0],
        [20, 20],
        [10, 10],
        [20, 0],
        [0, 20],
      ],
      Dot: [
        [0, 0],
        [1, 0],
      ],
      Square: [
        [0, 0],
        [12, 12],
      ],
      Underline: [
        [0, 0],
        [110, 0],
      ],
      Strike: [
        [0, 0],
        [110, 0],
      ],
    };
    if (path[key]) {
      mark.points = path[key]!.map(([x, y]) => ({
        x: 0.42 + x! / 1000,
        y: 0.46 + (y! * ratio) / 1000,
      }));
      if (key === 'Square') {
        mark.tool = 'whiteout';
        mark.color = '#111111';
      }
      if (key === 'Dot') mark.size = 12;
      if (key === 'Underline' || key === 'Strike') {
        mark.tool = 'line';
        mark.color = '#c52531';
        mark.size = 1.6;
        mark.points[0]!.y = mark.points[1]!.y = key === 'Strike' ? 0.49 : 0.51;
      }
    } else {
      const words = key === 'Stamp' ? 'APPROVED' : '';
      mark.tool = 'text';
      mark.font = key === 'Stamp' ? 'Helvetica-Bold' : 'Helvetica';
      mark.text = words;
      mark.size = key === 'Stamp' ? 26 : 16;
      mark.points = [{ x: 0.12, y: 0.42 }];
      mark.color = key === 'Stamp' ? '#ba2338' : '#143c8b';
      mark.decoration = key === 'Text box' ? 'frame' : key === 'Note' ? 'note' : 'none';
    }
    api.insert(mark);
  }
  function route(key: string) {
    const selection = range.value;
    if (
      api.sheets().some((p) => p.ink?.length) &&
      !window.confirm(
        'This tool uses pages without draft marks. Cancel to save and use the edited result first. Continue?',
      )
    )
      return;
    const mode = el<HTMLSelectElement>('pages-mode');
    mode.value = modes[key]!;
    mode.dispatchEvent(new Event('change'));
    if (key === 'Page number' || key === 'Watermark')
      el<HTMLInputElement>('pages-numbers').checked = key === 'Page number';
    if (key === 'Crop pages' || key === 'Page resize') {
      el<HTMLInputElement>('pages-range').value = selection;
      el('pages-range').dispatchEvent(new Event('input'));
    }
  }
  function dispatch(key: string) {
    if (popup.open) popup.close();
    el<HTMLDialogElement>('ink-marks').close();
    if (
      [
        'Print',
        'Share',
        'Find',
        'Reader',
        'Translate',
        'Screenshot',
        'Flatten',
        'Double',
        'Continuous',
        'Slide show',
        'Auto scroll',
      ].includes(key)
    )
      el('ink-text').blur();
    if (
      privateMarks() &&
      (modes[key] ||
        [
          'Password',
          'Request signature',
          'Extract pages',
          'Share',
          'Link',
          'Signature field',
          'Attachment',
          'Header & footer',
          'Reflow',
          'Tables',
          'Fill forms',
        ].includes(key))
    ) {
      dialog(
        'Export redacted first',
        'These commands could retain covered text. Export and reopen the image-only copy first.',
      );
      return;
    }
    if (key === 'Hide comments') {
      mute(!panel.classList.contains('rb-muted'));
      return;
    }
    if (!['Page', 'Home'].includes(tab)) mute(false);
    if (marks[key]) {
      panel.querySelector<HTMLButtonElement>('[data-ink="' + marks[key] + '"]')!.click();
      return;
    }
    if (modes[key]) {
      route(key);
      return;
    }
    if (
      [
        'Print',
        'Find',
        'Reader',
        'Translate',
        'Double',
        'Continuous',
        'Auto scroll',
        'Slide show',
        'Screenshot',
        'Flatten',
        'Enhance scan',
        'Export redacted',
      ].includes(key)
    ) {
      if (
        key === 'Export redacted' &&
        !api.sheets().some((p) => p.ink?.some((m) => m.tool === 'redact'))
      ) {
        api.info('Mark private areas first.');
        return;
      }
      if (
        ['Flatten', 'Enhance scan', 'Export redacted'].includes(key) &&
        !window.confirm(
          'Download an image-only PDF of the visible pages? Searchable text will be lost. Review the copy before sharing.',
        )
      )
        return;
      run((s) => reader(key, s));
      return;
    }
    if (
      ['Header & footer', 'Signature field', 'Request signature', 'Link', 'Attachment'].includes(
        key,
      )
    ) {
      fields(key);
      return;
    }
    if (
      [
        'Check',
        'Cross',
        'Square',
        'Dot',
        'Note',
        'Stamp',
        'Underline',
        'Strike',
        'Text box',
      ].includes(key)
    ) {
      place(key);
      return;
    }
    if (['Rotate left', 'Rotate right', 'Extract pages', 'Delete pages'].includes(key)) {
      if (tab === 'Page' && !range.reportValidity()) return;
      const pages = api.sheets(),
        items = chosen.size ? [...chosen].sort((a, b) => a - b) : [page.selectedIndex];
      if (!chosen.size) {
        range.setCustomValidity('Select pages first.');
        range.reportValidity();
        return;
      }
      if (key === 'Extract pages') {
        dialog(key, 'Preparing selected pages…');
        run(async (s) => {
          download(
            await snapshot(
              s,
              items.map((i) => pages[i]!),
            ),
            'selected.pdf',
          );
          popup.close();
        });
        return;
      }
      if (key === 'Delete pages') {
        if (items.length === pages.length) {
          dialog('Keep one page', 'To close the document use × in the title bar.');
          return;
        }
        if (
          !window.confirm(
            'Remove ' + items.length + ' selected page(s) and their marks from this workspace?',
          )
        )
          return;
      }
      pageHistory.push({
        sheets: pages.slice(),
        turns: pages.map((p) => p.turn),
        chosen: items.slice(),
        bookmarks: [...bookmarks],
        index: page.selectedIndex,
      });
      if (pageHistory.length > 15) pageHistory.shift();
      if (key === 'Delete pages') {
        for (const i of items.reverse()) {
          bookmarks.delete(pages[i]!);
          pages.splice(i, 1);
        }
        chosen.clear();
        range.value = '';
      } else
        for (const i of items)
          pages[i]!.turn = (pages[i]!.turn + (key === 'Rotate left' ? 270 : 90)) % 360;
      // Keep focus, range and ribbon in place while the preview refreshes.
      api.reload();
      selectRange();
      return;
    }
    switch (key) {
      case 'Undo pages': {
        const last = pageHistory.pop();
        if (!last) return;
        const sheets = api.sheets();
        sheets.splice(0, sheets.length, ...last.sheets);
        sheets.forEach((s, i) => (s.turn = last.turns[i]!));
        last.bookmarks.forEach((s) => bookmarks.add(s));
        api.reload();
        if (page.selectedIndex !== last.index) api.jump(last.index);
        range.value = last.chosen.map((i) => i + 1).join(',');
        range.dispatchEvent(new Event('input'));
        sync();
        return;
      }
      case 'Batch print':
        dialog(
          key,
          'Print all pages in the workspace in order. Add more PDFs to append them, then choose Batch print again.',
        );
        body.append(
          button('Add PDFs', () => {
            popup.close();
            el('pages-picker').click();
          }),
          button('Preview all pages', () => dispatch('Print')),
        );
        return;
      case 'Bookmarks': {
        dialog(key, 'Bookmarks stay in this workspace until the file closes.');
        const here = api.sheets()[page.selectedIndex]!;
        body.append(
          button(bookmarks.has(here) ? 'Remove bookmark' : 'Bookmark this page', () => {
            if (bookmarks.has(here)) bookmarks.delete(here);
            else bookmarks.add(here);
            dispatch(key);
          }),
        );
        api.sheets().forEach((sheet, i) => {
          if (bookmarks.has(sheet))
            body.append(
              button('Go to page ' + (i + 1), () => {
                popup.close();
                api.jump(i);
              }),
            );
        });
        return;
      }
      case 'Single':
        zoom.value = 'fit';
        zoom.dispatchEvent(new Event('change'));
        api.toggle(false);
        return;
      case 'Fit page':
      case 'Fit width':
      case 'Actual size':
        zoom.value = key === 'Fit page' ? 'fit' : key === 'Fit width' ? 'width' : '100';
        zoom.dispatchEvent(new Event('change'));
        return;
      case 'Select all':
      case 'Clear selection':
        range.value = key === 'Select all' ? '1-' + api.sheets().length : '';
        range.dispatchEvent(new Event('input'));
        return;
      case 'New file':
        window.open('/tools/pdf-editor/', '_blank', 'noopener');
        return;
      case 'Insert pages':
        el('pages-picker').click();
        return;
      case 'Manage comments':
        if (el<HTMLButtonElement>('ink-manage').disabled) api.info('No new marks on this page.');
        else manage.click();
        return;
      case 'Mark redaction':
        el('rb-redact').click();
        api.info(
          'Drag over private content. Save PDF will export an image-only copy. Review it before sharing.',
        );
        return;
      case 'OCR':
        el('ink-ocr').click();
        return;
      case 'Paragraph':
        el('ink-paragraph').click();
        return;
      case 'Edit text':
      case 'Edit object':
      case 'Add image':
        if (key === 'Add image') el('ink-content').dataset.start = 'image';
        el('ink-content').click();
        return;
      case 'Tables':
      case 'Reflow':
      case 'Fill forms':
        el('ink-layout').dataset.start =
          key === 'Tables' ? 'table' : key === 'Reflow' ? 'design' : 'form';
        el('ink-layout').click();
        return;
      case 'Password':
        protectCopy();
        return;
      case 'Clean PDF':
      case 'All tools':
        window.open(
          key === 'Clean PDF' ? '/tools/pdf-cleaner/' : '/categories/pdf/',
          '_blank',
          'noopener',
        );
        return;
      case 'Share':
        dialog(key, 'Preparing an edited copy…');
        run(async (s) => {
          const file = await snapshot(s);
          dialog(
            'Share',
            'Choose who receives this copy. Check private information before sharing.',
          );
          const payload = { files: [file] };
          if (navigator.canShare?.(payload))
            body.append(
              button(
                'Share PDF',
                () => void navigator.share(payload).catch(() => api.info('Share cancelled.')),
              ),
            );
          body.append(button('Download PDF', () => download(file, file.name)));
        });
        return;
      case 'Files':
        dialog('Files');
        for (const name of ['New file', 'Insert pages', 'Print', 'Share', 'Document properties'])
          body.append(
            button(name, () => {
              popup.close();
              setTimeout(() => dispatch(name), 0);
            }),
          );
        body.append(
          button('Save as PDF', () => {
            if (api.sheets().some((p) => p.ink?.some((m) => m.tool === 'redact'))) {
              dispatch('Export redacted');
              return;
            }
            dialog('Save as PDF', 'Preparing edited copy…');
            run(async (s) => {
              download(await snapshot(s), 'edited.pdf');
              popup.close();
            });
          }),
        );
        return;
      case 'Settings': {
        dialog('Customize tools', 'Choose commands for the ribbon. Changes apply to this session.');
        const checks = node('div', 'rb-checks');
        for (const name of new Set(Object.values(groups).flat().join('|').split(/[,|]/))) {
          const check = node('input'),
            label = node('label');
          check.type = 'checkbox';
          check.checked = !hidden.has(name);
          check.onchange = () => {
            if (check.checked) hidden.delete(name);
            else hidden.add(name);
            show(tab);
          };
          label.append(check, name);
          checks.append(label);
        }
        body.append(
          button('Restore all', () => {
            hidden.clear();
            show(tab);
            dispatch('Settings');
          }),
          checks,
        );
        return;
      }
      case 'Document properties':
        dialog(
          key,
          api.sheets().length +
            ' pages · ' +
            api
              .files()
              .map((f) => f.name + ' (' + (f.size / 1000).toFixed(1) + ' KB)')
              .join(' · ') +
            ' · ' +
            api.sheets().reduce((n, p) => n + (p.ink?.length ?? 0), 0) +
            ' new marks',
        );
        return;
      case 'Shortcuts':
        dialog(
          key,
          'Ctrl + F finds text. Ctrl + S saves your edits. Ctrl + P prints. Use Page Up and Page Down in the document. Select a mark and press arrow keys to move it or + and − to resize. Escape restores hidden tools.',
        );
        return;
      case 'Mobile':
        dialog(
          key,
          'Open Sarkari247.com in your phone browser. Swipe the ribbon sideways for more tools. Use the browser menu to add the site to your home screen.',
        );
        return;
      case 'Updates':
        dialog(
          key,
          'Save your work before reloading. The browser checks for site updates when you reopen the editor.',
        );
        return;
      case 'About':
        dialog(
          key,
          'Sarkari247 PDF Editor · Vijay Raghuwanshi. Files are processed on this device. Drawn signatures have no certificate.',
        );
        return;
      default:
        dialog(
          'User guide',
          'Choose a tab, then a command. Drag to draw. Select moves and resizes new marks. Double-click text to edit it. Page lets you select thumbnails or enter ranges. Click a page in reading view to resume editing. Hide comments only affects the preview. Save PDF includes every mark. For sensitive content use Mark redaction and Export redacted, then review the downloaded image-only copy. Save before switching tools.',
        );
    }
  }
  el('pages-mode').addEventListener(
    'change',
    (e) => {
      if (panel.hidden || !privateMarks()) return;
      e.stopImmediatePropagation();
      el<HTMLSelectElement>('pages-mode').value = 'annotate';
      dialog(
        'Export redacted first',
        'Use Protect → Export redacted, then open the downloaded copy in the next tool.',
      );
    },
    true,
  );
  for (const id of ['pages-run', 'ink-layout']) {
    el(id).addEventListener(
      'click',
      (e) => {
        if (
          panel.hidden ||
          el('pages-desk').hidden ||
          !api.sheets().some((p) => p.ink?.some((m) => m.tool === 'redact'))
        )
          return;
        e.stopImmediatePropagation();
        dispatch('Export redacted');
      },
      true,
    );
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && popup.open && !e.defaultPrevented) {
      popup.close();
      return;
    }
    if (
      panel.hidden ||
      el('pages-desk').hidden ||
      document.querySelector('dialog[open]') ||
      panel.closest('[inert]')
    )
      return;
    if (e.key === 'Escape' && !restore.hidden) toggleFocus();
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (!['s', 'p', 'f'].includes(k)) return;
    e.preventDefault();
    if (k === 's') {
      el('ink-text').blur();
      el(el('pages-download').hidden ? 'pages-run' : 'pages-download').click();
    } else dispatch(k === 'p' ? 'Print' : 'Find');
  });
  return {
    scale(p: number) {
      slider.value = String(Math.round(p));
    },
    page() {
      sync();
    },
    reset() {
      pageHistory.length = 0;
      for (const mark of bookmarks) if (!api.sheets().includes(mark)) bookmarks.delete(mark);
      if (popup.open) popup.close();
      controller?.abort();
      mute(false);
      if (!restore.hidden) toggleFocus();
      chosen.clear();
      range.value = '';
      range.setCustomValidity('');
      if (tab === 'Page') previousThumbs = !thumbs.hidden;
      show('Home');
    },
  };
}
