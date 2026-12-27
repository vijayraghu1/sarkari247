import type { Ink, Sheet } from '../core/pdf-pages';
import { direction, needsScript, scriptLine, textFont } from './pdf-font';

type Change = { index: number; mark: Ink };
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
  const edits: Change[] = [],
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
        ctx.fillText(mark.text, a.x * width, a.y * height);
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
    undo.disabled = busy || !edits.length;
    redo.disabled = busy || !future.length;
    save.disabled = busy || savedAt === edits.length;
    if (layer) {
      layer.style.pointerEvents = mode ? 'auto' : 'none';
      layer.style.touchAction = mode ? 'none' : 'auto';
      layer.style.cursor = mode === 'text' ? 'text' : 'crosshair';
    }
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.mark === mode));
    input.hidden = mode !== 'text';
    paint();
  }
  function commit(mark: Ink) {
    if (edits.length >= 500) {
      tip.textContent = 'Save this copy before adding more marks.';
      return;
    }
    if (savedAt > edits.length) savedAt = -1;
    edits.push({ index, mark });
    future.length = 0;
    changed(true);
    tip.textContent = 'Save or undo changes before switching editors.';
    update();
  }
  function mount(sheet: HTMLElement, page: number, rotation: number) {
    index = page;
    turn = rotation;
    draft = undefined;
    const base = sheet.querySelector('canvas')!;
    layer = document.createElement('canvas');
    layer.width = base.width;
    layer.height = base.height;
    layer.setAttribute('aria-hidden', 'true');
    sheet.append(layer);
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
        size: mode === 'text' ? 22 : 3,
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
    draft = undefined;
    tip.textContent =
      mode === 'text'
        ? 'Type, then click the page.'
        : mode
          ? 'Drag on the page. Select the tool again to stop.'
          : '';
    update();
    if (mode === 'text') input.focus();
  }
  undo.onclick = () => {
    if (!busy && edits.length) {
      future.push(edits.pop()!);
      changed(savedAt !== edits.length);
      tip.textContent = '';
      update();
    }
  };
  redo.onclick = () => {
    if (!busy && future.length) {
      edits.push(future.pop()!);
      changed(savedAt !== edits.length);
      tip.textContent = '';
      update();
    }
  };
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
      savedAt = edits.length;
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
      input.hidden = true;
      tip.textContent = '';
      for (const b of buttons) b.removeAttribute('aria-pressed');
    },
    { once: true },
  );
  return { mount, select, sheet };
}
