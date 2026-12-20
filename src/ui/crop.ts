import {
  adjustAngle,
  bounds,
  rotateContext,
  rotateCrop,
  validateCrop,
  type Crop,
} from '../core/crop';
import { centeredFrame, dragFrame, moveFrame, grip, type Handle } from '../core/crop-frame';

type State = { crop: Crop; ratio: number };
type Drag = { start: { x: number; y: number }; crop: Crop; id: number; mode: Handle };
export function cropEditor(photo: HTMLImageElement, changed: () => void) {
  const get = (id: string) => document.getElementById(id)!;
  const button = (id: string) => get('crop-' + id) as HTMLButtonElement;
  const canvas = get('crop-canvas') as HTMLCanvasElement;
  const fields = get('crop-settings') as HTMLFieldSetElement;
  const inputs = Array.from(fields.querySelectorAll<HTMLInputElement>('input[type="number"]'));
  const slider = get('crop-angle') as HTMLInputElement;
  const label = get('angle-value') as HTMLOutputElement;
  const ratios = fields.querySelectorAll<HTMLButtonElement>('[data-aspect]');
  const undo = button('undo'),
    redo = button('redo'),
    grid = button('grid'),
    trim = button('trim');
  let angle = 0,
    ratio = 0,
    showGrid = true;
  let anchor: Crop | undefined, drag: Drag | undefined;
  const history: State[] = [];
  let cursor = -1,
    frame = 0;
  const size = () => ({ width: photo.naturalWidth, height: photo.naturalHeight });
  const full = () => ({ ...bounds(size(), angle), angle, x: 0, y: 0 });
  function read() {
    const [x, y, width, height] = inputs.map((input) => input.valueAsNumber);
    return validateCrop(size(), { x: x!, y: y!, width: width!, height: height!, angle });
  }
  function current() {
    try {
      return read();
    } catch {
      return full();
    }
  }
  function updateAngle(value: number) {
    angle = value;
    slider.value = String(value);
    label.value = slider.value + '°';
    slider.setAttribute('aria-valuetext', label.value);
  }
  function write(c: Crop) {
    updateAngle(c.angle);
    inputs.forEach((input, i) => (input.value = String([c.x, c.y, c.width, c.height][i])));
  }
  function remember() {
    const crop = current(),
      last = history[cursor];
    if (
      last &&
      last.ratio === ratio &&
      (['x', 'y', 'width', 'height', 'angle'] as const).every((k) => last.crop[k] === crop[k])
    )
      return;
    history.splice(cursor + 1);
    history.push({ crop, ratio });
    if (history.length > 41) history.shift();
    cursor = history.length - 1;
    undo.disabled = cursor === 0;
    redo.disabled = true;
  }
  function apply(c: Crop) {
    anchor = undefined;
    write(c);
    remember();
    changed();
  }
  function restore(index: number) {
    const state = history[index];
    if (!state) return;
    drag = anchor = undefined;
    ratio = state.ratio;
    cursor = index;
    write(state.crop);
    changed();
  }
  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    drag = anchor = undefined;
    updateAngle(0);
    history.length = 0;
    cursor = -1;
    ratio = 0;
    showGrid = true;
    grid.setAttribute('aria-pressed', 'true');
    if (photo.naturalWidth) {
      write(full());
      remember();
    } else inputs.forEach((input) => (input.value = ''));
    canvas.width = canvas.height = 1;
  }

  function draw() {
    frame = 0;
    if (canvas.hidden || !photo.naturalWidth) return;
    const area = full();
    const factor = Math.min(1600 / area.width, 1400 / area.height, 10);
    const width = Math.max(1, Math.round(area.width * factor)),
      height = Math.max(1, Math.round(area.height * factor));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(width / area.width, 0, 0, height / area.height, 0, 0);
    ctx.clearRect(0, 0, area.width, area.height);
    ctx.save();
    if ((get('image-format') as HTMLSelectElement).value === 'image/jpeg') {
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, area.width, area.height);
    }
    rotateContext(ctx, size(), angle);
    ctx.drawImage(photo, 0, 0);
    ctx.restore();
    let c;
    try {
      c = read();
    } catch {
      return;
    }
    const { x, y, width: w, height: h } = c;
    const px = area.width / Math.max(1, canvas.getBoundingClientRect().width);
    ctx.fillStyle = 'rgba(3,12,40,.59)';
    ctx.beginPath();
    ctx.rect(0, 0, area.width, area.height);
    ctx.rect(x, y, w, h);
    ctx.fill('evenodd');
    ctx.strokeStyle = '#185dea';
    ctx.lineWidth = 3 * px;
    ctx.strokeRect(x, y, w, h);
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 1.35 * px;
    ctx.strokeRect(x, y, w, h);
    if (showGrid) {
      ctx.lineWidth = px;
      ctx.strokeStyle = 'rgba(255,255,255,.78)';
      ctx.beginPath();
      for (const t of [1 / 3, 2 / 3]) {
        ctx.moveTo(x + t * w, y);
        ctx.lineTo(x + t * w, y + h);
        ctx.moveTo(x, y + t * h);
        ctx.lineTo(x + w, y + t * h);
      }
      ctx.stroke();
    }
    const radius = Math.min(6 * px, w / 6, h / 6);
    ctx.fillStyle = 'white';
    ctx.strokeStyle = '#185dea';
    ctx.lineWidth = 2 * px;
    for (const u of [0, 0.5, 1])
      for (const v of [0, 0.5, 1]) {
        if ((u === 0.5 && v === 0.5) || (u === 0.5 && w < 66 * px) || (v === 0.5 && h < 66 * px))
          continue;
        const inset = radius * 1.15;
        ctx.beginPath();
        ctx.arc(
          x + inset + u * (w - 2 * inset),
          y + inset + v * (h - 2 * inset),
          radius,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.stroke();
      }
  }
  function schedule() {
    if (!frame && !canvas.hidden) frame = requestAnimationFrame(draw);
  }
  new ResizeObserver(schedule).observe(canvas);
  function show(visible: boolean) {
    const opening = canvas.hidden && visible;
    canvas.hidden = get('crop-actions').hidden = !visible;
    if (opening) {
      cancelAnimationFrame(frame);
      draw();
    } else if (visible) schedule();
    else drag = undefined;
  }
  function check(ready: boolean) {
    fields.disabled = !ready;
    const hint = get('crop-hint'),
      selection = get('crop-size'),
      instruction = get('crop-instruction');
    undo.disabled = cursor < 1;
    redo.disabled = cursor >= history.length - 1;
    for (const option of ratios)
      option.setAttribute(
        'aria-pressed',
        String(Math.abs(Number(option.dataset['aspect']) - ratio) < 1e-8),
      );
    trim.hidden = angle % 90 === 0;
    if (!ready) {
      hint.textContent = 'Choose an image to start.';
      return false;
    }
    try {
      const c = read(),
        area = full();
      const entire = c.width === area.width && c.height === area.height;
      selection.textContent = c.width + ' × ' + c.height + ' px';
      instruction.textContent = entire
        ? 'Drag to select a region or adjust the handles.'
        : 'Drag inside to move or pull a handle to resize.';
      hint.textContent = ratio
        ? 'Aspect ratio locked. Choose Free to edit both sides independently.'
        : 'Use the arrow keys on the preview to move by 1 px, or hold Shift for 10 px.';
      return true;
    } catch {
      selection.textContent = 'Check selection';
      instruction.textContent = 'Draw a new crop inside the image.';
      hint.textContent =
        'Use whole pixels inside the image, up to 8,192 per side and 12 megapixels.';
      return false;
    }
  }
  undo.onclick = () => restore(cursor - 1);
  redo.onclick = () => restore(cursor + 1);
  grid.onclick = () => {
    showGrid = !showGrid;
    grid.setAttribute('aria-pressed', String(showGrid));
    schedule();
  };
  trim.onclick = () => {
    const c = current();
    apply(centeredFrame(size(), angle, ratio || c.width / c.height, true));
  };
  slider.oninput = () => {
    anchor ??= current();
    const next = adjustAngle(size(), anchor, slider.valueAsNumber);
    if (ratio) {
      const fitted = centeredFrame(size(), next.angle, ratio);
      const width = Math.min(next.width, fitted.width, Math.round(next.height * ratio));
      const height = Math.max(1, Math.min(next.height, Math.round(width / ratio)));
      next.x += Math.floor((next.width - width) / 2);
      next.y += Math.floor((next.height - height) / 2);
      next.width = Math.max(1, width);
      next.height = height;
    }
    write(next);
    changed();
  };
  slider.onchange = remember;
  for (const [i, input] of inputs.entries()) {
    input.oninput = () => {
      anchor = undefined;
      if (ratio && i >= 2 && input.valueAsNumber > 0)
        inputs[i === 2 ? 3 : 2]!.value = String(
          Math.max(1, Math.round(input.valueAsNumber * (i === 2 ? 1 / ratio : ratio))),
        );
      changed();
    };
    input.onchange = () => {
      try {
        read();
        remember();
      } catch {
        /* Keep partial entries editable. */
      }
    };
  }
  button('reset').onclick = () => {
    ratio = 0;
    updateAngle(0);
    apply(full());
  };
  for (const turn of fields.querySelectorAll<HTMLButtonElement>('[data-turn]'))
    turn.onclick = () => {
      if (ratio) ratio = 1 / ratio;
      apply(rotateCrop(size(), current(), turn.dataset['turn'] === 'right'));
    };
  for (const option of ratios)
    option.onclick = () => {
      ratio = Number(option.dataset['aspect']);
      apply(ratio ? centeredFrame(size(), angle, ratio) : current());
    };
  function locate(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect(),
      area = full();
    const pos = (v: number, n: number) => Math.max(0, Math.min(n, Math.round(v * n)));
    const point = {
      x: pos((e.clientX - rect.left) / rect.width, area.width),
      y: pos((e.clientY - rect.top) / rect.height, area.height),
    };
    const pad = e.pointerType === 'touch' ? 22 : 12;
    const mode =
      drag?.mode ??
      grip(
        current(),
        point,
        area,
        (pad * area.width) / rect.width,
        (pad * area.height) / rect.height,
      );
    canvas.style.cursor =
      mode === 'draw' ? 'crosshair' : mode === 'move' ? 'move' : mode + '-resize';
    return { point, mode };
  }
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0 || drag) return;
    canvas.focus({ preventScroll: true });
    const { point, mode } = locate(e);
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, start: point, mode, crop: current() };
  };
  function move(e: PointerEvent) {
    const { point } = locate(e);
    if (!drag || drag.id !== e.pointerId) return;
    if (drag.mode === 'draw' && (drag.start.x === point.x || drag.start.y === point.y)) return;
    anchor = undefined;
    write(dragFrame(full(), drag.crop, drag.start, point, drag.mode, ratio));
    changed();
  }
  canvas.onpointermove = move;
  canvas.onpointerup = (e) => {
    if (drag?.id !== e.pointerId) return;
    move(e);
    drag = undefined;
    remember();
  };
  function cancelDrag() {
    if (!drag) return;
    write(drag.crop);
    drag = undefined;
    changed();
  }
  canvas.onpointercancel = canvas.onlostpointercapture = cancelDrag;
  canvas.onkeydown = (e) => {
    const key = e.key.toLowerCase();
    if (key === 'escape') {
      cancelDrag();
      return;
    }
    if (drag) return;
    if ((e.ctrlKey || e.metaKey) && (key === 'z' || key === 'y')) {
      e.preventDefault();
      restore(cursor + (key === 'y' || e.shiftKey ? 1 : -1));
      return;
    }
    if (!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    const step = e.shiftKey ? 10 : 1;
    apply(
      moveFrame(
        full(),
        current(),
        key === 'arrowleft' ? -step : key === 'arrowright' ? step : 0,
        key === 'arrowup' ? -step : key === 'arrowdown' ? step : 0,
      ),
    );
  };
  return { reset, show, check, read };
}
