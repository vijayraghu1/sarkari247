const element = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const canvas = element<HTMLCanvasElement>('pdfcraft');
const picker = element<HTMLInputElement>('studio-picker');
const app = element('studio-app');
const start = element('studio-start');
const status = element('studio-status');
const stage = element('studio-stage');
const loading = element('studio-loading');
const hint = element('studio-hint');
const progress = loading.querySelector('progress')!;
const error = element('studio-error');
const full = element('studio-full');
const drop = element('studio-drop');
const more = element('studio-more');
const quick = element('quick');
const edit = element<HTMLButtonElement>('quick-edit');
const choose = element<HTMLButtonElement>('quick-open');
let current: File | undefined;
let dispose = () => {};
function workspace() {
  start.hidden = true;
  app.hidden = false;
  full.hidden = !document.fullscreenEnabled;
  window.scrollTo(0, 0);
}
async function preview(file: File) {
  workspace();
  if (!element('studio-reader').hidden) element('sr-close').click();
  dispose();
  current = file;
  snapshots.clear();
  remember(file);
  status.textContent = 'Opening ' + file.name + '…';
  edit.textContent = 'Advanced editor';
  edit.title = 'Open this PDF in the full editor (about 55 MB on first use)';
  element('sr-close').textContent = 'Back to preview';
  element('q-empty').hidden = true;
  let port: Worker | undefined;
  try {
    // Fetch the parser in parallel with the viewer only after a file is selected.
    port = new Worker(element('q-paper').dataset.parser!, { type: 'module' });
    const viewer = await import('./pdf-studio-preview');
    if (!initializing && current === file)
      dispose = viewer.view(file, port, (changed, saved) => {
        dirty = changed;
        if (saved) {
          current = saved;
          snapshots.clear();
          remember(saved);
        }
        edit.disabled = changed;
        choose.disabled = changed;
        (read as HTMLButtonElement).disabled = changed;
      });
    else port.terminate();
  } catch {
    port?.terminate();
    if (!ready && current === file)
      status.textContent = 'Preview unavailable. Reopen the file or try Advanced editor.';
  }
}
edit.onclick = () => void launch();
choose.onclick = element('q-pick').onclick = () => picker.click();
const path = '/pdf-studio/engine-0.23.2-s7/runtime.js';
let dirty = false,
  ready = false,
  starting = false,
  opening = false,
  failed = false;
let request: AbortController | undefined;
let initializing = false;
let attempts = 0;
let timeout = 0;
let latest = '';
let saveFailed = false;
const downloads = element<HTMLDetailsElement>('studio-files');
const historyList = element('studio-history');
const recent: { link: HTMLAnchorElement; size: number }[] = [];
document.addEventListener('pointerdown', (event) => {
  if (!downloads.contains(event.target as Node)) downloads.open = false;
});
const exportTypes = new Map(
  Object.entries({
    pdf: 'application/pdf',
    txt: 'text/plain;charset=utf-8',
    md: 'text/markdown;charset=utf-8',
    html: 'text/html;charset=utf-8',
    htm: 'text/html;charset=utf-8',
    rtf: 'application/rtf',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    tif: 'image/tiff',
    tiff: 'image/tiff',
    csv: 'text/csv;charset=utf-8',
    xfdf: 'application/vnd.adobe.xfdf',
    fdf: 'application/vnd.fdf',
    xml: 'application/xml',
    xdp: 'application/vnd.adobe.xdp+xml',
  }),
);
const retry = element('studio-retry');
let slow = 0;
function watch(loaded = 0, total = 0, part?: number) {
  clearTimeout(timeout);
  clearTimeout(slow);
  retry.hidden = true;
  const percent = total ? Math.floor((loaded * 100) / total) : 0;
  progress.hidden = false;
  progress.value = percent;
  stage.textContent = percent === 100 ? 'Preparing editor…' : 'Loading editor · ' + percent + '%';
  hint.textContent = part
    ? 'Retrying part ' + part + '…'
    : total
      ? (loaded / 1e6).toFixed(1) +
        ' of ' +
        (total / 1e6).toFixed(1) +
        ' MB compressed · You can keep reading.'
      : 'You can open and read a PDF while the editor loads.';
  slow = window.setTimeout(() => {
    hint.textContent = 'Still loading. Keep reading or retry the editor.';
    retry.hidden = false;
  }, 18000);
  timeout = window.setTimeout(
    () => fail('Loading stalled. Check the connection and retry.'),
    150000,
  );
}
retry.onclick = () => {
  if (initializing) {
    location.reload();
    return;
  }
  request?.abort();
  starting = false;
  void launch();
};
const read = element('studio-read'),
  snapshots = new Map<string, File>();
function remember(file: File) {
  snapshots.delete(file.name);
  snapshots.set(file.name, file);
  if (snapshots.size > 4) snapshots.delete(snapshots.keys().next().value!);
  read.hidden = false;
}
read.onclick = async () => {
  try {
    const reader = await import('./pdf-studio-reader');
    if (!initializing || ready) reader.show(snapshots);
  } catch {
    status.textContent = 'Reader unavailable. Check the connection and retry.';
  }
};
window.addEventListener(
  'keydown',
  (event) => {
    if ((!ready && !current) || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey)
      return;
    const key = event.key.toLowerCase();
    if (key === 's' && current && dirty) {
      event.preventDefault();
      element('q-save').click();
      return;
    }
    if (
      key === 'f' &&
      !read.hidden &&
      (current || document.activeElement === canvas || !element('studio-reader').hidden)
    ) {
      event.preventDefault();
      if (current || !element('studio-reader').hidden) {
        event.stopImmediatePropagation();
        read.click();
      }
    }
    if (key === 'j') event.stopImmediatePropagation();
  },
  true,
);
function fail(message: string) {
  if (ready || failed) return;
  failed = true;
  clearTimeout(slow);
  retry.hidden = false;
  clearTimeout(timeout);
  request?.abort();
  if (initializing) retry.textContent = 'Reload and retry';
  loading.hidden = false;
  delete quick.dataset.loading;
  if (!initializing && quick.querySelector('[data-mark=text][aria-pressed=true]'))
    element('q-text-tools').hidden = false;
  if (!initializing && !element('quick-tools').hidden) element('q-actions').hidden = false;
  stage.textContent = 'PDF Studio could not start';
  progress.hidden = true;
  hint.textContent = message;
}
function handoff(name: string, bytes: ArrayBuffer) {
  canvas.dispatchEvent(new CustomEvent('pdfcraft:open', { detail: { name, bytes } }));
  canvas.focus();
}
async function open(file: File) {
  if (!ready && dirty) {
    status.textContent = 'Save or undo your edits first.';
    return;
  }
  if (opening || (initializing && !ready)) return;
  opening = true;
  try {
    const target = app.hidden ? error : status;
    target.textContent = '';
    if (!file.size || file.size > 512 * 1024 * 1024) {
      target.textContent = 'Choose a nonempty PDF up to 512 MiB.';
      return;
    }
    const header = await file.slice(0, 1024).text();
    if (!header.includes('%PDF-')) {
      target.textContent = 'This file has no PDF header. Choose another PDF.';
      return;
    }
    if (initializing && !ready) {
      current = file;
      return;
    }
    if (ready) {
      if (!element('studio-reader').hidden) element('sr-close').click();
      handoff(file.name, await file.arrayBuffer());
      remember(file);
    } else void preview(file);
  } catch {
    (app.hidden ? error : status).textContent =
      'Could not read this file. Select a local copy and try again.';
  } finally {
    opening = false;
  }
}
async function launch() {
  if (starting || dirty) return;
  starting = true;
  failed = false;
  const work = new AbortController();
  request = work;
  workspace();
  edit.hidden = true;
  element('q-actions').hidden = true;
  element('q-text-tools').hidden = true;
  quick.dataset.loading = 'true';
  loading.hidden = false;
  watch();
  try {
    if (!window.DecompressionStream || !window.WebAssembly?.compileStreaming) {
      fail('Use a current browser with WebAssembly and gzip support.');
      return;
    }
    const suffix = attempts++ ? '?retry=' + attempts : '';
    const runtime = await import(/* @vite-ignore */ path + suffix);
    const binding = path.replace('runtime.js', 'app.js') + suffix;
    const [module, bindings] = await Promise.all([
      runtime.prepare(watch, work.signal),
      import(/* @vite-ignore */ binding),
    ]);
    if (work.signal.aborted) return;
    clearTimeout(timeout);
    clearTimeout(slow);
    retry.hidden = true;
    // Never dismiss the reader (and its unsaved highlights) mid-session.
    const reader = element('studio-reader');
    if (!reader.hidden) {
      stage.textContent = 'Editor ready';
      hint.textContent = 'Export any highlights, then close the reader to start editing.';
      await new Promise<void>((resolve) => {
        const observer = new MutationObserver(() => {
          if (reader.hidden) {
            observer.disconnect();
            resolve();
          }
        });
        observer.observe(reader, { attributes: true, attributeFilter: ['hidden'] });
      });
    }
    initializing = true;
    stage.textContent = 'Starting the editor…';
    hint.textContent = 'Preparing graphics…';
    dispose();
    quick.hidden = choose.hidden = read.hidden = true;
    canvas.hidden = false;
    status.textContent = '';
    timeout = window.setTimeout(
      () => fail('Graphics startup timed out. Retry or use the lighter editor.'),
      60000,
    );
    await bindings.default({ module_or_path: module });
  } catch {
    if (!work.signal.aborted)
      fail(
        initializing
          ? 'Could not start graphics. Check available memory.'
          : 'Download interrupted. Check your connection and retry.',
      );
  }
}
canvas.addEventListener('pdfcraft:ready', () => {
  if (ready || failed) return;
  clearTimeout(timeout);
  ready = true;
  clearTimeout(slow);
  loading.hidden = true;
  full.hidden = !document.fullscreenEnabled;
  more.hidden = false;
  canvas.focus();
  const file = current;
  current = undefined;
  if (file && !opening) void open(file);
});
canvas.addEventListener('pdfcraft:failed', () =>
  fail('Check that hardware acceleration is enabled, or try another browser.'),
);
canvas.addEventListener('webglcontextlost', () => {
  if (!ready) fail('Graphics support is unavailable. Try the lighter editor.');
  else status.textContent = 'Graphics interrupted. Keep this tab open while your browser recovers.';
});
canvas.addEventListener('pdfcraft:dirty', (event) => {
  dirty = Boolean((event as CustomEvent).detail.dirty);
  status.textContent = dirty
    ? 'Unsaved changes'
    : latest
      ? 'Save prepared. Check Downloads or download again.'
      : '';
});
canvas.addEventListener('pdfcraft:save', (event) => {
  const { name, bytes } = (event as CustomEvent).detail;
  try {
    if (!(bytes instanceof ArrayBuffer || bytes instanceof Uint8Array) || !bytes.byteLength)
      throw new Error();
    const isPdf =
      new TextDecoder().decode(
        new Uint8Array(
          bytes instanceof ArrayBuffer ? bytes : bytes.buffer,
          bytes instanceof ArrayBuffer ? 0 : bytes.byteOffset,
          Math.min(5, bytes.byteLength),
        ),
      ) === '%PDF-';
    const safeName = String(name || 'document')
      .replace(/[<>:"/\\|?*\p{Cc}\p{Cf}]/gu, '_')
      .trim();
    const ext = isPdf ? 'pdf' : (safeName.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase() ?? '');
    const type = exportTypes.get(ext);
    if (!type || (!isPdf && ext === 'pdf')) throw new Error();
    const blob = new Blob([bytes as BlobPart], { type });
    const link = element<HTMLAnchorElement>('studio-download');
    latest = URL.createObjectURL(blob);
    link.href = latest;
    link.download =
      (safeName.replace(isPdf ? /\.pdf$/i : /\.[^.]+$/, '').slice(0, 180) || 'document') +
      '.' +
      ext;
    const item = document.createElement('a');
    item.href = latest;
    item.download = item.textContent = link.download;
    historyList.querySelector('p')!.after(item);
    recent.unshift({ link: item, size: blob.size });
    let total = recent.reduce((sum, r) => sum + r.size, 0);
    while (recent.length > 1 && (recent.length > 20 || total > 64 * 1024 * 1024)) {
      const removed = recent.pop()!;
      total -= removed.size;
      removed.link.remove();
      setTimeout(() => URL.revokeObjectURL(removed.link.href), 30000);
    }
    downloads.hidden = recent.length < 2;
    if (isPdf) remember(new File([blob], link.download, { type: blob.type }));
    link.textContent = isPdf ? 'Download saved PDF' : 'Download ' + ext.toUpperCase();
    status.textContent = dirty ? 'Unsaved changes' : 'Check Downloads for your local copy.';
    link.hidden = false;
    link.click();
    if (isPdf) saveFailed = false;
  } catch {
    if (/\.pdf$/i.test(String(name))) saveFailed = true;
    status.textContent = 'Download failed. Check the export format and try again.';
  }
});
window.addEventListener('beforeunload', (e) => {
  if (dirty || saveFailed) {
    e.preventDefault();
  }
});
element('studio-close').onclick = () => window.location.reload();
full.onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await app.requestFullscreen();
    (ready ? canvas : element('q-paper')).focus();
  } catch {
    status.textContent = 'Full screen unavailable.';
  }
};
document.addEventListener('fullscreenchange', () => {
  full.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
});
element('studio-open').onclick = more.onclick = () => picker.click();
picker.onchange = () => {
  const file = picker.files?.[0];
  picker.value = '';
  if (file) void open(file);
};
element('studio-launch').onclick = () => {
  workspace();
  element('q-pick').focus();
};
drop.ondragover = (e) => {
  e.preventDefault();
  drop.classList.add('drag');
};
drop.ondragleave = () => drop.classList.remove('drag');
drop.ondrop = (e) => {
  e.preventDefault();
  drop.classList.remove('drag');
  const files = e.dataTransfer?.files;
  if (files?.length === 1) void open(files[0]!);
  else error.textContent = 'Drop one PDF here. Open more tabs after launch.';
};
quick.ondragover = (event) => event.preventDefault();
quick.ondrop = (event) => {
  event.preventDefault();
  const files = event.dataTransfer?.files;
  if (files?.length === 1) void open(files[0]!);
  else status.textContent = 'Drop one PDF at a time.';
};
// Enter the lightweight workspace without fetching the editing engine.
if (location.hash === '#launch') {
  history.replaceState(history.state, '', location.pathname + location.search);
  workspace();
  element('q-pick').focus();
}
export {};
