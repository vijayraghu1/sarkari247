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
  edit.textContent = 'Edit PDF';
  edit.title = 'Open this PDF in the full editor (about 55 MB on first use)';
  element('sr-close').textContent = 'Back to preview';
  element('q-empty').hidden = true;
  try {
    const viewer = await import('./pdf-studio-preview');
    if (!starting && current === file) dispose = viewer.view(file);
  } catch {
    if (!starting && current === file)
      status.textContent = 'Preview unavailable. Reopen the file or try Edit PDF.';
  }
}
edit.onclick = () => void launch(current);
choose.onclick = element('q-pick').onclick = () => picker.click();
const path = '/pdf-studio/engine-0.23.2-s3/runtime.js';
let dirty = false,
  ready = false,
  starting = false,
  opening = false,
  failed = false;
let pending: File | undefined;
let timeout = 0;
let latest = '';
const retry = element('studio-retry');
let slow = 0;
function watch(part: number) {
  clearTimeout(timeout);
  clearTimeout(slow);
  if (ready || failed) return;
  retry.hidden = true;
  hint.textContent =
    'Loading part ' + (part + 1) + ' of ' + progress.max + '. About 55 MB on first use.';
  slow = window.setTimeout(() => {
    hint.textContent =
      'Still waiting for part ' + (part + 1) + '. Slow connection? Keep this tab open or retry.';
    retry.hidden = false;
  }, 15000);
  timeout = window.setTimeout(
    () => fail('No progress for two minutes. Check the connection and retry.'),
    120000,
  );
}
retry.onclick = () => location.reload();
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
    if (ready || !starting) reader.show(snapshots);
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
  pending = undefined;
  loading.hidden = false;
  stage.textContent = 'PDF Studio could not start';
  progress.hidden = true;
  hint.textContent = message;
}
function handoff(name: string, bytes: ArrayBuffer) {
  canvas.dispatchEvent(new CustomEvent('pdfcraft:open', { detail: { name, bytes } }));
  canvas.focus();
}
async function open(file: File) {
  if (opening || failed || (starting && !ready)) return;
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
    if (starting && !ready) return;
    if (ready) {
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
async function launch(file?: File) {
  if (starting) return;
  starting = true;
  canvas.hidden = false;
  if (!element('studio-reader').hidden) element('sr-close').click();
  dispose();
  current = undefined;
  quick.hidden = choose.hidden = edit.hidden = read.hidden = true;
  status.textContent = '';
  loading.hidden = false;
  element('sr-close').textContent = 'Back to editor';
  pending = file;
  start.hidden = true;
  app.hidden = false;
  window.scrollTo(0, 0);
  element('studio-close').focus();
  try {
    if (!('DecompressionStream' in window) || !('WebAssembly' in window)) {
      fail('Use a current browser with WebAssembly and gzip support.');
      return;
    }
    watch(0);
    const runtime = await import(/* @vite-ignore */ path);
    await runtime.launch((part: number, total: number) => {
      if (failed || ready) return;
      progress.max = total;
      if (part < total) watch(part);
      else {
        clearTimeout(timeout);
        clearTimeout(slow);
        timeout = window.setTimeout(
          () => fail('Graphics startup timed out. Retry or use the lighter editor.'),
          60000,
        );
        hint.textContent = 'Preparing graphics…';
      }
      progress.value = part;
      stage.textContent =
        part === total
          ? 'Starting the editor…'
          : 'Loading PDF Studio · ' + Math.round((part / total) * 100) + '%';
    });
    if (!ready && !failed) {
      clearTimeout(timeout);
      timeout = window.setTimeout(
        () =>
          fail(
            'The editor took too long to start. Check graphics acceleration or try another browser.',
          ),
        45000,
      );
    }
  } catch {
    fail('Check your connection and available memory. Close Studio and try again.');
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
  const file = pending;
  pending = undefined;
  if (file) void open(file);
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
    const report = !isPdf && /\.html?$/i.test(String(name));
    if (!isPdf && !report) throw new Error();
    const blob = new Blob([bytes as BlobPart], {
      type: report ? 'text/html;charset=utf-8' : 'application/pdf',
    });
    const link = element<HTMLAnchorElement>('studio-download');
    const previous = latest;
    latest = URL.createObjectURL(blob);
    if (previous) setTimeout(() => URL.revokeObjectURL(previous), 30000);
    link.href = latest;
    link.download =
      (String(name || 'document')
        .replace(/[<>:"/\\|?*]/g, '_')
        .replace(/\.(pdf|html?)$/i, '')
        .slice(0, 190) || 'document') + (report ? '.html' : '.pdf');
    if (isPdf) remember(new File([blob], link.download, { type: blob.type }));
    link.textContent = report ? 'Download HTML report' : 'Download saved PDF';
    status.textContent = 'Check Downloads for your local copy.';
    link.hidden = false;
    link.click();
  } catch {
    dirty = true;
    status.textContent = 'Download failed. Please save again.';
  }
});
window.addEventListener('beforeunload', (e) => {
  if (dirty) {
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
element('studio-launch').onclick = () => void launch();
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
