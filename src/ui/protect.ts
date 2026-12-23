import { passwordProblem } from '../core/pdf-password';
import { tools, recipeFor } from '../core/registry';
import { offerResult } from './results';
import { fileSize } from './logic';
import { runPdfTask } from './pdf-desk';

export function encrypt(source: File, password: string, signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<Blob>((resolve, reject) => {
    const worker = new Worker(new URL('./pdf-protect.worker.ts', import.meta.url), {
      type: 'module',
    });
    const stop = () => {
      worker.terminate();
      clearTimeout(timer);
      signal.removeEventListener('abort', fail);
    };
    const fail = () => {
      stop();
      reject(new Error('Protection failed.'));
    };
    const timer = setTimeout(fail, 120000);
    signal.addEventListener('abort', fail, { once: true });
    worker.onerror = fail;
    worker.onmessage = ({ data }) => {
      if (!(data.blob instanceof Blob) || !data.blob.size) return fail();
      stop();
      resolve(data.blob);
    };
    worker.postMessage({ source, password });
  });
}

export function attachProtect() {
  const get = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById('protect-' + id) as T;
  const btn = (id: string) => get<HTMLButtonElement>(id);
  const input = (id: string) => get<HTMLInputElement>(id);
  const picker = input('picker'),
    first = input('password'),
    second = input('confirm'),
    drop = get('drop'),
    img = get<HTMLImageElement>('image'),
    link = get<HTMLAnchorElement>('download');
  let file: File | undefined,
    count = 0,
    job: AbortController | undefined,
    viewer: AbortController | undefined;
  function note(text: string, bad = false) {
    get('status').textContent = text;
    get('status').classList.toggle('bad', bad);
  }
  function reveal(show: boolean) {
    first.type = second.type = show ? 'text' : 'password';
    btn('show').textContent = show ? 'Hide' : 'Show';
    btn('show').setAttribute('aria-pressed', String(show));
  }
  function forget() {
    first.value = second.value = '';
    reveal(false);
  }
  function busy(value: boolean) {
    get('fields').inert = value;
    btn('add').disabled = value;
    btn('run').disabled = value || !file;
    btn('cancel').hidden = !value;
  }
  function stop() {
    job?.abort();
    job = undefined;
    forget();
    busy(false);
  }
  function leave() {
    if (job || first.value || second.value) note('');
    stop();
  }
  function reset() {
    stop();
    viewer?.abort();
    viewer = undefined;
    file = undefined;
    count = 0;
    picker.value = '';
    if (img.hasAttribute('src')) URL.revokeObjectURL(img.src);
    img.removeAttribute('src');
    if (link.hasAttribute('href')) URL.revokeObjectURL(link.href);
    link.removeAttribute('href');
    offerResult(link);
    get('preview').hidden = img.hidden = link.hidden = btn('clear').hidden = true;
    get('fields').hidden = btn('run').hidden = false;
    btn('run').disabled = true;
    btn('add').textContent = 'Choose PDF';
    drop.classList.remove('compact', 'dragging');
    get('name').textContent = 'Drop a PDF here';
    get('info').textContent = 'One unprotected PDF · Up to 30 MB';
    note('');
  }
  async function preview(source: File) {
    viewer = new AbortController();
    const { signal } = viewer;
    get('preview').hidden = false;
    get('caption').textContent = 'Loading preview…';
    try {
      const { renderPdf } = await import('./pdf-render');
      signal.throwIfAborted();
      const { images } = await renderPdf(
        [source],
        [{ file: 0, index: 0, turn: 0 }],
        'formPreview',
        signal,
        () => {},
      );
      signal.throwIfAborted();
      img.src = URL.createObjectURL(images[0]!.blob);
      img.hidden = false;
      get('caption').textContent = 'First page · Original PDF';
    } catch {
      if (!signal.aborted)
        get('caption').textContent = 'Preview unavailable. Check the file name before continuing.';
    }
  }
  async function add(source: File) {
    if (job) return;
    if (
      file &&
      !link.hidden &&
      !confirm('Replace the current PDF? Download the protected copy first.')
    )
      return;
    if (!source.size || source.size > 30000000) {
      note('Choose a non-empty PDF up to 30 MB.', true);
      return;
    }
    if (file) reset();
    reveal(false);
    job = new AbortController();
    const { signal } = job;
    busy(true);
    note('Checking your PDF…');
    try {
      tools.validate('pdf', 1, recipeFor(['T29']));
      const result = await runPdfTask({ checkPdf: source }, signal);
      signal.throwIfAborted();
      file = source;
      count = result.count;
      drop.classList.add('compact');
      get('name').textContent = file.name;
      get('info').textContent =
        fileSize(file.size) + ' · ' + count + (count === 1 ? ' page' : ' pages');
      btn('add').textContent = 'Replace PDF';
      btn('clear').hidden = false;
      note('');
      void preview(source);
    } catch (e) {
      if (!signal.aborted)
        note(e instanceof Error ? e.message : 'Choose an unprotected PDF.', true);
    } finally {
      if (!signal.aborted) {
        job = undefined;
        busy(false);
      }
    }
  }
  btn('show').onclick = () => reveal(first.type === 'password');
  btn('generate').onclick = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    first.value = Array.from(crypto.getRandomValues(new Uint8Array(20)), (v) => chars[v % 64]).join(
      '',
    );
    second.value = '';
    reveal(true);
    first.select();
    note('Save the generated password and enter it again to confirm.');
  };
  first.oninput = second.oninput = () => {
    if (!job) note('');
  };
  btn('run').onclick = async () => {
    if (!file || job || !link.hidden) return;
    const password = first.value;
    const error = passwordProblem(password);
    if (error) {
      note(error, true);
      first.focus();
      return;
    }
    if (password !== second.value) {
      note('Passwords do not match. Enter the same password twice.', true);
      second.focus();
      return;
    }
    reveal(false);
    job = new AbortController();
    const { signal } = job;
    busy(true);
    note('Encrypting a copy on this device…');
    try {
      const blob = await encrypt(file, password, signal);
      signal.throwIfAborted();
      note('Checking the password and page count…');
      const { verifyProtected } = await import('./pdf-render');
      await verifyProtected(blob, password, count, signal);
      signal.throwIfAborted();
      forget();
      link.href = URL.createObjectURL(blob);
      link.textContent = 'Download protected PDF · ' + fileSize(blob.size);
      link.hidden = false;
      offerResult(link, blob, true);
      get('fields').hidden = btn('run').hidden = true;
      note('Verified · Password required to open. Store your password separately.');
      link.focus();
    } catch {
      if (!signal.aborted)
        note(
          'Could not create and verify a protected PDF. Check the connection for the first download, or try a smaller PDF.',
          true,
        );
    } finally {
      if (!signal.aborted) {
        job = undefined;
        busy(false);
      }
    }
  };
  second.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) btn('run').click();
  };
  btn('cancel').onclick = () => {
    stop();
    note('Cancelled. The original is unchanged.');
  };
  btn('clear').onclick = () => {
    reset();
    btn('add').focus();
  };
  btn('add').onclick = () => picker.click();
  picker.onchange = () => {
    const selected = picker.files?.[0];
    picker.value = '';
    if (selected) void add(selected);
  };
  drop.ondragover = (e) => {
    e.preventDefault();
    drop.classList.add('dragging');
  };
  drop.ondragleave = () => drop.classList.remove('dragging');
  drop.ondrop = (e) => {
    e.preventDefault();
    drop.classList.remove('dragging');
    const files = e.dataTransfer?.files;
    if (files?.length === 1 && files[0]) void add(files[0]);
    else note('Choose one PDF at a time.', true);
  };
  window.addEventListener('pagehide', reset);
  return { reset, add, leave };
}
