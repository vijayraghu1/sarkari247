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
const path = '/pdf-studio/engine-0.23.2/runtime.js';
let dirty = false,
  ready = false,
  starting = false,
  opening = false,
  failed = false;
let pending: File | undefined;
let timeout = 0;
let latest = '';
function fail(message: string) {
  if (ready || failed) return;
  failed = true;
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
    const target = ready ? status : error;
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
    if (ready) handoff(file.name, await file.arrayBuffer());
    else void launch(file);
  } catch {
    (ready ? status : error).textContent =
      'Could not read this file. Select a local copy and try again.';
  } finally {
    opening = false;
  }
}
async function launch(file?: File) {
  if (starting) return;
  starting = true;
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
    const runtime = await import(/* @vite-ignore */ path);
    await runtime.launch((part: number, total: number) => {
      progress.value = part;
      stage.textContent =
        part === total
          ? 'Starting the editor…'
          : 'Loading PDF Studio · ' + Math.round((part / total) * 100) + '%';
    });
    if (!ready && !failed)
      timeout = window.setTimeout(
        () =>
          fail(
            'The editor took too long to start. Check graphics acceleration or try another browser.',
          ),
        45000,
      );
  } catch {
    fail('Check your connection and available memory. Close Studio and try again.');
  }
}
canvas.addEventListener('pdfcraft:ready', () => {
  if (ready || failed) return;
  clearTimeout(timeout);
  ready = true;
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
  status.textContent = dirty ? 'Unsaved changes' : '';
});
canvas.addEventListener('pdfcraft:save', (event) => {
  const { name, bytes } = (event as CustomEvent).detail;
  try {
    if (!(bytes instanceof ArrayBuffer || bytes instanceof Uint8Array) || !bytes.byteLength)
      throw new Error();
    const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
    const link = element<HTMLAnchorElement>('studio-download');
    const previous = latest;
    latest = URL.createObjectURL(blob);
    if (previous) setTimeout(() => URL.revokeObjectURL(previous), 30000);
    link.href = latest;
    link.download =
      (String(name || 'document')
        .replace(/[<>:"/\\|?*]/g, '_')
        .replace(/\.pdf$/i, '')
        .slice(0, 190) || 'document') + '.pdf';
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
    canvas.focus();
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
export {};
