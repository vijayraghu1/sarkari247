import type { Ink, Sheet } from '../core/pdf-pages';
export function attachInk(changed: () => void) {
  const get = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById('ink-' + id) as T;
  const input = (id: string) => get<HTMLInputElement>(id);
  const layer = get<HTMLCanvasElement>('layer'),
    ctx = layer.getContext('2d')!;
  const base = get<HTMLImageElement>('base'),
    page = get<HTMLSelectElement>('page'),
    tool = input('tool'),
    color = input('color'),
    text = input('text');
  const undo = get<HTMLButtonElement>('undo'),
    redo = get<HTMLButtonElement>('redo');
  let sheets: Sheet[] = [],
    files: File[] = [],
    controller: AbortController | undefined;
  let active: Sheet | undefined,
    draft: Ink | undefined,
    removed: Ink[] = [];
  let cursor = { x: 0.5, y: 0.5 },
    keyboard = false;
  const info = (s: string) => (get('info').textContent = s);
  function hint() {
    if (!active) return;
    const help =
      tool.value === 'text'
        ? 'Enter text, then tap where its baseline should start.'
        : tool.value === 'sign'
          ? 'Draw your signature using one or more strokes.'
          : 'Drag on the page to add a mark.';
    info(help + ' Page ' + (page.selectedIndex + 1) + ' · ' + (active.ink?.length ?? 0) + ' marks');
  }
  function paint() {
    ctx.clearRect(0, 0, layer.width, layer.height);
    if (!active) return;
    undo.disabled = !active.ink?.length;
    redo.disabled = !removed.length;
    for (const m of [...(active.ink ?? []), draft]) {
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
          ctx.font = ctx.lineWidth + 'px Arial, sans-serif';
          ctx.fillText(m.text, x, y);
          break;
        case 'highlight':
          ctx.globalAlpha = 0.35;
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
  function close() {
    controller?.abort();
    active = draft = undefined;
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
    const sheet = sheets[page.selectedIndex];
    if (!sheet) return;
    controller = new AbortController();
    const { signal } = controller;
    info('Opening page…');
    try {
      const engine = await import('./pdf-render');
      signal.throwIfAborted();
      const result = await engine.renderPdf(files, [sheet], 'compare', signal, () => {}, 0.95);
      signal.throwIfAborted();
      base.src = URL.createObjectURL(result.images[0]!.blob);
      await base.decode();
      signal.throwIfAborted();
      layer.width = base.naturalWidth;
      layer.height = base.naturalHeight;
      active = sheet;
      get('stage').hidden = false;
      paint();
      hint();
    } catch {
      if (!signal.aborted) info('Cannot display this page. Try another page or PDF.');
    }
  }
  function update(enabled: boolean, sources: File[], pages: Sheet[]) {
    close();
    files = enabled ? sources : [];
    sheets = enabled ? pages : [];
    get('panel').hidden = !sheets.length;
    const i = Math.max(0, Math.min(page.selectedIndex, sheets.length - 1));
    page.replaceChildren(...sheets.map((_, n) => new Option(String(n + 1), String(n + 1))));
    if (sheets.length) {
      page.selectedIndex = i;
      void load();
    }
    if (!pages.length) {
      text.value = '';
      info('');
    }
  }
  page.onchange = () => void load();
  tool.onchange = () => {
    get('label').hidden = tool.value !== 'text';
    get('weight').hidden = tool.value === 'highlight';
    color.value =
      tool.value === 'highlight' ? '#ffdb00' : tool.value === 'sign' ? '#101828' : '#1745db';
    draft = undefined;
    paint();
    hint();
  };
  function commit(marks: Ink[]) {
    if (!active) return;
    active.ink = marks;
    changed();
    paint();
    hint();
  }
  undo.onclick = () => {
    const marks = active?.ink;
    if (!marks?.length) return;
    removed.push(marks.at(-1)!);
    commit(marks.slice(0, -1));
  };
  redo.onclick = () => {
    if (active && removed.length) commit([...(active.ink ?? []), removed.pop()!]);
  };
  function start() {
    if (!active) return;
    if (tool.value === 'text' && (!text.value.trim() || /[^ -~]/.test(text.value))) {
      info('Type a note using English letters, numbers or basic punctuation.');
      return;
    }
    const size =
      Number(input('size').value) * (tool.value === 'text' ? 24 : tool.value === 'sign' ? 2 : 3);
    if (tool.value === 'text') {
      ctx.font = (size * Math.max(layer.width, layer.height)) / 1000 + 'px Arial, sans-serif';
      if (
        ctx.measureText(text.value.trim()).width > (1 - cursor.x) * layer.width ||
        cursor.y * layer.height < (0.8 * size * Math.max(layer.width, layer.height)) / 1000
      ) {
        info('The note does not fit. Place it farther left or lower, or reduce the size.');
        return;
      }
    }
    draft = {
      tool: tool.value,
      color: color.value,
      size,
      text: tool.value === 'text' ? text.value.trim() : '',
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
      ['box', 'ellipse', 'highlight'].includes(mark.tool) &&
      (first.x === last.x || first.y === last.y)
    ) {
      paint();
      info('Drag diagonally to cover an area.');
      return;
    }
    const count = sheets.reduce(
      (n, s) => n + (s.ink ?? []).reduce((a, m) => a + m.points.length, 0),
      0,
    );
    if (count + mark.points.length > 30000 || (active.ink?.length ?? 0) >= 200) {
      paint();
      info('Mark limit reached. Save this PDF before adding more.');
      return;
    }
    removed = [];
    commit([...(active.ink ?? []), mark]);
  }
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  function point(e: PointerEvent) {
    const r = layer.getBoundingClientRect();
    cursor = { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
  }
  layer.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    keyboard = false;
    layer.setPointerCapture(e.pointerId);
    point(e);
    start();
  };
  layer.onpointermove = (e) => {
    if (draft && layer.hasPointerCapture(e.pointerId)) {
      point(e);
      move();
    }
  };
  layer.onpointerup = (e) => {
    if (draft && layer.hasPointerCapture(e.pointerId)) {
      point(e);
      move();
      finish();
    }
  };
  layer.onpointercancel = () => {
    draft = undefined;
    paint();
  };
  layer.onkeydown = (e) => {
    if (!['ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'Enter', 'Escape'].includes(e.key))
      return;
    e.preventDefault();
    e.stopPropagation();
    keyboard = true;
    const step = e.shiftKey ? 0.05 : 0.01;
    if (e.key === 'Enter') {
      if (draft) finish();
      else {
        start();
        if (tool.value === 'text') finish();
      }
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
    keyboard = false;
    draft = undefined;
    paint();
  };
  return update;
}
