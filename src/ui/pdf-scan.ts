import type { Sheet, ScanWord } from '../core/pdf-pages';
import { direction, textFont } from './pdf-font';
import { renderPdf } from './pdf-render';
import { dialogZoom, editorSession } from './pdf-zoom';

function drawCorrection(canvas: HTMLCanvasElement, source: HTMLCanvasElement, word: ScanWord) {
  const ctx = canvas.getContext('2d')!;
  const w = Math.max(1, Math.min(Math.round(word.w * canvas.width), canvas.width));
  const h = Math.max(1, Math.min(Math.round(word.h * canvas.height), canvas.height));
  const x = Math.min(canvas.width - w, Math.round(word.x * canvas.width)),
    y = Math.min(canvas.height - h, Math.round(word.y * canvas.height));
  // Sample the surrounding paper, ignoring outliers such as a neighbouring stroke.
  const paper = source.getContext('2d')!;
  const samples: number[][] = [];
  for (const row of [Math.max(0, y - 2), Math.min(canvas.height - 1, y + h + 1)]) {
    const line = paper.getImageData(x, row, w, 1).data;
    for (let i = 0; i < line.length; i += 4) samples.push([line[i]!, line[i + 1]!, line[i + 2]!]);
  }
  const rgb = [0, 1, 2].map((i) => samples.map((s) => s[i]!).sort((a, b) => a - b)[w]!);
  ctx.fillStyle = 'rgb(' + rgb.join(',') + ')';
  const padding = Math.min(3, Math.max(1, Math.round(h * 0.035)));
  ctx.fillRect(x - padding, y - padding, w + 2 * padding, h + 2 * padding);
  if (!word.text) return;
  ctx.fillStyle = rgb.reduce((a, b) => a + b, 0) > 385 ? '#111111' : '#ffffff';
  ctx.font = textFont('Helvetica', 100);
  ctx.direction = direction(word.text);
  ctx.textAlign = 'left';
  const m = ctx.measureText(word.text);
  const ascent = m.actualBoundingBoxAscent,
    descent = m.actualBoundingBoxDescent;
  const scale = Math.min(
    w / Math.max(1, m.width, m.actualBoundingBoxLeft + m.actualBoundingBoxRight),
    h / Math.max(1, ascent + descent),
  );
  ctx.save();
  ctx.translate(
    x + Math.max(0, m.actualBoundingBoxLeft) * scale,
    y + (h + (ascent - descent) * scale) / 2,
  );
  ctx.scale(scale, scale);
  ctx.fillText(word.text, 0, 0);
  ctx.restore();
}

export async function editScan(
  source: File,
  sheet: Sheet,
  number: number,
  parent: AbortSignal,
  remaining: number,
) {
  const el = <T extends HTMLElement = HTMLButtonElement>(id: string) =>
    document.getElementById('scan-' + id) as T;
  const dialog = el<HTMLDialogElement>('editor'),
    canvas = el<HTMLCanvasElement>('image'),
    paper = el('paper');
  const list = el<HTMLSelectElement>('list'),
    find = el<HTMLInputElement>('find'),
    entry = el<HTMLInputElement>('text'),
    hits = el('hits');
  const controller = new AbortController(),
    { signal } = controller;
  const ctx = canvas.getContext('2d')!;
  let original = document.createElement('canvas'),
    width = 0,
    height = 0,
    words: ScanWord[] = [],
    initial: ScanWord[] = [],
    current = -1;
  let busy = false,
    result: File | undefined;
  const history: { index: number; value: string }[] = [];
  const status = (message: string) => {
    el('status').textContent = message;
  };
  const pending = () => current >= 0 && entry.value !== words[current]!.text;
  function refresh() {
    const dirty = pending();
    // Keep the current edit until Apply or Undo, even when tapping another word.
    find.disabled = list.disabled = dirty;
    el('fields').inert = hits.inert = busy;
    el('apply').disabled = !dirty;
    el('undo').disabled = !dirty && !history.length;
    el('done').disabled = busy || dirty || !history.length;
    el('run').disabled = busy || !!history.length || !width || pending();
    el('language').disabled = busy || !!history.length;
  }
  function choose(index: number, scroll = false) {
    hits.children[current]?.setAttribute('aria-pressed', 'false');
    current = index;
    list.value = String(index);
    entry.value = words[index]?.text ?? '';
    entry.disabled = index < 0;
    const button = hits.children[index];
    button?.setAttribute('aria-pressed', 'true');
    if (scroll) button?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    refresh();
  }
  function filter(preferred = -1) {
    const q = find.value.trim().toLowerCase();
    const choices = words.flatMap((word, i) =>
      word.text.toLowerCase().includes(q)
        ? [new Option(i + 1 + '. ' + (word.text || '(removed)').slice(0, 65), String(i))]
        : [],
    );
    list.replaceChildren(...choices);
    choose(preferred >= 0 ? preferred : choices.length ? Number(choices[0]!.value) : -1, !!q);
  }
  function repaint() {
    if (!width) return;
    ctx.drawImage(original, 0, 0);
    for (const [i, w] of words.entries())
      if (w.text !== initial[i]!.text) drawCorrection(canvas, original, w);
  }
  function show(found: ScanWord[]) {
    if (!found.length || found.length > 3500)
      throw new Error(
        'No usable words or more than 3,500 words on this page. Try another language or a smaller scan.',
      );
    initial = found;
    words = initial.map((w) => ({ ...w }));
    find.value = '';
    hits.replaceChildren();
    for (const [i, word] of words.entries()) {
      const button = document.createElement('button');
      button.tabIndex = -1;
      button.className = 'hit';
      button.title = word.text;
      button.setAttribute('aria-label', 'Edit word ' + (i + 1));
      button.style.left = word.x * 100 + '%';
      button.style.top = word.y * 100 + '%';
      button.style.width = word.w * 100 + '%';
      button.style.height = word.h * 100 + '%';
      button.onclick = () => {
        if (pending()) {
          status('Apply the current change or choose Undo before selecting another word.');
          return;
        }
        if (find.value) {
          find.value = '';
          filter(i);
        } else choose(i);
        entry.focus();
        entry.select();
      };
      hits.append(button);
    }
    el('fields').hidden = false;
    filter();
    status(words.length + ' text areas. Select a word to correct it.');
  }
  async function perform(task: () => Promise<void>) {
    if (busy) return;
    busy = true;
    refresh();
    try {
      await task();
    } catch (error) {
      if (!signal.aborted)
        status(error instanceof Error ? error.message : 'Could not edit this page.');
    } finally {
      busy = false;
      if (!signal.aborted) refresh();
    }
  }
  async function recognize() {
    const { recognize } = await import('./ocr');
    const data = await recognize(
      [source],
      [{ ...sheet, file: 0 }],
      el<HTMLSelectElement>('language').value,
      signal,
      status,
    );
    signal.throwIfAborted();
    show(data.positions[0] ?? []);
  }
  function update(i: number, value: string) {
    words[i]!.text = value;
    (hits.children[i] as HTMLElement).title = value || 'Removed';
    repaint();
    find.value = '';
    filter(i);
    status(
      history.length
        ? 'Preview updated. Select another word or choose Done.'
        : 'Original scan restored.',
    );
  }
  document.getElementById('ink-panel')!.closest('.pages-layout')!.append(dialog);
  dialog.returnValue = 'cancel';
  el('title').textContent = 'Edit OCR text · Page ' + number;
  el('fields').hidden = true;
  find.value = entry.value = '';
  paper.style.width = '100%';
  status('Reading the page on this device…');
  dialog.show();
  const fit = dialogZoom(dialog, el('view'), paper, signal, () => {});
  const { closed, accept } = editorSession(dialog);
  const cancel = () => dialog.close('cancel');
  parent.addEventListener('abort', cancel, { once: true });
  el('cancel').onclick = cancel;
  find.oninput = () => filter();
  list.onchange = () => choose(Number(list.value), true);
  entry.oninput = () => {
    refresh();
    repaint();
    if (pending()) drawCorrection(canvas, original, { ...words[current]!, text: entry.value });
  };
  entry.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) el('apply').click();
  };
  el('apply').onclick = () => {
    if (current < 0 || !pending()) return;
    history.push({ index: current, value: words[current]!.text });
    update(current, entry.value.trim());
  };
  el('undo').onclick = () => {
    if (pending()) {
      choose(current);
      repaint();
      status('Pending change discarded.');
      return;
    }
    const last = history.pop();
    if (last) update(last.index, last.value);
  };
  el('run').onclick = () => void perform(recognize);
  el('done').onclick = () =>
    void perform(async () => {
      status('Preparing the corrected page…');
      const image = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/png'),
      );
      signal.throwIfAborted();
      if (!image) throw new Error('Could not encode this page.');
      const worker = new Worker(new URL('./pdf-scan.worker.ts', import.meta.url), {
        type: 'module',
      });
      try {
        const revision = await new Promise<File>((resolve, reject) => {
          const fail = () => reject(new Error('Cannot save this scan. Try a smaller page.'));
          const timeout = setTimeout(fail, 45000);
          signal.addEventListener('abort', fail, { once: true });
          worker.onerror = fail;
          worker.onmessage = ({ data }) => {
            clearTimeout(timeout);
            signal.removeEventListener('abort', fail);
            if (data) resolve(data);
            else fail();
          };
          worker.postMessage({
            image,
            width,
            height,
            turn: sheet.turn,
            words: words.filter((w) => w.text),
          });
        });
        signal.throwIfAborted();
        if (revision.size > remaining)
          throw new Error(
            'Edited pages can total up to 30 MB. Save a copy before editing this page.',
          );
        result = revision;
        accept();
      } finally {
        worker.terminate();
      }
    });
  void perform(async () => {
    await renderPdf(
      [source],
      [{ ...sheet, file: 0 }],
      'scanEdit',
      signal,
      () => {},
      1,
      'png',
      async (c, _i, w, h, existing) => {
        signal.throwIfAborted();
        original = c;
        width = w;
        height = h;
        canvas.width = c.width;
        canvas.height = c.height;
        repaint();
        fit();
        if (existing.length) show(existing);
      },
    );
    signal.throwIfAborted();
    if (!words.length)
      status('Choose a language and click Recognize text to select words in this scan.');
  });
  await closed;
  controller.abort();
  parent.removeEventListener('abort', cancel);
  find.oninput = entry.oninput = entry.onkeydown = list.onchange = null;
  for (const button of dialog.querySelectorAll('button')) button.onclick = null;
  find.value = entry.value = '';
  list.replaceChildren();
  hits.replaceChildren();
  original.width = original.height = 0;
  canvas.width = canvas.height = 0;
  return result ? { revision: result } : undefined;
}
