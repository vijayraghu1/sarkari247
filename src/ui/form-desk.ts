import { offerResult } from './results';
import { runPdfTask } from './pdf-desk';
import { fileSize } from './logic';
import type { FormField } from '../core/pdf-form';
import { tools, recipeFor } from '../core/registry';

// Preserve joined glyphs in a widget appearance when the default PDF font cannot encode them.
async function glyphs(field: FormField, text: string) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(3, 1800 / field.width, 900 / field.height);
  canvas.width = Math.max(1, Math.round(field.width * scale));
  canvas.height = Math.max(1, Math.round(field.height * scale));
  const ctx = canvas.getContext('2d')!;
  if (field.border > 0) {
    const stroke = Math.min(3, field.border * scale);
    ctx.lineWidth = stroke;
    ctx.strokeRect(stroke / 2, stroke / 2, canvas.width - stroke, canvas.height - stroke);
  }
  const w = canvas.width - 10,
    h = canvas.height - 8;
  const lines = text.split(/\r\n?|\n/);
  ctx.font = '100px Arial, "Nirmala UI", sans-serif';
  const size = Math.min(
    14 * scale,
    h / (lines.length * 1.4),
    (100 * w) / Math.max(1, ...lines.map((s) => ctx.measureText(s).width)),
  );
  if (size < 4 * scale)
    throw new Error('Use shorter text or additional line breaks for this field.');
  ctx.font = size + 'px Arial, "Nirmala UI", sans-serif';
  ctx.textBaseline = 'middle';
  lines.forEach((s, i) =>
    ctx.fillText(s, 5, canvas.height / 2 + (i - (lines.length - 1) / 2) * size * 1.4),
  );
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Unable to draw the text.'))),
      'image/png',
    ),
  );
}
type Input = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
export function attachForm(editor: (file: File) => void) {
  const get = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById('form-' + id) as T;
  const btn = (id: string) => get<HTMLButtonElement>(id);
  const picker = get<HTMLInputElement>('picker'),
    drop = get('drop'),
    list = get('fields'),
    format = get<HTMLSelectElement>('format'),
    img = get<HTMLImageElement>('image'),
    link = get<HTMLAnchorElement>('download');
  let file: File | undefined,
    output: File | undefined,
    fields: FormField[] = [],
    controls: Input[] = [],
    count = 0,
    page = 0;
  let job: AbortController | undefined, viewer: AbortController | undefined;
  const note = (msg: string, bad = false) => {
    get('status').textContent = msg;
    get('status').classList.toggle('bad', bad);
  };
  const answers = () =>
    controls.map((c) =>
      c instanceof HTMLInputElement && c.type === 'checkbox' ? (c.checked ? 'yes' : '') : c.value,
    );
  const dirty = () => answers().some((s, i) => s !== fields[i]!.value);
  function release(el: HTMLElement, key: string) {
    const old = el.getAttribute(key);
    if (old) URL.revokeObjectURL(old);
    el.removeAttribute(key);
    el.hidden = true;
  }
  function busy(state: boolean) {
    btn('cancel').hidden = !state;
    btn('create').disabled = btn('add').disabled = state;
    get('edit').inert = state;
  }
  function stop() {
    job?.abort();
    viewer?.abort();
    if (job) note('Cancelled.');
    job = viewer = undefined;
    busy(false);
  }
  async function preview(n: number) {
    const source = output ?? file;
    if (!source || n < 0 || n >= count) return;
    viewer?.abort();
    viewer = new AbortController();
    const { signal } = viewer;
    page = n;
    get('preview').hidden = false;
    btn('prev').disabled = n === 0;
    btn('next').disabled = n === count - 1;
    get('page').textContent = 'Page ' + (n + 1) + ' of ' + count;
    release(img, 'src');
    get('view').textContent = 'Loading page…';
    try {
      const { renderPdf } = await import('./pdf-render');
      signal.throwIfAborted();
      const { images } = await renderPdf(
        [source],
        [{ file: 0, index: n, turn: 0 }],
        'formPreview',
        signal,
        () => {},
        0.94,
      );
      signal.throwIfAborted();
      img.src = URL.createObjectURL(images[0]!.blob);
      img.alt = 'PDF preview, page ' + (n + 1);
      img.hidden = false;
      get('view').textContent = output
        ? 'Filled copy · Check your answers'
        : 'Original · Create the filled PDF to preview changes';
    } catch {
      if (!signal.aborted)
        get('view').textContent = 'Preview unavailable. Check the downloaded copy.';
    }
  }
  function invalidate() {
    const hadOutput = !!output;
    output = undefined;
    offerResult(link);
    release(link, 'href');
    btn('create').hidden = !fields.some((f) => !f.readOnly);
    if (fields.length) btn('editor').hidden = true;
    if (hadOutput) void preview(page);
    const values = answers();
    const required = fields.filter(
      (f, i) => f.required && !f.readOnly && !values[i]?.trim(),
    ).length;
    get('progress').textContent = fields.length + ' fields · ' + required + ' required remaining';
    get('tip').textContent =
      format.value === 'flat'
        ? 'Answers become page content. Keep an editable copy if you need to make changes.'
        : 'Fields stay editable. Check that the recipient accepts interactive PDFs.';
    note('');
  }
  function reset() {
    stop();
    file = output = undefined;
    fields = [];
    controls = [];
    page = count = 0;
    list.replaceChildren();
    picker.value = '';
    format.value = 'edit';
    invalidate();
    release(img, 'src');
    get('preview').hidden = get('edit').hidden = btn('editor').hidden = btn('clear').hidden = true;
    get('start').hidden = false;
    drop.classList.remove('compact', 'dragging');
    get('name').textContent = 'Drop a fillable PDF here';
    get('size').textContent = 'One PDF up to 30 MB';
    btn('add').textContent = 'Choose PDF';
  }
  function build() {
    list.replaceChildren();
    controls = fields.map((f, i) => {
      const label = document.createElement('label'),
        caption = document.createElement('span'),
        meta = document.createElement('small');
      caption.textContent = f.label + (f.required ? ' *' : '');
      meta.textContent = ' · p. ' + (f.page + 1) + (f.readOnly ? ' · Read only' : '');
      caption.append(meta);
      let c: Input;
      if (f.kind === 'radio' || f.kind === 'choice') {
        const select = document.createElement('select');
        select.add(new Option('Select an option', ''));
        for (const value of f.options) select.add(new Option(value, value));
        c = select;
      } else {
        const box =
          f.kind === 'multiline'
            ? document.createElement('textarea')
            : document.createElement('input');
        if (box instanceof HTMLInputElement && f.kind === 'check') {
          box.type = 'checkbox';
          box.checked = f.value === 'yes';
        } else box.maxLength = f.max;
        c = box;
      }
      c.id = 'answer-' + i;
      c.autocomplete = 'off';
      c.spellcheck = false;
      c.value = f.value;
      c.disabled = f.readOnly;
      c.required = f.required;
      c.onfocus = () => {
        if (page !== f.page) void preview(f.page);
      };
      c.oninput = () => {
        c.removeAttribute('aria-invalid');
        invalidate();
      };
      if (f.kind === 'check') label.append(c, caption);
      else label.append(caption, c);
      list.append(label);
      return c;
    });
    list.scrollTop = 0;
    invalidate();
  }
  async function work(action: (signal: AbortSignal) => Promise<void>) {
    const task = new AbortController();
    job = task;
    busy(true);
    try {
      await action(task.signal);
    } catch (e) {
      if (!task.signal.aborted)
        note(e instanceof Error ? e.message : 'Cannot process this PDF.', true);
    } finally {
      if (job === task) {
        job = undefined;
        busy(false);
      }
    }
  }
  async function add(input: File) {
    if (job) return;
    if (dirty() && !confirm('Replace this form and its answers? Download a copy first.')) return;
    if (input.size > 30000000 || !input.size) {
      note('Choose a non-empty PDF up to 30 MB.', true);
      return;
    }
    await work(async (signal) => {
      tools.validate('pdf', 1, recipeFor(['T28']));
      note('Checking form fields…');
      const result = await runPdfTask({ formFile: input }, signal);
      signal.throwIfAborted();
      viewer?.abort();
      file = input;
      output = undefined;
      fields = result.fields;
      count = result.count;
      format.value = 'edit';
      build();
      drop.classList.add('compact');
      get('name').textContent = file.name;
      get('size').textContent = fileSize(file.size);
      btn('clear').hidden = false;
      btn('add').textContent = 'Replace PDF';
      get('start').hidden = true;
      get('edit').hidden = !fields.length;
      btn('editor').hidden = !!fields.length;
      if (!fields.length)
        note('No interactive fields found. Open PDF Editor to place text on a static page.');
      else if (fields.every((f) => f.readOnly)) note('All fields are read only.');
      void preview(fields[0]?.page ?? 0);
    });
  }
  btn('create').onclick = () => {
    if (!file || job) return;
    const formFile = file,
      values = answers();
    const missing = fields.findIndex((f, i) => f.required && !f.readOnly && !values[i]?.trim());
    if (missing >= 0) {
      const first = controls[missing]!;
      first.setAttribute('aria-invalid', 'true');
      first.focus();
      note('Complete the required field “' + fields[missing]!.label + '”.', true);
      return;
    }
    void work(async (signal) => {
      note('Preparing your filled copy…');
      const appearances: Record<number, Blob> = {};
      for (const [i, f] of fields.entries()) {
        const s = values[i]!;
        if (
          (f.kind === 'text' || f.kind === 'multiline') &&
          s !== f.value &&
          /[\u0100-\u{10ffff}]/u.test(s)
        ) {
          appearances[i] = await glyphs(f, s);
          signal.throwIfAborted();
        }
      }
      const flat = format.value === 'flat';
      const { blob } = await runPdfTask({ formFile, answers: values, flat, appearances }, signal);
      signal.throwIfAborted();
      if (!blob) throw new Error('Could not create the PDF.');
      link.download = flat ? 'filled-flat.pdf' : 'filled-editable.pdf';
      output = new File([blob], link.download, { type: blob.type });
      link.href = URL.createObjectURL(blob);
      link.hidden = false;
      link.textContent = 'Download PDF · ' + fileSize(blob.size);
      offerResult(link, blob);
      btn('create').hidden = true;
      btn('editor').hidden = !flat;
      note(
        flat
          ? 'Flattened copy ready. Review the page preview.'
          : 'Editable copy ready. Check the preview and download your PDF.',
      );
      void preview(page);
      link.focus();
    });
  };
  btn('editor').onclick = () => {
    const source = output ?? file;
    if (source) editor(source);
  };
  btn('restore').onclick = () => {
    if (!dirty() || confirm('Restore the original field values?')) build();
  };
  btn('cancel').onclick = stop;
  btn('jump').onclick = () => get('panel').scrollIntoView({ block: 'start' });
  btn('review').onclick = () => get('preview').scrollIntoView({ block: 'center' });
  btn('clear').onclick = () => {
    reset();
    btn('add').focus();
  };
  btn('next').onclick = () => void preview(page + 1);
  btn('prev').onclick = () => void preview(page - 1);
  format.onchange = invalidate;
  btn('add').onclick = () => picker.click();
  picker.onchange = () => {
    const input = picker.files?.[0];
    picker.value = '';
    if (input) void add(input);
  };
  drop.ondragover = (e) => {
    e.preventDefault();
    drop.classList.add('dragging');
  };
  drop.ondragleave = () => drop.classList.remove('dragging');
  drop.ondrop = (e) => {
    e.preventDefault();
    drop.classList.remove('dragging');
    const items = e.dataTransfer?.files;
    if (items?.length === 1 && items[0]) void add(items[0]);
    else note('Choose one PDF at a time.', true);
  };
  window.addEventListener('pagehide', reset);
  return {
    add,
    reset,
    stop,
    show: () => {
      if (file && img.hidden) void preview(page);
    },
  };
}
