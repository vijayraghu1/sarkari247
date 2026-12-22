import type { Sheet } from '../core/pdf-pages';
import type { ObjectChange, ObjectTask, ObjectResult, PageObject } from '../core/pdf-objects';
import { renderPdf } from './pdf-render';
import { dialogZoom } from './pdf-zoom';
import { textFont } from './pdf-font';

function processPage(job: ObjectTask, signal: AbortSignal) {
  return new Promise<ObjectResult>((resolve, reject) => {
    signal.throwIfAborted();
    const worker = new Worker(new URL('./pdf-objects.worker.ts', import.meta.url), {
      type: 'module',
    });
    const finish = () => {
      worker.terminate();
      clearTimeout(timer);
      signal.removeEventListener('abort', fail);
    };
    const fail = () => {
      finish();
      reject(new Error('Could not process this page.'));
    };
    const timer = setTimeout(fail, 45000);
    signal.addEventListener('abort', fail, { once: true });
    worker.onerror = fail;
    worker.onmessage = ({ data }) => {
      if (data.error) return fail();
      finish();
      resolve(data);
    };
    worker.postMessage(job);
  });
}
export async function editObjects(
  source: File,
  sheet: Sheet,
  number: number,
  parent: AbortSignal,
  remaining: number,
) {
  const el = <T extends HTMLElement = HTMLButtonElement>(id: string) =>
    document.getElementById('object-' + id) as T;
  const input = (id: string) => el<HTMLInputElement>(id);
  const dialog = el<HTMLDialogElement>('editor');
  const list = el<HTMLSelectElement>('list'),
    font = el<HTMLSelectElement>('font');
  const picture = el<HTMLImageElement>('page'),
    paper = el('paper'),
    hits = el('hits');
  const controller = new AbortController(),
    { signal } = controller;
  let active: PageObject | undefined,
    items: PageObject[] = [],
    url = '',
    file: File;
  let adding: '' | 'addImage' | 'addText' = '';
  const inline = el<HTMLTextAreaElement>('inline');
  let insertion: ObjectChange['origin'],
    pageWidth = 1,
    pageHeight = 1;
  function previewText() {
    if (!insertion) return;
    const px = ((input('size').valueAsNumber || 18) * paper.clientWidth) / pageWidth;
    inline.style.font = textFont(font.value, px);
    inline.style.color = input('color').value;
    inline.style.left = insertion.x * 100 + '%';
    inline.style.top = insertion.y * 100 + '%';
    inline.style.width = (1 - insertion.x) * 100 + '%';
    inline.style.height = 1.25 * Math.min(8, inline.value.split('\n').length) + 'em';
  }
  const observer = new ResizeObserver(previewText);
  observer.observe(paper);
  let history: (File | undefined)[] = [sheet.revision],
    cursor = 0,
    busy = false,
    pending = false;
  function dirty() {
    pending = true;
    el('done').disabled = true;
    info('Apply this change to see it on the page.');
  }
  const info = (msg: string, bad = false) => {
    el('info').textContent = msg;
    el('info').classList.toggle('bad', bad);
  };
  function controls(loading: boolean) {
    busy = loading;
    el('fields').inert = hits.inert = loading;
    el('undo').disabled = loading || cursor === 0;
    el('redo').disabled = loading || cursor === history.length - 1;
    el('original').disabled = !history[cursor];
    el('done').disabled = loading || pending || history[cursor] === sheet.revision;
  }
  function select(obj?: PageObject, add: typeof adding = '') {
    active = obj;
    pending = false;
    controls(busy);
    adding = add;
    insertion = undefined;
    inline.hidden = true;
    inline.value = '';
    hits.classList.toggle('placing', add === 'addText');
    const words = add === 'addText' || obj?.kind === 'text';
    const image = add === 'addImage' || obj?.kind === 'image';
    for (const button of hits.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(obj?.index === Number(button.value)));
      button.style.transform = '';
    }
    list.value = String(obj?.index ?? -1);
    el('edit').hidden = !obj && !add;
    el('words').hidden = !words;
    el('image-wrap').hidden = !image;
    el('colour-wrap').hidden = image;
    el('transform').hidden = el('remove').hidden = !!add;
    input('image').value = '';
    input('text').value = obj?.text ?? '';
    input('size').value = String(obj?.size ?? 18);
    input('color').value = obj?.color ?? '#111827';
    const original = font.options[0]!;
    original.hidden = original.disabled = obj?.font !== 'original';
    original.textContent = obj?.originalFont
      ? 'Original · ' + obj.originalFont
      : 'Original PDF font';
    font.value = obj?.font ?? 'Helvetica';
    input('scale').value = '100';
    input('angle').value = '0';
    input('x').value = input('y').value = '0';
    el('apply').textContent = add ? 'Insert' : 'Apply';
    info(
      add === 'addText'
        ? 'Click where you want to type. Press Ctrl+Enter or choose Insert to finish.'
        : add
          ? 'Insert the object, then select it to reposition it.'
          : obj
            ? 'Drag to move, then choose Apply.'
            : items.some((o) => o.kind === 'text')
              ? 'Select a text block, image or shape.'
              : 'For scanned words, close this window and choose Edit OCR text.',
    );
  }
  function fillList() {
    const term = input('query').value.trim().toLowerCase();
    const matches = items.filter((o) => !term || o.text.toLowerCase().includes(term));
    list.replaceChildren(
      new Option(matches.length ? 'Select an object' : 'No matches', '-1'),
      ...matches.map(
        (obj) =>
          new Option(obj.index + 1 + '. ' + (obj.text || obj.kind).slice(0, 70), String(obj.index)),
      ),
    );
    if (term) select(matches[0]);
    else list.value = String(active?.index ?? -1);
  }
  function showObjects() {
    input('query').value = '';
    fillList();
    hits.replaceChildren();
    // Small objects sit above backgrounds. The list also reaches overlapping objects.
    for (const obj of [...items].sort((a, b) => b.w * b.h - a.w * a.h).slice(-1000)) {
      const button = document.createElement('button');
      button.className = 'hit';
      const handle = document.createElement('span');
      handle.className = 'pdf-grip';
      handle.title = 'Drag to resize';
      button.append(handle);
      button.value = String(obj.index);
      button.tabIndex = -1;
      button.setAttribute('aria-label', 'Select ' + obj.kind + ' ' + (obj.index + 1));
      button.title = obj.text.slice(0, 80) || obj.kind;
      button.style.left = obj.x * 100 + '%';
      button.style.top = obj.y * 100 + '%';
      button.style.width = obj.w * 100 + '%';
      button.style.height = obj.h * 100 + '%';
      let origin:
        | { x: number; y: number; resize: boolean; scale: number; dx: number; dy: number }
        | undefined;
      button.onpointerdown = (e) => {
        if (e.button !== 0) return;
        if (input('query').value) {
          input('query').value = '';
          fillList();
        }
        if (active !== obj) select(obj);
        origin = {
          x: e.clientX,
          y: e.clientY,
          resize: e.target === handle,
          scale: input('scale').valueAsNumber / 100 || 1,
          dx: input('x').valueAsNumber / 100 || 0,
          dy: input('y').valueAsNumber / 100 || 0,
        };
        button.setPointerCapture(e.pointerId);
      };
      button.onpointermove = (e) => {
        if (!origin || !button.hasPointerCapture(e.pointerId)) return;
        const x = e.clientX - origin.x,
          y = e.clientY - origin.y;
        const w = obj.w * hits.clientWidth,
          h = obj.h * hits.clientHeight;
        let k = origin.scale;
        if (origin.resize) {
          k = Math.max(
            0.05,
            Math.min(5, Math.round(100 * (k + (x * w + y * h) / (w * w + h * h || 1))) / 100),
          );
          input('scale').value = String(Math.round(k * 100));
        }
        const dx = Math.max(
          Math.min(0, -obj.x + ((k - 1) * obj.w) / 2),
          Math.min(
            Math.max(0, 1 - obj.x - ((k + 1) * obj.w) / 2),
            origin.dx + (origin.resize ? ((k - origin.scale) * obj.w) / 2 : x / hits.clientWidth),
          ),
        );
        const dy = Math.max(
          Math.min(0, -obj.y + ((k - 1) * obj.h) / 2),
          Math.min(
            Math.max(0, 1 - obj.y - ((k + 1) * obj.h) / 2),
            origin.dy + (origin.resize ? ((k - origin.scale) * obj.h) / 2 : y / hits.clientHeight),
          ),
        );
        input('x').value = (dx * 100).toFixed(2);
        input('y').value = (dy * 100).toFixed(2);
        dirty();
        button.style.transform =
          'translate(' +
          dx * hits.clientWidth +
          'px,' +
          dy * hits.clientHeight +
          'px) scale(' +
          k +
          ')';
      };
      button.onlostpointercapture = () => {
        origin = undefined;
      };
      button.onclick = () => {
        if (active !== obj) select(obj);
      };
      hits.append(button);
    }
    select();
  }
  const missing = new Error(
    'The original font could not reproduce this text. Choose another font and apply again.',
  );
  async function display(revision: File | undefined, edit?: ObjectChange) {
    const result = await processPage(
      { source: revision ?? source, index: revision ? 0 : sheet.index, turn: sheet.turn },
      signal,
    );
    // Subset fonts can silently drop characters. Check the saved page before replacing the preview.
    if (
      edit?.action === 'update' &&
      edit.font === 'original' &&
      active &&
      edit.text !== active.text
    ) {
      const lines = edit.text.split('\n').filter((s) => s.trim());
      if (
        lines.some(
          (line, i) =>
            result.objects.find((o) => o.index === edit.index + i)?.text.trim() !== line.trim(),
        )
      )
        throw missing;
    }
    const rendered = await renderPdf(
      [result.file],
      [{ file: 0, index: 0, turn: sheet.turn }],
      'reader',
      signal,
      () => {},
      0.96,
    );
    signal.throwIfAborted();
    const image = rendered.images[0]!;
    pageWidth = image.width;
    pageHeight = image.height;
    const next = URL.createObjectURL(image.blob);
    if (url) URL.revokeObjectURL(url);
    url = next;
    picture.src = url;
    await picture.decode();
    signal.throwIfAborted();
    if (!file) fitPage();
    file = result.file;
    items = result.objects;
    showObjects();
    if (edit?.action === 'addText')
      select(
        items.findLast(
          (o) =>
            o.kind === 'text' &&
            o.text.trim() ===
              edit.text
                .split('\n')
                .find((s) => s.trim())
                ?.trim(),
        ),
      );
    if (edit?.action === 'update') select(items.find((o) => o.index === edit.index));
  }
  async function perform(action: () => Promise<void>) {
    if (busy) return;
    controls(true);
    info('Preparing page…');
    try {
      await action();
    } catch (error) {
      if (!signal.aborted)
        info(
          error === missing
            ? missing.message
            : 'Could not update this page. Try a simpler object or a smaller file.',
          true,
        );
    } finally {
      if (!signal.aborted) controls(false);
    }
  }
  async function append(revision?: File, edit?: ObjectChange) {
    if (revision && revision.size > remaining)
      return info(
        'Edited pages can total up to 30 MB. Save this copy before editing more pages.',
        true,
      );
    await display(revision, edit);
    history = history.slice(0, cursor + 1);
    history.push(revision);
    while (
      history.length > 2 &&
      (history.length > 12 || history.reduce((s, f) => s + (f?.size ?? 0), 0) > 40000000)
    )
      history.shift();
    cursor = history.length - 1;
    info('Preview updated. Choose Done to keep your changes.');
  }
  async function change(remove = false) {
    if (!adding && !active) return;
    const image = input('image').files?.[0];
    const edit: ObjectChange = {
      action: remove ? 'remove' : adding || 'update',
      index: active?.index ?? -1,
      dx: input('x').valueAsNumber / 100,
      dy: input('y').valueAsNumber / 100,
      scale: input('scale').valueAsNumber / 100,
      angle: input('angle').valueAsNumber,
      text: input('text').value,
      font: font.value,
      color: input('color').value,
      size: input('size').valueAsNumber,
      ...(image ? { image } : {}),
      ...(insertion ? { origin: insertion } : {}),
    };
    if (!remove) {
      if (insertion) {
        const lines = edit.text.split('\n');
        const ctx = document.createElement('canvas').getContext('2d')!;
        ctx.font = textFont(edit.font, edit.size);
        if (
          lines.some((s) => ctx.measureText(s).width > pageWidth * (1 - insertion!.x)) ||
          edit.size * (1.25 * (lines.length - 1) + 0.23) > pageHeight * (1 - insertion.y) ||
          edit.size * 0.8 > pageHeight * insertion.y
        )
          return info(
            'The text does not fit. Click farther inside the page or reduce the size.',
            true,
          );
      }
      if (!input('angle').value || !input('angle').validity.valid)
        return info('Enter a rotation from −360 to 360 degrees.', true);
      if (['scale', 'x', 'y'].some((id) => !input(id).value || !input(id).validity.valid))
        return info('Enter a scale of 5–500% and offsets from −100 to 100%.', true);
      if (
        (adding === 'addImage' && !image) ||
        (image && (!/^image\/(png|jpeg|webp)$/.test(image.type) || image.size > 8000000))
      )
        return info('Choose a PNG, JPG or WebP image up to 8 MB.', true);
      if (
        (adding === 'addText' || active?.kind === 'text') &&
        (!active ||
          edit.text !== active.text ||
          edit.font !== active.font ||
          edit.size !== active.size) &&
        (!edit.text.trim() ||
          /[^\n -~]/.test(edit.text) ||
          edit.text.split('\n').length > 50 ||
          !(edit.size >= 1 && edit.size <= 500))
      )
        return info('Enter up to 50 lines of English text and a size of 1–500 pt.', true);
    }
    await perform(async () => {
      const result = await processPage({ source: file, index: 0, turn: sheet.turn, edit }, signal);
      await append(result.file, edit);
    });
  }
  document.body.append(dialog);
  el('title').textContent = 'Edit content · Page ' + number;
  el('fields').hidden = true;
  input('query').oninput = fillList;
  el('edit').addEventListener(
    'input',
    () => {
      inline.value = input('text').value;
      previewText();
      dirty();
    },
    { signal },
  );
  hits.addEventListener(
    'click',
    (e) => {
      if (adding !== 'addText' || busy) return;
      const rect = hits.getBoundingClientRect();
      const size = input('size').valueAsNumber || 18;
      insertion = {
        x: Math.max(0, Math.min(1 - size / pageWidth, (e.clientX - rect.left) / rect.width)),
        y: Math.max(
          size / pageHeight,
          Math.min(1 - (0.25 * size) / pageHeight, (e.clientY - rect.top) / rect.height),
        ),
      };
      inline.hidden = false;
      inline.value = input('text').value;
      previewText();
      inline.focus({ preventScroll: true });
    },
    { signal },
  );
  inline.addEventListener(
    'input',
    () => {
      input('text').value = inline.value;
      previewText();
      dirty();
      info('Enter adds a line. Ctrl+Enter inserts the text. Escape cancels.');
    },
    { signal },
  );
  inline.addEventListener(
    'keydown',
    (e) => {
      if (e.isComposing) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        select();
      }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        void change();
      }
    },
    { signal },
  );
  list.onchange = () => select(items.find((o) => o.index === Number(list.value)));
  el('apply').onclick = () => void change();
  el('remove').onclick = () => void change(true);
  el('add-text').onclick = () => {
    select(undefined, 'addText');
    paper.scrollIntoView({ block: 'nearest' });
  };
  el('add-image').onclick = () => {
    select(undefined, 'addImage');
    input('image').click();
  };
  for (const [id, step] of [
    ['undo', -1],
    ['redo', 1],
  ] as const)
    el(id).onclick = () =>
      void perform(async () => {
        await display(history[cursor + step]);
        cursor += step;
      });
  el('original').onclick = () => void perform(() => append());
  el('cancel').onclick = () => dialog.close('cancel');
  el('done').onclick = () => dialog.close('done');
  const abort = () => dialog.close('cancel');
  parent.addEventListener('abort', abort, { once: true });
  dialog.returnValue = 'cancel';
  dialog.showModal();
  paper.style.width = '100%';
  const fitPage = dialogZoom(dialog, el('view'), paper, signal, () => {});
  const closed = new Promise<void>((resolve) => (dialog.onclose = () => resolve()));
  void perform(async () => {
    await display(sheet.revision);
    el('fields').hidden = false;
  });
  await closed;
  parent.removeEventListener('abort', abort);
  controller.abort();
  observer.disconnect();
  inline.value = '';
  inline.hidden = true;
  if (url) URL.revokeObjectURL(url);
  picture.removeAttribute('src');
  input('text').value = '';
  hits.replaceChildren();
  list.replaceChildren();
  list.onchange = null;
  for (const node of dialog.querySelectorAll('button')) node.onclick = null;
  for (const node of dialog.querySelectorAll('input')) {
    node.oninput = null;
    if (node.type !== 'color') node.value = '';
  }
  return dialog.returnValue === 'done' ? { revision: history[cursor] } : undefined;
}
