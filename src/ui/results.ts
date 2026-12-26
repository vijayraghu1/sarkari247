import { fileSize } from './logic';
import { sharedMode } from './shared';

const saved = new Map<Blob, { name: string; url: string; downloadOnly: boolean }>();
const limit = 50_000_000;
const controls = new WeakMap<HTMLElement, HTMLElement>();
const notices = new WeakMap<Blob, HTMLElement>();
const get = (id: string) => document.getElementById(id)!;
const size = () => Array.from(saved.keys()).reduce((sum, file) => sum + file.size, 0);

export const zipAvif = /Firefox\//.test(navigator.userAgent);
export function offerResult(anchor: HTMLAnchorElement, blob?: Blob, downloadOnly = false) {
  controls.get(anchor)?.remove();
  controls.delete(anchor);
  if (!blob || blob.size > limit || sharedMode()) return;
  const control = document.createElement('div');
  control.className = 'keep-result';
  const button = document.createElement('button');
  button.className = 'link';
  button.textContent = 'Keep in workspace';
  const note = document.createElement('span');
  note.setAttribute('role', 'status');
  button.onclick = () => {
    if (sharedMode()) return;
    if (!saved.has(blob)) {
      if (saved.size >= 8 || size() + blob.size > limit) {
        note.textContent = 'Workspace full. Remove a result to make room.';
        return;
      }
      saved.set(blob, {
        name: anchor.download,
        url: URL.createObjectURL(blob),
        downloadOnly,
      });
    }
    note.textContent = 'Kept in this tab until reload.';
    notices.set(blob, note);
    const open = document.createElement('a');
    open.href = '#workspace';
    open.textContent = 'View workspace';
    note.append(' ', open);
    get('saved-count').textContent = String(saved.size);
    get('saved-count').hidden = false;
  };
  control.append(button, note);
  anchor.after(control);
  controls.set(anchor, control);
}

function discard(blob: Blob) {
  const entry = saved.get(blob);
  if (entry) URL.revokeObjectURL(entry.url);
  const notice = notices.get(blob);
  if (notice) notice.replaceChildren();
  notices.delete(blob);
  saved.delete(blob);
}
export function attachResults(open: (file: File, view: string) => void, clearHistory: () => void) {
  const list = get('saved-items'),
    total = get('saved-total'),
    removeAll = get('saved-clear');
  function render() {
    list.replaceChildren();
    get('saved-count').textContent = String(saved.size);
    get('saved-count').hidden = !saved.size;
    removeAll.hidden = !saved.size;
    total.textContent = saved.size
      ? saved.size + ' of 8 · ' + fileSize(size()) + ' of 50 MB'
      : 'Choose “Keep in workspace” after creating a file. You can download it again or open it in another tool.';
    for (const [blob, { name, url, downloadOnly }] of Array.from(saved).reverse()) {
      const item = document.createElement('li');
      const info = document.createElement('div'),
        type = document.createElement('span'),
        title = document.createElement('strong'),
        bytes = document.createElement('small');
      type.className = 'result-type';
      type.textContent = name.split('.').pop()!.toUpperCase();
      title.textContent = name;
      bytes.textContent = fileSize(blob.size);
      info.append(title, bytes);
      const download = document.createElement('a');
      download.download = name;
      download.href = url;
      download.textContent = 'Download';
      download.setAttribute('aria-label', 'Download ' + name);
      const remove = document.createElement('button');
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', 'Remove ' + name);
      remove.onclick = () => {
        discard(blob);
        render();
        (list.querySelector('a') ?? get('saved-heading')).focus();
      };
      item.append(type, info);
      let routes: string[][] = [];
      if (!downloadOnly && blob.type === 'application/pdf' && blob.size <= 30000000)
        routes = [
          ['#organize', 'Organize pages'],
          ['#pdf-form', 'Fill form'],
          ['#protect-pdf', 'Protect PDF'],
          ['#pdf-cleaner', 'Clean PDF'],
          ['#merge', 'Merge PDF'],
          ['#compressPdf', 'Compress PDF'],
          ['#annotate', 'PDF editor'],
          ['#ocr', 'Recognize text'],
          ['#pdfText', 'Extract text'],
          ['#pdfWord', 'Convert to Word'],
          ['#stamp', 'Watermark'],
        ];
      else if (name.endsWith('.docx') && blob.size <= 12000000)
        routes = [['#word-pdf', 'Convert to PDF']];
      else if (blob.type.startsWith('image/') && blob.size <= 12000000)
        routes = [
          ['#compress', 'Compress'],
          ['#resize', 'Resize'],
          ['#crop', 'Crop & rotate'],
          ['#convert', 'Convert'],
          ['#check', 'Check file'],
          ['#images-pdf', 'Images to PDF'],
        ];
      else if (blob.type === 'text/plain' && blob.size <= 100000)
        routes = [['#text', 'Clean & count']];
      if (routes.length) {
        const select = document.createElement('select');
        select.setAttribute('aria-label', 'Open ' + name + ' in another tool');
        select.add(new Option('Open in…', ''));
        for (const [path, label] of routes) select.add(new Option(label, path));
        select.onchange = () => {
          const view = select.value;
          select.value = '';
          if (view && saved.has(blob)) open(new File([blob], name, { type: blob.type }), view);
        };
        item.append(select);
      }
      item.append(download, remove);
      list.append(item);
    }
  }
  function reset() {
    for (const blob of saved.keys()) discard(blob);
    get('recent-links').replaceChildren();
    get('recent-row').hidden = true;
    for (const note of document.querySelectorAll('.keep-result span')) note.textContent = '';
    render();
  }
  removeAll.onclick = () => {
    if (
      window.confirm(
        'Remove all kept results from this tab? Files already downloaded stay on your device.',
      )
    ) {
      for (const blob of saved.keys()) discard(blob);
      render();
      for (const note of document.querySelectorAll('.keep-result span')) note.textContent = '';
      get('saved-heading').focus();
    }
  };
  get('recent-clear').onclick = () => {
    clearHistory();
    get('recent-row').hidden = true;
    get('saved-heading').focus();
  };
  window.addEventListener('pagehide', reset);
  return {
    reset,
    show: (recent: HTMLElement[]) => {
      render();
      get('recent-row').hidden = !recent.length;
      get('recent-links').replaceChildren(
        ...recent.map((card) => {
          const a = document.createElement('a');
          a.href = card.querySelector<HTMLAnchorElement>('a.details')!.pathname;
          a.append(card.querySelector('.tile')!.cloneNode(true), card.dataset['name']!);
          return a;
        }),
      );
    },
  };
}
