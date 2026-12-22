import type { CleanOptions, CleanReport } from '../core/pdf-cleaner';
import { tools, recipeFor } from '../core/registry';
import { offerResult } from './results';
import { fileSize } from './logic';

type Result = {
  source: File;
  before: CleanReport;
  after?: CleanReport;
  blob?: Blob;
  error?: string;
};
export function attachCleaner() {
  const get = <T extends HTMLElement = HTMLButtonElement>(id: string) =>
    document.getElementById('clean-' + id) as T;
  const input = (id: string) => get<HTMLInputElement>(id);
  const picker = input('picker'),
    drop = get('drop'),
    download = get<HTMLAnchorElement>('download');
  let file: File | undefined, worker: Worker | undefined, timer: number | undefined;
  const note = (s: string, bad = false) => {
    get('status').textContent = s;
    get('status').classList.toggle('bad', bad);
  };
  function busy() {
    get('add').disabled = get('sample').disabled = get('options').inert = !!worker;
    get('run').disabled = !!worker || !file;
    get('cancel').hidden = !worker;
    get('clear').hidden = !file || !!worker;
  }
  function stop() {
    window.clearTimeout(timer);
    worker?.terminate();
    worker = undefined;
    busy();
  }
  function report(side: 'before' | 'after', data?: CleanReport) {
    for (const cell of get('report').querySelectorAll('[id^="clean-' + side + '-"]')) {
      const key = cell.id.slice(('clean-' + side + '-').length) as
        keyof CleanReport['counts'] | 'pages';
      cell.textContent = data ? String(key === 'pages' ? data.pages : data.counts[key]) : '—';
    }
    if (side === 'before') {
      get('fields').replaceChildren();
      get<HTMLDetailsElement>('details').open = false;
      get('details').hidden = !data?.fields.length;
      for (const [key, value] of data?.fields ?? []) {
        const label = document.createElement('dt'),
          text = document.createElement('dd');
        label.textContent = key;
        text.textContent = value;
        get('fields').append(label, text);
      }
      get('report').hidden = !data;
    }
  }
  function invalidate() {
    if (download.hasAttribute('href')) URL.revokeObjectURL(download.href);
    download.removeAttribute('href');
    download.hidden = true;
    offerResult(download);
    get('run').hidden = false;
    report('after');
    note('');
  }
  function reset() {
    file = undefined;
    stop();
    invalidate();
    report('before');
    picker.value = '';
    get('add').textContent = 'Choose PDF';
    get('sample').hidden = false;
    drop.classList.remove('compact', 'dragging');
    get('name').textContent = 'Drop a PDF here';
    get('info').textContent = 'One PDF · Up to 30 MB and 300 pages';
    for (const box of get('options').querySelectorAll('input')) box.checked = box.defaultChecked;
  }
  function run(source?: File, options?: CleanOptions) {
    if (worker) return;
    invalidate();
    if (source && (!source.size || source.size > 30000000)) {
      note('Choose a PDF up to 30 MB.', true);
      return;
    }
    note(options ? 'Cleaning and checking the copy…' : 'Inspecting this PDF on your device…');
    function fail(message: string) {
      stop();
      note(message, true);
    }
    try {
      tools.validate('pdf', 1, recipeFor(['T30']));
      const job = new Worker(new URL('./pdf-cleaner.worker.ts', import.meta.url), {
        type: 'module',
      });
      worker = job;
      busy();
      timer = window.setTimeout(() => fail('This file took too long. Try a smaller PDF.'), 90000);
      job.onerror = () => {
        if (worker === job) fail('Could not start the cleaner. Reload and try again.');
      };
      job.onmessage = ({ data }: MessageEvent<Result>) => {
        if (worker !== job) return;
        if (data.error) return fail(data.error);
        file = data.source;
        stop();
        get('name').textContent = file.name;
        get('info').textContent =
          fileSize(file.size) +
          ' · ' +
          data.before.pages +
          (data.before.pages === 1 ? ' page' : ' pages');
        get('sample').hidden = true;
        get('add').textContent = 'Replace PDF';
        drop.classList.add('compact');
        report('before', data.before);
        if (!data.blob || !data.after) {
          note(
            Object.values(data.before.counts).some(Boolean)
              ? 'Review what to remove, then clean a copy.'
              : 'No items found in the categories checked.',
          );
          return;
        }
        report('after', data.after);
        download.href = URL.createObjectURL(data.blob);
        download.hidden = false;
        download.textContent = 'Download clean PDF · ' + fileSize(data.blob.size);
        offerResult(download, data.blob);
        get('run').hidden = true;
        note(
          'Copy reopened and checked. ' +
            data.after.pages +
            (data.after.pages === 1 ? ' page retained.' : ' pages retained.'),
        );
      };
      job.postMessage({ source, options });
    } catch {
      fail('Could not start the PDF cleaner.');
    }
  }
  function add(f: File) {
    run(f);
  }
  function choose(files: FileList | null) {
    if (!files?.length) return;
    if (files.length !== 1) {
      note('Choose one PDF at a time.', true);
      return;
    }
    add(files[0]!);
  }
  get('add').onclick = () => picker.click();
  get('sample').onclick = () => run();
  picker.onchange = () => {
    choose(picker.files);
    picker.value = '';
  };
  drop.ondragover = (e) => {
    e.preventDefault();
    drop.classList.add('dragging');
  };
  drop.ondragleave = () => drop.classList.remove('dragging');
  drop.ondrop = (e) => {
    e.preventDefault();
    drop.classList.remove('dragging');
    choose(e.dataTransfer?.files ?? null);
  };
  get('options').onchange = invalidate;
  get('cancel').onclick = () => {
    stop();
    note('Cancelled. Your original PDF is unchanged.');
  };
  get('clear').onclick = reset;
  get('run').onclick = () => {
    if (file)
      run(file, {
        metadata: input('metadata').checked,
        links: input('links').checked,
        comments: input('comments').checked,
        bookmarks: input('bookmarks').checked,
      });
  };
  reset();
  return { add, reset };
}
