import type { Ink, Sheet } from '../core/pdf-pages';
import { direction, needsScript, scriptLine, textFont } from './pdf-font';

type Item = { index: number; mark: Ink };
type Change = { item: Item; resize?: { before: number; after: number } };
export function setup(
  file: File,
  count: number,
  signal: AbortSignal,
  changed: (dirty: boolean, saved?: File) => void,
) {
  const el = (id: string) => document.getElementById('q-' + id)!;
  const buttons = el('actions').querySelectorAll<HTMLButtonElement>('[data-mark]');
  const input = el('label') as HTMLInputElement;
  const tip = el('tip');
  const undo = el('undo') as HTMLButtonElement,
    redo = el('redo') as HTMLButtonElement,
    save = el('save') as HTMLButtonElement;
  const sizeField = el('size') as HTMLInputElement,
    smaller = el('shrink') as HTMLButtonElement,
    larger = el('grow') as HTMLButtonElement;
  const textTools = el('text-tools');
  const outline = document.createElement('div');
  outline.className = 'text-selection';
  const boxes = new Map<Ink, { left: number; top: number; right: number; bottom: number }>();
  let selected: Ink | undefined,
    extent = 1,
    points = 16,
    typing: Change | undefined;
  const edits: Item[] = [],
    history: Change[] = [],
    future: Change[] = [];
  let savedAt = 0,
    mode = '',
    busy = false,
    turn = 0,
    index = 0;
  let layer: HTMLCanvasElement | undefined, draft: Ink | undefined;
  function paint() {
    if (!layer) return;
    const ctx = layer.getContext('2d')!;
    const { width: w, height: h } = layer;
    ctx.clearRect(0, 0, w, h);
    boxes.clear();
    outline.hidden = true;
    function draw(mark: Ink) {
      ctx.save();
      const angle = (turn - mark.turn + 360) % 360;
      const width = angle % 180 ? h : w,
        height = angle % 180 ? w : h;
      ctx.translate(w / 2, h / 2);
      ctx.rotate((angle * Math.PI) / 180);
      ctx.translate(-width / 2, -height / 2);
      const a = mark.points[0]!,
        b = mark.points.at(-1)!;
      const size = (mark.size * Math.max(w, h)) / 1000;
      ctx.fillStyle = ctx.strokeStyle = mark.color;
      ctx.lineWidth = size;
      ctx.lineCap = ctx.lineJoin = 'round';
      if (mark.tool === 'text') {
        ctx.font = textFont(mark.font, size);
        ctx.direction = direction(mark.text);
        ctx.textAlign = 'left';
        const x = a.x * width,
          y = a.y * height;
        ctx.fillText(mark.text, x, y);
        const metrics = ctx.measureText(mark.text);
        const matrix = ctx.getTransform();
        const from = matrix.transformPoint({
          x: x - 2,
          y: y - Math.max(size * 0.8, metrics.actualBoundingBoxAscent) - 2,
        });
        const to = matrix.transformPoint({
          x: x + metrics.width + 2,
          y: y + Math.max(size * 0.2, metrics.actualBoundingBoxDescent) + 2,
        });
        const left = Math.min(from.x, to.x) / w,
          right = Math.max(from.x, to.x) / w;
        const top = Math.min(from.y, to.y) / h,
          bottom = Math.max(from.y, to.y) / h;
        boxes.set(mark, { left, right, top, bottom });
        if (mode === 'text' && selected === mark) {
          outline.hidden = false;
          Object.assign(outline.style, {
            left: left * 100 + '%',
            top: top * 100 + '%',
            width: (right - left) * 100 + '%',
            height: (bottom - top) * 100 + '%',
          });
        }
      } else if (mark.tool === 'pen') {
        ctx.beginPath();
        for (const point of mark.points) ctx.lineTo(point.x * width, point.y * height);
        ctx.stroke();
      } else {
        const rect: [number, number, number, number] = [
          a.x * width,
          a.y * height,
          (b.x - a.x) * width,
          (b.y - a.y) * height,
        ];
        if (mark.tool === 'highlight') {
          ctx.globalAlpha = 0.35;
          ctx.fillRect(...rect);
        } else ctx.strokeRect(...rect);
      }
      ctx.restore();
    }
    for (const item of edits) if (item.index === index) draw(item.mark);
    if (draft) draw(draft);
  }
  function update() {
    undo.disabled = busy || !history.length;
    textTools.hidden = mode !== 'text';
    sizeField.disabled = busy;
    smaller.disabled = busy || points <= 4;
    larger.disabled = busy || points >= 240;
    redo.disabled = busy || !future.length;
    save.disabled = busy || savedAt === history.length;
    if (layer) {
      layer.style.pointerEvents = mode ? 'auto' : 'none';
      layer.style.touchAction = mode ? 'none' : 'auto';
      layer.style.cursor = mode === 'text' ? 'text' : 'crosshair';
    }
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.mark === mode));

    paint();
  }
  function record(change: Change) {
    if (savedAt > history.length) savedAt = -1;
    history.push(change);
    future.length = 0;
    changed(true);
  }
  function pick(mark?: Ink) {
    typing = undefined;
    selected = mark?.tool === 'text' ? mark : undefined;
    if (selected) points = Math.round((selected.size * extent) / 1000);
    sizeField.value = String(points);
  }
  function resize(value: number, continuous = false) {
    if (busy || !Number.isFinite(value) || value < 4 || value > 240) return;
    points = Math.round(value);
    if (!continuous) sizeField.value = String(points);
    const item = edits.find((e) => e.mark === selected);
    if (item) {
      const before = item.mark.size,
        after = (points * 1000) / extent;
      if (before !== after) {
        if (continuous && typing?.resize && typing === history.at(-1) && history.length !== savedAt)
          typing.resize.after = after;
        else {
          const change = { item, resize: { before, after } };
          record(change);
          typing = continuous ? change : undefined;
        }
        item.mark.size = after;
      }
    }
    update();
  }
  sizeField.value = String(points);
  sizeField.oninput = () => resize(sizeField.valueAsNumber, true);
  sizeField.onchange = sizeField.onblur = () => {
    typing = undefined;
    sizeField.value = String(points);
  };
  smaller.onclick = () => resize(points - 1);
  larger.onclick = () => resize(points + 1);
  input.oninput = () => {
    pick();
    update();
  };
  function commit(mark: Ink) {
    if (edits.length >= 500) {
      tip.textContent = 'Save this copy before adding more marks.';
      return;
    }
    const item = { index, mark };
    edits.push(item);
    record({ item });
    pick(mark);
    tip.textContent = selected
      ? 'Text selected. Adjust size below.'
      : 'Save or undo changes before switching editors.';
    update();
  }
  function mount(sheet: HTMLElement, page: number, rotation: number, pageExtent: number) {
    if (index !== page) pick();
    extent = pageExtent;
    index = page;
    turn = rotation;
    draft = undefined;
    const base = sheet.querySelector('canvas')!;
    layer = document.createElement('canvas');
    layer.width = base.width;
    layer.height = base.height;
    layer.setAttribute('aria-hidden', 'true');
    sheet.append(layer, outline);
    const target = layer;
    const point = (e: PointerEvent) => {
      const r = target.getBoundingClientRect();
      return {
        x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
        y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
      };
    };
    target.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0 || !mode || busy || target !== layer) return;
      if (mode === 'text') {
        const { x, y } = point(e);
        const hit = edits.findLast(({ mark }) => {
          const box = boxes.get(mark);
          return box && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
        });
        if (hit) {
          pick(hit.mark);
          tip.textContent = 'Text selected. Adjust size below.';
          update();
          return;
        }
      }
      const text = mode === 'text' ? input.value.trim() : '';
      if (mode === 'text' && !text) {
        input.focus();
        return;
      }
      const mark: Ink = {
        tool: mode,
        points: [point(e)],
        turn,
        color: mode === 'highlight' ? '#ffcf00' : '#1654c0',
        text,
        size: mode === 'text' ? (points * 1000) / extent : 3,
      };
      if (mode === 'text') {
        try {
          if (needsScript(text)) mark.script = scriptLine(text);
          commit(mark);
        } catch {
          tip.textContent = 'Try a shorter line of text.';
        }
        return;
      }
      target.setPointerCapture(e.pointerId);
      draft = mark;
    };
    target.onpointermove = (e) => {
      if (!draft || !target.hasPointerCapture(e.pointerId)) return;
      if (mode !== 'pen') draft.points.length = 1;
      if (draft.points.length < 1500) draft.points.push(point(e));
      paint();
    };
    target.onpointerup = (e) => {
      if (!draft || !target.hasPointerCapture(e.pointerId)) return;
      const mark = draft;
      draft = undefined;
      mark.points.push(point(e));
      commit(mark);
    };
    target.onpointercancel = () => {
      draft = undefined;
      paint();
    };
    update();
  }
  function select(tool: string) {
    mode = mode === tool ? '' : tool;
    pick();
    draft = undefined;
    tip.textContent =
      mode === 'text'
        ? 'Click existing added text to resize it, or type and click to place.'
        : mode
          ? 'Drag on the page. Select the tool again to stop.'
          : '';
    update();
    if (mode === 'text') input.focus();
  }
  function step(back: boolean) {
    if (busy) return;
    const change = (back ? history : future).pop();
    if (!change) return;
    const { item, resize } = change;
    if (resize) item.mark.size = back ? resize.before : resize.after;
    else if (back) edits.pop();
    else edits.push(item);
    (back ? future : history).push(change);
    pick(index === item.index && (resize || !back) ? item.mark : undefined);
    changed(savedAt !== history.length);
    tip.textContent = '';
    update();
  }
  undo.onclick = () => step(true);
  redo.onclick = () => step(false);
  function sheet(i: number): Sheet {
    return {
      index: i,
      file: 0,
      turn: 0,
      ink: edits.filter((c) => c.index === i).map((c) => c.mark),
    };
  }
  save.onclick = async () => {
    if (busy) return;
    busy = true;
    draft = undefined;
    update();
    tip.textContent = 'Preparing copy…';
    try {
      const writer = await import('./pdf-studio-write');
      const result = await writer.write(
        file,
        Array.from({ length: count }, (_, i) => sheet(i)),
        signal,
      );
      if (signal.aborted) return;
      writer.download(result, '-edited');
      savedAt = history.length;
      changed(false, result);
      tip.textContent = 'Edited copy downloaded.';
    } catch {
      if (!signal.aborted)
        tip.textContent =
          'Quick save needs a static PDF without links, comments or forms. Undo changes to open Advanced editor.';
    } finally {
      if (!signal.aborted) {
        busy = false;
        update();
      }
    }
  };
  signal.addEventListener(
    'abort',
    () => {
      undo.onclick = redo.onclick = save.onclick = null;
      undo.disabled = redo.disabled = save.disabled = true;
      input.value = '';
      textTools.hidden = true;
      input.oninput = sizeField.oninput = sizeField.onchange = sizeField.onblur = null;
      smaller.onclick = larger.onclick = null;
      tip.textContent = '';
      for (const b of buttons) b.removeAttribute('aria-pressed');
    },
    { once: true },
  );
  return { mount, select, sheet };
}
