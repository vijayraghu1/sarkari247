import type { Ink, Sheet } from '../core/pdf-pages';
import { position } from '../core/ink-position';
import { localZoom } from './pdf-zoom';
import { textFont, direction, validLine, needsScript, scriptLine } from './pdf-font';
import { localFonts } from './pdf-languages';
import { loadTypefaces, clearDeviceFonts, setupFontPickers } from './pdf-typefaces';
import { ribbon } from './pdf-ribbon';
export async function prepareInk(sheets: Sheet[], signal: AbortSignal) {
  const prepared: Sheet[] = [];
  const cache = new Map<string, ReturnType<typeof scriptLine>>();
  let bytes = 0;
  for (const sheet of sheets) {
    if (!sheet.ink) {
      prepared.push(sheet);
      continue;
    }
    const ink: Ink[] = [];
    for (const mark of sheet.ink) {
      if (mark.tool !== 'text' || (!needsScript(mark.text) && !mark.font?.startsWith('PDFX'))) {
        ink.push(mark);
        continue;
      }
      const key = mark.font + '\n' + mark.text;
      let script = cache.get(key);
      if (!script) {
        script = scriptLine(mark.text, mark.font);
        cache.set(key, script);
        bytes += script.mask.length;
        if (bytes > 24000000)
          throw new Error('Save this copy before adding more multilingual text.');
        if (cache.size % 8 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
        signal.throwIfAborted();
      }
      ink.push({ ...mark, script });
    }
    prepared.push({ ...sheet, ink });
  }
  return prepared;
}
export function attachInk(changed: () => void, compose: (text: string) => void) {
  setupFontPickers();
  document.getElementById('ink-layout')!.onclick = () => compose('');
  const get = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById('ink-' + id) as T;
  const input = (id: string) => get<HTMLInputElement>(id);
  const layer = get<HTMLCanvasElement>('layer'),
    ctx = layer.getContext('2d')!;
  const base = get<HTMLImageElement>('base'),
    page = get<HTMLSelectElement>('page'),
    tool = { value: 'text' },
    color = input('color'),
    text = input('text');
  const font = get<HTMLSelectElement>('font'),
    pt = input('pt');
  let pointsPerUnit = 1;
  layer.classList.add('typing');
  const undo = get<HTMLButtonElement>('undo'),
    redo = get<HTMLButtonElement>('redo');
  let sheets: Sheet[] = [],
    files: File[] = [],
    controller: AbortController | undefined;
  let active: Sheet | undefined,
    draft: Ink | undefined,
    removed: Ink[][] = [],
    past: Ink[][] = [];
  const histories = new WeakMap<Sheet, { past: Ink[][]; removed: Ink[][] }>();
  const dialog = get<HTMLDialogElement>('marks'),
    list = get<HTMLSelectElement>('list');
  const manage = get<HTMLButtonElement>('manage');
  const content = get<HTMLButtonElement>('content');
  const ocr = get<HTMLButtonElement>('ocr');
  const paragraph = get<HTMLButtonElement>('paragraph');
  async function editPage(scan: boolean, addParagraph = false) {
    const addingImage = content.dataset.start === 'image';
    delete content.dataset.start;
    const sheet = active;
    const signal = controller?.signal;
    if (!sheet || !signal) return;
    content.disabled = ocr.disabled = paragraph.disabled = true;
    try {
      const editObjects = scan
        ? (await import('./pdf-scan')).editScan
        : (await import('./pdf-objects')).editObjects;
      signal.throwIfAborted();
      const remaining = sheets.reduce(
        (n, s) => (s === sheet ? n : n - (s.revision?.size ?? 0)),
        30000000,
      );
      const result = await editObjects(
        files[sheet.file]!,
        sheet,
        page.selectedIndex + 1,
        signal,
        remaining,
        addParagraph,
        addingImage,
      );
      if (result && !signal.aborted && sheet === active) {
        if (result.revision) sheet.revision = result.revision;
        else delete sheet.revision;
        changed();
        preparePages();
        if ('story' in result && typeof result.story === 'string') {
          void load();
          compose(result.story);
          return;
        }
        await load();
      }
    } catch {
      if (!signal.aborted) info('Could not open page editing. Reopen this PDF and try again.');
    } finally {
      content.disabled = ocr.disabled = paragraph.disabled = !active;
    }
  }
  content.onclick = () => void editPage(false);
  paragraph.onclick = () => void editPage(false, true);
  ocr.onclick = () => void editPage(true);
  const selection = get('selection');
  let selected = -1;
  let drag:
    | {
        id: number;
        start: typeof cursor;
        layout: ReturnType<typeof position>;
        preview: Ink;
        grip?: string;
      }
    | undefined;
  let layouts = new WeakMap<Ink, ReturnType<typeof position>>();
  function layout(mark: Ink) {
    const cached = layouts.get(mark);
    if (cached) return cached;
    const result = position(
      mark,
      { width: layer.width, height: layer.height, turn: active!.turn },
      (value, size) => {
        ctx.font = textFont(mark.font, size);
        ctx.direction = direction(value);
        ctx.textAlign = 'left';
        return ctx.measureText(value);
      },
    );
    layouts.set(mark, result);
    return result;
  }
  function pick(p: typeof cursor, radius: number) {
    const marks = active?.ink;
    if (!marks?.length) return -1;
    const tolerance = (radius * layer.width) / layer.getBoundingClientRect().width;
    if (selected >= 0 && layout(marks[selected]!).hit(p, tolerance)) return selected;
    for (let i = marks.length - 1; i >= 0; i--) if (layout(marks[i]!).hit(p, tolerance)) return i;
    return -1;
  }
  function cancelDrag() {
    drag = undefined;
    layer.classList.remove('over-mark');
  }
  function select(index: number) {
    selected = index;
    properties();
    paint();
    hint();
  }
  function place(mark: Ink) {
    if (!active?.ink || selected < 0 || mark === active.ink[selected]) return;
    const marks = [...active.ink];
    marks[selected] = mark;
    commit(marks, true, selected);
  }
  function resetMarks() {
    dialog.close();
    list.replaceChildren();
    input('edit').value = '';
    get('problem').textContent = '';
  }
  dialog.onclose = () => {
    if (dialog.open) return;
    paint();
    list.replaceChildren();
    input('edit').value = '';
    get('problem').textContent = '';
  };
  function edit() {
    const mark = active?.ink?.[list.selectedIndex];
    if (!mark) return;
    get('edit-label').hidden = mark.tool !== 'text';
    get('decoration-label').hidden = mark.tool !== 'text';
    input('decoration').value = mark.decoration ?? 'none';
    input('edit').value = mark.text;
    input('tint').value = mark.color;
    get('problem').textContent = '';
  }
  list.onchange = () => {
    edit();
    paint();
  };
  dialog.oninput = () => paint();
  dialog.onkeydown = (e) => {
    if (e.key === 'Escape') dialog.close();
  };
  get('panel').append(dialog);
  manage.onclick = () => {
    if (!active?.ink?.length) return;
    list.replaceChildren(
      ...active.ink.map((m, i) => new Option(i + 1 + '. ' + (m.text || m.tool), String(i))),
    );
    list.selectedIndex = Math.max(0, selected);
    edit();
    get('panel').querySelector<HTMLDialogElement>('.rb-dialog')?.close();
    if (!dialog.open) dialog.show();
    paint();
  };
  get('done').onclick = () => dialog.close();
  get('select').onclick = () => {
    const index = list.selectedIndex;
    dialog.close();
    get('tools').querySelector<HTMLButtonElement>('[data-ink="select"]')!.click();
    select(index);
    layer.focus({ preventScroll: true });
  };
  function adjust(remove: boolean) {
    if (!active?.ink) return;
    const i = list.selectedIndex,
      marks = [...active.ink],
      mark = marks[i];
    if (!mark) return;
    const value = input('edit').value.trim();
    if (remove) marks.splice(i, 1);
    else {
      if (mark.tool === 'text') {
        if (!value || !validLine(value) || !fits({ ...mark, text: value })) {
          get('problem').textContent = 'Use a shorter note that fits on this page.';
          return;
        }
      }
      marks[i] = {
        ...mark,
        color: input('tint').value,
        text: value,
        decoration: input('decoration').value,
      };
    }
    commit(marks, true, !remove && tool.value === 'select' ? i : -1);
    dialog.close();
  }
  get('apply').onclick = () => adjust(false);
  get('delete').onclick = () => adjust(true);
  function duplicate(i: number) {
    const marks = active?.ink,
      mark = marks?.[i];
    if (!marks || !mark || limitReached(mark.points.length)) return;
    const bounds = layout(mark).bounds;
    const step = Math.min(0.12, bounds.height + 0.02);
    const copy = layout(mark).shift(
      { x: 0, y: 0 },
      { x: 0.02, y: bounds.top + bounds.height + step <= 1 ? step : -step },
    );
    dialog.close();
    get('tools').querySelector<HTMLButtonElement>('[data-ink="select"]')!.click();
    commit([...marks, { ...copy }], true, marks.length);
    layer.focus({ preventScroll: true });
  }
  get('duplicate').onclick = () => duplicate(list.selectedIndex);
  let cursor = { x: 0.5, y: 0.5 },
    keyboard = false;
  const info = (s: string) => (get('info').textContent = s);
  function hint() {
    if (!active) return;
    const help =
      tool.value === 'select'
        ? selected < 0
          ? 'Drag a mark to move it. Press Enter to cycle marks.'
          : 'Mark ' +
            (selected + 1) +
            (active.ink?.[selected]?.tool === 'text'
              ? ' selected. Drag to move or resize. Double-click to edit.'
              : ' selected. Drag corners or press + / − to resize. Arrow keys move.')
        : tool.value === 'hand'
          ? 'Drag to pan.'
          : tool.value === 'text'
            ? 'Click on the page to type. Enter finishes, Escape cancels.'
            : tool.value === 'redact'
              ? 'Mark private areas. Export redacted creates an image-only copy. Check each page before sharing.'
              : tool.value === 'whiteout'
                ? 'Whiteout only covers content visually. The original text remains searchable.'
                : tool.value === 'sign'
                  ? 'Draw your signature. Visual only, without a certificate.'
                  : 'Drag on the page to add a mark.';
    const count = active.ink?.length ?? 0;
    const tip =
      count && !['hand', 'select'].includes(tool.value)
        ? ' Use Select & move to reposition marks.'
        : '';
    info(
      help +
        tip +
        ' Page ' +
        (page.selectedIndex + 1) +
        ' · ' +
        count +
        (count === 1 ? ' mark' : ' marks'),
    );
  }
  function paint() {
    ctx.clearRect(0, 0, layer.width, layer.height);
    selection.hidden = true;
    if (!active) return;
    manage.disabled = !active.ink?.length;
    undo.disabled = !past.length && !active.ink?.length;
    redo.disabled = !removed.length;
    const visible = [...(active.ink ?? [])];
    if (dialog.open) {
      const i = list.selectedIndex,
        original = visible[i];
      if (original) {
        const preview = {
          ...original,
          color: input('tint').value,
          decoration: input('decoration').value,
          text: input('edit').value.trim(),
        };
        const valid =
          preview.tool !== 'text' || (!!preview.text && validLine(preview.text) && fits(preview));
        if (valid) visible[i] = preview;
        get('problem').textContent = valid ? '' : 'Use a shorter note that fits on this page.';
      }
    }
    if (drag) visible[selected] = drag.preview;
    const mark = visible[selected];
    if (typing) visible.splice(typing.index, 1);
    if (mark) {
      const { left, top, width, height } = layout(mark).bounds;
      selection.style.left = left * 100 + '%';
      selection.style.top = top * 100 + '%';
      selection.style.width = width * 100 + '%';
      selection.style.height = height * 100 + '%';
      selection.classList.toggle(
        'free',
        ['box', 'ellipse', 'highlight', 'whiteout'].includes(mark.tool),
      );
      selection.hidden = false;
    }
    for (const m of [...visible, draft]) {
      if (!m) continue;
      ctx.save();
      const angle = (active.turn - m.turn + 360) % 360;
      ctx.translate(layer.width / 2, layer.height / 2);
      ctx.rotate((angle * Math.PI) / 180);
      const w = angle % 180 ? layer.height : layer.width,
        h = angle % 180 ? layer.width : layer.height;
      ctx.translate(-w / 2, -h / 2);
      const a = m.points[0]!,
        b = m.points.at(-1)!;
      const x = a.x * w,
        y = a.y * h,
        dx = (b.x - a.x) * w,
        dy = (b.y - a.y) * h;
      ctx.strokeStyle = ctx.fillStyle = m.color;
      ctx.lineWidth = (m.size * Math.max(w, h)) / 1000;
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.beginPath();
      switch (m.tool) {
        case 'text':
          ctx.font = textFont(m.font, ctx.lineWidth);
          if (m.decoration === 'frame' || m.decoration === 'note') {
            const em = ctx.lineWidth;
            ctx.save();
            ctx.lineWidth = em / 18;
            const box = [
              x - em * 0.2,
              y - em,
              ctx.measureText(m.text).width + em * 0.4,
              em * 1.35,
            ] as const;
            if (m.decoration === 'note') {
              ctx.fillStyle = '#fff5a8';
              ctx.fillRect(...box);
            } else ctx.strokeRect(...box);
            ctx.restore();
          }
          ctx.direction = direction(m.text);
          ctx.textAlign = 'left';
          ctx.fillText(m.text, x, y);
          if (m.decoration === 'underline' || m.decoration === 'strike') {
            const em = ctx.lineWidth;
            ctx.fillRect(
              x,
              y + em * (m.decoration === 'underline' ? 0.14 : -0.31),
              ctx.measureText(m.text).width,
              em * 0.055,
            );
          }
          break;
        case 'highlight':
        case 'whiteout':
        case 'redact':
          if (m.tool === 'redact') ctx.fillStyle = '#000000';
          ctx.globalAlpha = m.tool === 'highlight' ? 0.35 : 1;
          ctx.fillRect(x, y, dx, dy);
          break;
        case 'box':
          ctx.strokeRect(x, y, dx, dy);
          break;
        case 'ellipse':
          ctx.ellipse(
            x + dx / 2,
            y + dy / 2,
            Math.abs(dx / 2),
            Math.abs(dy / 2),
            0,
            0,
            Math.PI * 2,
          );
          ctx.stroke();
          break;
        default:
          ctx.moveTo(x, y);
          for (const p of m.points) ctx.lineTo(p.x * w, p.y * h);
          ctx.stroke();
      }
      ctx.restore();
    }
    if (keyboard) {
      const x = cursor.x * layer.width,
        y = cursor.y * layer.height;
      ctx.strokeStyle = 'black';
      ctx.lineWidth = 4;
      ctx.strokeRect(x - 8, y - 8, 16, 16);
      ctx.strokeStyle = 'white';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 8, y - 8, 16, 16);
    }
  }
  const view = get('view'),
    zoom = get<HTMLSelectElement>('zoom'),
    thumbs = get('thumbs'),
    narrow = matchMedia('(max-width:900px)');
  const btn = (id: string) => get<HTMLButtonElement>(id);
  let naturalWidth = 0,
    pan: { x: number; y: number } | undefined;
  let previews: AbortController | undefined;
  function fit() {
    if (!active || !view.clientWidth) return;
    const width = view.clientWidth - parseFloat(getComputedStyle(view).paddingLeft) * 2;
    const height = view.clientHeight - parseFloat(getComputedStyle(view).paddingTop) * 2;
    const w =
      zoom.value === 'fit'
        ? Math.min(width, (height * layer.width) / layer.height)
        : zoom.value === 'width'
          ? width
          : (naturalWidth * Number(zoom.value)) / 100;
    get('stage').style.width = Math.max(1, w) + 'px';
    const percent = (w / naturalWidth) * 100;
    controls.scale(percent);
    btn('less').disabled = percent <= 5;
    btn('more').disabled = percent >= 800;
  }
  new ResizeObserver(fit).observe(view);
  const stage = get('stage');
  new ResizeObserver(positionInput).observe(stage);
  const zoomAt = localZoom(
    view,
    stage,
    () => !!active,
    () => {
      cancelDrag();
      draft = undefined;
      pan = undefined;
      paint();
    },
    (width) => {
      const value = String(Math.max(5, Math.min(800, Math.round((width / naturalWidth) * 100))));
      zoom.querySelector('[data-custom]')?.remove();
      if (!Array.from(zoom.options).some((o) => o.value === value)) {
        const option = new Option(value + '%', value);
        option.dataset.custom = 'true';
        zoom.add(option);
      }
      zoom.value = value;
      fit();
    },
    get('panel'),
  );
  zoom.onchange = () => zoomAt(fit);
  function scale(up: boolean) {
    const ratio = (get('stage').getBoundingClientRect().width / naturalWidth) * 100;
    if (!active) return;
    const values = Array.from(zoom.options, (option) => Number(option.value))
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
    const step = up
      ? values.find((n) => n > ratio + 0.1)
      : values.reverse().find((n) => n < ratio - 0.1);
    if (!step) return;
    zoom.value = String(step);
    zoomAt(fit);
  }
  btn('less').onclick = () => scale(false);
  btn('more').onclick = () => scale(true);
  function toggle(open: boolean) {
    thumbs.hidden = !open;
    btn('toggle').setAttribute('aria-expanded', String(open));
    if (open) void thumbnails();
  }
  narrow.onchange = () => toggle(get('panel').classList.contains('rb-grid') || !narrow.matches);
  btn('toggle').onclick = () => toggle(!!thumbs.hidden);
  function jump(i: number) {
    if (i < 0 || i >= sheets.length) return;
    page.selectedIndex = i;
    if (narrow.matches && !get('panel').classList.contains('rb-grid')) toggle(false);
    void load();
  }
  btn('prev').onclick = () => jump(page.selectedIndex - 1);
  btn('forward').onclick = () => jump(page.selectedIndex + 1);
  function selectPage() {
    const i = page.selectedIndex;
    btn('prev').disabled = i <= 0;
    btn('forward').disabled = i >= sheets.length - 1;
    get('total').textContent = '/ ' + sheets.length;
    get('name').textContent = files[sheets[i]!.file]!.name;
    for (const button of thumbs.querySelectorAll('button')) button.removeAttribute('aria-current');
    const current = thumbs.children[i];
    current?.setAttribute('aria-current', 'page');
    if (!thumbs.hidden) current?.scrollIntoView({ block: 'nearest' });
  }
  async function thumbnails() {
    if (previews || !sheets.length) return;
    previews = new AbortController();
    const { signal } = previews;
    try {
      const engine = await import('./pdf-render');
      signal.throwIfAborted();
      const result = await engine.renderPdf(files, sheets, 'preview', signal, () => {});
      signal.throwIfAborted();
      result.images.forEach(({ blob }, i) => {
        const image = document.createElement('img');
        image.alt = '';
        image.src = URL.createObjectURL(blob);
        thumbs.children[i]?.prepend(image);
      });
    } catch {
      if (!signal.aborted) thumbs.title = 'Previews unavailable. Choose a page number.';
    }
  }
  function preparePages() {
    previews?.abort();
    previews = undefined;
    thumbs.querySelectorAll('img').forEach((img) => URL.revokeObjectURL(img.src));
    thumbs.title = '';
    thumbs.replaceChildren(
      ...sheets.map((_, i) => {
        const button = document.createElement('button');
        button.textContent = String(i + 1);
        button.setAttribute('aria-label', 'View page ' + (i + 1));
        button.onclick = () => jump(i);
        return button;
      }),
    );
    if (!sheets.length) {
      get('name').textContent = '';
      zoom.value = 'width';
    }
    toggle(!narrow.matches || get('panel').classList.contains('rb-grid'));
  }
  get('panel').onkeydown = (e) => {
    if (dialog.open || e.target === text || !(e.ctrlKey || e.metaKey)) return;
    const key = e.key.toLowerCase();
    if (key === 'z' || key === 'y') {
      e.preventDefault();
      if (!active) return;
      (key === 'y' || e.shiftKey ? redo : undo).click();
    }
  };
  view.onkeydown = (e) => {
    if (e.key === 'PageDown' || e.key === 'PageUp') {
      e.preventDefault();
      jump(page.selectedIndex + (e.key === 'PageDown' ? 1 : -1));
    }
  };
  function close() {
    finishTyping();
    content.disabled = ocr.disabled = paragraph.disabled = true;
    controller?.abort();
    if (active) histories.set(active, { past, removed });
    cancelDrag();
    selected = -1;
    layouts = new WeakMap();
    selection.hidden = true;
    active = draft = undefined;
    resetMarks();
    past = [];
    manage.disabled = true;
    removed = [];
    keyboard = false;
    get('stage').hidden = true;
    if (base.hasAttribute('src')) URL.revokeObjectURL(base.src);
    base.removeAttribute('src');
    ctx.clearRect(0, 0, layer.width, layer.height);
    undo.disabled = redo.disabled = true;
  }
  async function load() {
    close();
    selectPage();
    controls.page();
    const sheet = sheets[page.selectedIndex];
    if (!sheet) return;
    controller = new AbortController();
    const { signal } = controller;
    info('Opening page…');
    try {
      const engine = await import('./pdf-render');
      signal.throwIfAborted();
      const [result] = await Promise.all([
        engine.renderPdf(files, [sheet], 'reader', signal, () => {}, 0.95),
        localFonts(),
        loadTypefaces(),
      ]);
      signal.throwIfAborted();
      base.src = URL.createObjectURL(result.images[0]!.blob);
      await base.decode();
      signal.throwIfAborted();
      layer.width = base.naturalWidth;
      layer.height = base.naturalHeight;
      active = sheet;
      pointsPerUnit = Math.max(result.images[0]!.width, result.images[0]!.height) / 1000;
      properties();
      content.disabled = ocr.disabled = paragraph.disabled = false;
      const history = histories.get(sheet);
      if (history) ({ past, removed } = history);
      get('stage').hidden = false;
      naturalWidth = (result.images[0]!.width * 96) / 72;
      fit();
      view.scrollTo(0, 0);
      paint();
      hint();
    } catch {
      if (!signal.aborted) info('Cannot display this page. Try another page or PDF.');
    }
  }
  function update(enabled: boolean, sources: File[], pages: Sheet[], keepGrid = false) {
    close();
    files = enabled ? sources : [];
    sheets = enabled ? pages : [];
    get('panel').hidden = !sheets.length;
    const i = Math.max(0, Math.min(page.selectedIndex, sheets.length - 1));
    page.replaceChildren(...sheets.map((_, n) => new Option(String(n + 1), String(n + 1))));
    preparePages();
    if (!keepGrid) controls.reset();
    if (sheets.length) {
      page.selectedIndex = i;
      void load();
    }
    if (!pages.length) {
      clearDeviceFonts();
      text.value = '';
      info('');
    }
  }
  page.onchange = () => {
    void load();
    if (narrow.matches && !get('panel').classList.contains('rb-grid')) toggle(false);
  };
  function properties() {
    const mark = active?.ink?.[selected];
    const words = tool.value === 'text' || mark?.tool === 'text';
    get('properties').hidden = tool.value === 'hand' || (tool.value === 'select' && !words);
    get('select-hint').hidden = tool.value !== 'select' || words;
    get('label').hidden = get('size-label').hidden = !words;
    get('load-font').hidden = !words;
    get('weight').hidden = words || tool.value === 'highlight' || tool.value === 'whiteout';
    if (mark?.tool === 'text') {
      pt.value = String(Math.round(mark.size * pointsPerUnit * 10) / 10);
      font.value = mark.font ?? 'Helvetica';
      color.value = mark.color;
    }
  }
  const redact = document.createElement('button');
  redact.id = 'rb-redact';
  redact.dataset.ink = 'redact';
  redact.hidden = true;
  redact.textContent = 'Mark redaction';
  get('tools').append(redact);
  for (const button of get('tools').querySelectorAll<HTMLButtonElement>('button')) {
    button.onclick = () => {
      finishTyping();
      cancelDrag();
      selected = -1;
      keyboard = false;
      tool.value = button.dataset.ink!;
      for (const option of get('tools').querySelectorAll('button'))
        option.setAttribute('aria-pressed', String(option === button));
      layer.classList.toggle('pan', tool.value === 'hand');
      layer.classList.toggle('selecting', tool.value === 'select');
      properties();
      layer.classList.toggle('typing', tool.value === 'text');
      color.value =
        tool.value === 'whiteout'
          ? '#ffffff'
          : tool.value === 'highlight'
            ? '#ffdb00'
            : tool.value === 'sign'
              ? '#101828'
              : '#1745db';
      draft = undefined;
      paint();
      hint();
      if (tool.value === 'text') layer.focus({ preventScroll: true });
    };
  }
  function commit(marks: Ink[], remember = true, index = -1) {
    if (!active) return;
    dialog.close();
    cancelDrag();
    selected = index;
    if (remember) {
      past.push(active.ink ?? []);
      removed = [];
      if (past.length > 25) past.shift();
    }
    active.ink = marks;
    properties();
    changed();
    paint();
    hint();
  }
  undo.onclick = () => {
    if (!active) return;
    const marks = active.ink ?? [];
    if (!past.length && !marks.length) return;
    removed.push(marks);
    commit(past.pop() ?? marks.slice(0, -1), false);
  };
  redo.onclick = () => {
    if (active && removed.length) {
      past.push(active.ink ?? []);
      commit(removed.pop()!, false);
    }
  };
  // One undo step per typing session, including edits made before the user clicks Save.
  let typing:
    | {
        index: number;
        before: Ink[];
        at: typeof cursor;
        savedRedo: Ink[][];
        decoration?: Ink['decoration'];
      }
    | undefined;
  function positionInput() {
    if (!typing) return;
    const at = typing.at;
    const px = ((pt.valueAsNumber || 14) * stage.clientWidth) / (naturalWidth * 0.75);
    text.style.font = textFont(font.value, px);
    text.style.height = needsScript(text.value) ? '1.6em' : '1.25em';
    text.style.color = color.value;
    text.style.left = at.x * 100 + '%';
    text.style.top = at.y * 100 + '%';
    ctx.font = text.style.font;
    ctx.direction = direction(text.value);
    text.style.width =
      Math.min(
        (1 - at.x) * stage.clientWidth,
        Math.max(36, ctx.measureText(text.value).width + 12),
      ) + 'px';
  }
  function beginTyping(index = -1, template?: Ink) {
    if (!active || typing) return;
    const before = active.ink ?? [],
      mark = before[index];
    if (!mark && limitReached(1)) return;
    if (mark && mark.turn !== active.turn) {
      manage.click();
      return;
    }
    if (!pt.validity.valid || !pt.value) pt.value = '14';
    const px = ((pt.valueAsNumber / pointsPerUnit) * Math.max(layer.width, layer.height)) / 1000;
    const at = mark?.points[0] ??
      template?.points[0] ?? {
        x: Math.max(0, Math.min(cursor.x, 1 - px / layer.width)),
        y: Math.max(px / layer.height, Math.min(cursor.y, 1 - (0.25 * px) / layer.height)),
      };
    typing = {
      index: mark ? index : before.length,
      before,
      at,
      savedRedo: removed,
      decoration: template?.decoration,
    };
    selected = -1;
    text.hidden = false;
    text.value = mark?.text ?? template?.text ?? '';
    positionInput();
    paint();
    text.focus({ preventScroll: true });
    if (template?.text) updateTyping();
    if (mark || template) text.select();
    info('Type in Hindi or another language. Enter finishes, Escape cancels.');
  }
  function fits(mark: Ink) {
    const b = layout(mark).bounds;
    return (
      b.left >= -0.001 && b.top >= -0.001 && b.left + b.width <= 1.001 && b.top + b.height <= 1.001
    );
  }
  function updateTyping() {
    if (!typing || !active) return;
    positionInput();
    const { before, index, at } = typing;
    const mark: Ink = {
      tool: 'text',
      text: text.value.trim(),
      decoration: before[index]?.decoration ?? typing.decoration ?? 'none',
      font: font.value,
      size: pt.valueAsNumber / pointsPerUnit,
      color: color.value,
      points: [at],
      turn: active.turn,
    };
    const valid =
      !!pt.value && pt.validity.valid && !!mark.text && validLine(mark.text) && fits(mark);
    text.setAttribute('aria-invalid', String(!valid && !!mark.text));
    const marks = before.slice();
    if (valid) marks[index] = mark;
    active.ink = valid ? marks : before;
    changed();
    paint();
    info(
      valid || !mark.text
        ? 'Enter finishes, Escape cancels.'
        : 'Shorten the line or reduce the size to fit this page.',
    );
  }
  function finishTyping(cancel = false) {
    if (!typing || !active) return;
    const { before, index, savedRedo } = typing;
    typing = undefined;
    text.hidden = true;
    text.value = '';
    text.removeAttribute('aria-invalid');
    const marks = active.ink;
    active.ink = before;
    if (!cancel && marks && marks !== before) {
      get('tools').querySelector<HTMLButtonElement>('[data-ink="select"]')!.click();
      commit(marks, true, index);
    } else {
      removed = savedRedo;
      changed();
      select(before[index] ? index : -1);
    }
  }
  text.oninput = updateTyping;
  get('panel').addEventListener('focusout', (event) => {
    if (!typing) return;
    if (
      event.relatedTarget instanceof Node &&
      (event.relatedTarget === text || get('properties').contains(event.relatedTarget))
    )
      return;
    finishTyping();
  });
  text.onkeydown = (e) => {
    if (e.isComposing || !['Escape', 'Enter'].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Enter' && text.getAttribute('aria-invalid') === 'true') return;
    finishTyping(e.key === 'Escape');
    layer.focus({ preventScroll: true });
  };
  layer.ondblclick = () => {
    if (active?.ink?.[selected]?.tool === 'text') beginTyping(selected);
  };
  for (const field of [font, pt, color])
    field.onchange = () => {
      if (typing) {
        updateTyping();
        return;
      }
      const mark = active?.ink?.[selected];
      if (mark?.tool !== 'text') return;
      const updated = {
        ...mark,
        font: font.value,
        color: color.value,
        size: field === pt ? pt.valueAsNumber / pointsPerUnit : mark.size,
      };
      if (!pt.value || !pt.validity.valid || !fits(updated)) {
        properties();
        info('Choose a text size that fits on this page.');
        return;
      }
      place(updated);
    };
  function start() {
    if (!active || tool.value === 'hand') return;
    if (tool.value === 'text') {
      beginTyping();
      return;
    }
    const size = Number(input('size').value) * (tool.value === 'sign' ? 2 : 3);
    draft = {
      tool: tool.value,
      color: color.value,
      size,
      text: '',
      turn: active.turn,
      points: [cursor],
    };
    paint();
  }
  function move() {
    if (draft && draft.tool !== 'text') {
      if (draft.tool === 'pen' || draft.tool === 'sign') {
        if (draft.points.length < 2000) draft.points.push(cursor);
        else {
          draft = undefined;
          info('This stroke was too long. Draw it in shorter sections.');
        }
      } else if (draft.tool === 'arrow') {
        const from = draft.points[0]!,
          w = layer.width,
          h = layer.height;
        const x = (cursor.x - from.x) * w,
          y = (cursor.y - from.y) * h,
          angle = Math.atan2(y, x);
        const distance = Math.min(Math.hypot(x, y) * 0.4, draft.size * Math.max(w, h) * 0.005);
        const tip = (a: number) => ({
          x: clamp(cursor.x - (distance * Math.cos(angle + a)) / w),
          y: clamp(cursor.y - (distance * Math.sin(angle + a)) / h),
        });
        draft.points = [from, cursor, tip(0.55), cursor, tip(-0.55)];
      } else draft.points[1] = cursor;
    }
    paint();
  }
  function finish() {
    if (!active || !draft) return;
    const mark = draft;
    draft = undefined;
    if (mark.tool !== 'text' && mark.points.length < 2) {
      paint();
      return;
    }
    const first = mark.points[0]!,
      last = mark.points.at(-1)!;
    if (
      ['box', 'ellipse', 'highlight', 'whiteout', 'redact'].includes(mark.tool) &&
      (first.x === last.x || first.y === last.y)
    ) {
      paint();
      info('Drag diagonally to cover an area.');
      return;
    }
    if (limitReached(mark.points.length)) return;
    commit([...(active.ink ?? []), mark]);
  }
  function limitReached(points: number) {
    const count = sheets.reduce(
      (n, s) => n + (s.ink ?? []).reduce((a, m) => a + m.points.length, 0),
      0,
    );
    if (count + points > 30000 || (active?.ink?.length ?? 0) >= 200) {
      paint();
      info('Mark limit reached. Save this PDF before adding more.');
      return true;
    }
    return false;
  }
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  function point(e: PointerEvent) {
    const r = layer.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
  }
  selection.onpointerdown = (e) => {
    const grip = (e.target as HTMLElement).dataset.grip;
    const mark = active?.ink?.[selected];
    if (!mark || !grip || !e.isPrimary || e.button !== 0 || drag) return;
    e.preventDefault();
    layer.focus({ preventScroll: true });
    layer.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, start: point(e), layout: layout(mark), preview: mark, grip };
  };
  function transform(d: NonNullable<typeof drag>, e: PointerEvent) {
    const to = point(e),
      dir = d.grip;
    if (!dir) return d.layout.shift(d.start, to);
    const b = d.layout.bounds;
    const anchor = {
      x: b.left + (dir.includes('w') ? b.width : 0),
      y: b.top + (dir.includes('n') ? b.height : 0),
    };
    const dx = (to.x - d.start.x) * (dir.includes('w') ? -1 : 1);
    const dy = (to.y - d.start.y) * (dir.includes('n') ? -1 : 1);
    if (dir === 'e') return d.layout.resize(anchor, 1 + dx / b.width, 1);
    if (dir === 's') return d.layout.resize(anchor, 1, 1 + dy / b.height);
    const w = layer.width,
      h = layer.height;
    const k =
      (dx * b.width * w * w + dy * b.height * h * h) /
      ((b.width * w) ** 2 + (b.height * h) ** 2 || 1);
    return d.layout.resize(anchor, 1 + k);
  }
  layer.onpointerdown = (e) => {
    if (!active || !e.isPrimary || e.button !== 0 || drag) return;
    if (typing) {
      finishTyping();
      layer.focus({ preventScroll: true });
      return;
    }
    if (tool.value === 'text') {
      e.preventDefault();
      keyboard = false;
      cursor = point(e);
      beginTyping();
      return;
    }
    keyboard = false;
    layer.focus({ preventScroll: true });
    layer.setPointerCapture(e.pointerId);
    if (tool.value === 'hand') {
      pan = { x: e.clientX + view.scrollLeft, y: e.clientY + view.scrollTop };
      return;
    }
    cursor = point(e);
    if (tool.value === 'select') {
      select(pick(cursor, e.pointerType === 'touch' ? 10 : 5));
      const mark = active.ink?.[selected];
      layer.classList.toggle('over-mark', !!mark);
      if (mark) drag = { id: e.pointerId, start: cursor, layout: layout(mark), preview: mark };
      return;
    }
    start();
  };
  layer.onpointermove = (e) => {
    if (tool.value === 'select') {
      if (drag) {
        if (drag.id !== e.pointerId) return;
        drag.preview = transform(drag, e);
        paint();
      } else if (e.pointerType !== 'touch')
        layer.classList.toggle('over-mark', pick(point(e), 5) !== -1);
      return;
    }
    if (pan && layer.hasPointerCapture(e.pointerId)) {
      view.scrollTo(pan.x - e.clientX, pan.y - e.clientY);
      return;
    }
    if (draft && layer.hasPointerCapture(e.pointerId)) {
      cursor = point(e);
      move();
    }
  };
  layer.onlostpointercapture = (e) => {
    pan = undefined;
    if (drag?.id === e.pointerId) {
      cancelDrag();
      paint();
    }
  };
  layer.onpointerup = (e) => {
    if (drag?.id === e.pointerId) {
      const mark = transform(drag, e);
      drag = undefined;
      place(mark);
      paint();
      return;
    }
    if (draft && layer.hasPointerCapture(e.pointerId)) {
      cursor = point(e);
      move();
      finish();
    }
  };
  layer.onpointercancel = (e) => {
    if (!e.isPrimary) return;
    cancelDrag();
    draft = undefined;
    paint();
  };
  layer.onkeydown = (e) => {
    const selectedMark = active?.ink?.[selected];
    if (selectedMark && !drag) {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        commit(active!.ink!.filter((_, i) => i !== selected));
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        duplicate(selected);
        return;
      }
      if (e.key === 'F2' && selectedMark.tool === 'text') {
        e.preventDefault();
        beginTyping(selected);
        return;
      }
    }
    if (selectedMark && !drag && !e.ctrlKey && !e.metaKey && ['+', '=', '-'].includes(e.key)) {
      e.preventDefault();
      const current = layout(selectedMark),
        b = current.bounds;
      place(
        current.resize(
          { x: b.left + b.width / 2, y: b.top + b.height / 2 },
          e.key === '-' ? 1 / 1.1 : 1.1,
        ),
      );
      return;
    }
    if (!['ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'Enter', 'Escape'].includes(e.key))
      return;
    e.preventDefault();
    e.stopPropagation();
    if (tool.value === 'select') {
      const marks = active?.ink;
      if (!marks?.length) return;
      if (e.key === 'Escape') {
        cancelDrag();
        select(-1);
      } else if (!drag) {
        if (e.key === 'Enter') {
          select(
            (e.shiftKey ? Math.max(0, selected) - 1 + marks.length : selected + 1) % marks.length,
          );
        } else if (selected >= 0) {
          const step = e.shiftKey ? 10 : 1;
          const r = layer.getBoundingClientRect();
          const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0;
          const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0;
          place(
            layout(marks[selected]!).shift({ x: 0, y: 0 }, { x: dx / r.width, y: dy / r.height }),
          );
        }
      }
      return;
    }
    keyboard = true;
    const step = e.shiftKey ? 0.05 : 0.01;
    if (e.key === 'Enter') {
      if (draft) finish();
      else start();
      return;
    }
    if (e.key === 'Escape') {
      draft = undefined;
      keyboard = false;
      paint();
      return;
    }
    cursor = {
      x: clamp(cursor.x + (e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0)),
      y: clamp(cursor.y + (e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0)),
    };
    move();
  };
  layer.onblur = () => {
    cancelDrag();
    keyboard = false;
    draft = undefined;
    paint();
  };
  const controls = ribbon({
    files: () => files,
    sheets: () => sheets,
    jump,
    toggle,
    info,
    fit,
    reload: () => {
      changed();
      update(true, files, sheets, true);
    },
    insert(mark) {
      if (!active || limitReached(mark.points.length)) return;
      mark.turn = active.turn;
      if (mark.tool === 'text') {
        get('tools').querySelector<HTMLButtonElement>('[data-ink="text"]')!.click();
        pt.value = String(Math.round(mark.size * pointsPerUnit * 10) / 10);
        font.value = mark.font ?? 'Helvetica';
        color.value = mark.color;
        beginTyping(-1, mark);
        text.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        return;
      }
      get('tools').querySelector<HTMLButtonElement>('[data-ink="select"]')!.click();
      const marks = [...(active.ink ?? []), mark];
      commit(marks, true, marks.length - 1);
    },
    prepareInk,
  });
  return update;
}
