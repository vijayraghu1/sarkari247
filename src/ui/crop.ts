import {
  adjustAngle,
  bounds,
  rotateContext,
  rotateCrop,
  validateCrop,
  type Crop,
} from '../core/crop';
export function cropEditor(photo: HTMLImageElement, changed: () => void) {
  const canvas = document.querySelector<HTMLCanvasElement>('#crop-canvas')!;
  const fields = document.querySelector<HTMLFieldSetElement>('#crop-settings')!;
  const inputs = Array.from(fields.querySelectorAll<HTMLInputElement>('input[type="number"]'));
  const hint = document.querySelector<HTMLElement>('#crop-hint')!;
  const slider = fields.querySelector<HTMLInputElement>('#crop-angle')!;
  const label = fields.querySelector<HTMLOutputElement>('#angle-value')!;
  let angle = 0,
    anchor: Crop | undefined;
  function updateAngle(degrees: number) {
    angle = degrees;
    slider.value = String(degrees);
    label.value = slider.value + '°';
    slider.setAttribute('aria-valuetext', label.value);
  }
  const size = () => ({ width: photo.naturalWidth, height: photo.naturalHeight });
  const full = () => ({ ...bounds(size(), angle), angle, x: 0, y: 0 });
  function read() {
    const [x, y, width, height] = inputs.map((input) => input.valueAsNumber);
    return validateCrop(size(), { x: x!, y: y!, width: width!, height: height!, angle });
  }
  function write(c: Crop) {
    updateAngle(c.angle);
    inputs.forEach((input, i) => (input.value = String([c.x, c.y, c.width, c.height][i])));
  }
  function set(c: Crop) {
    anchor = undefined;
    write(c);
    changed();
  }
  function reset() {
    anchor = undefined;
    updateAngle(0);
    drag = undefined;
    if (photo.naturalWidth) write(full());
    else inputs.forEach((input) => (input.value = ''));
    canvas.width = canvas.height = 1;
  }
  function draw() {
    const area = full();
    const factor = Math.min(1600 / area.width, 1400 / area.height, 10);
    canvas.width = Math.max(1, Math.round(area.width * factor));
    canvas.height = Math.max(1, Math.round(area.height * factor));
    const ctx = canvas.getContext('2d')!;
    ctx.scale(canvas.width / area.width, canvas.height / area.height);
    ctx.save();
    if (document.querySelector<HTMLSelectElement>('#image-format')!.value === 'image/jpeg') {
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
    ctx.fillStyle = 'rgba(3,12,40,.57)';
    ctx.beginPath();
    ctx.rect(0, 0, area.width, area.height);
    ctx.rect(x, y, w, h);
    ctx.fill('evenodd');
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 4 / factor;
    ctx.strokeRect(x, y, w, h);
    ctx.lineWidth = 1.5 / factor;
    ctx.strokeStyle = 'rgba(255,255,255,.72)';
    ctx.beginPath();
    for (const t of [1 / 3, 2 / 3]) {
      ctx.moveTo(x + t * w, y);
      ctx.lineTo(x + t * w, y + h);
      ctx.moveTo(x, y + t * h);
      ctx.lineTo(x + w, y + t * h);
    }
    ctx.stroke();
  }
  function show(visible: boolean) {
    canvas.hidden = !visible;
    if (visible) draw();
  }
  function check(ready: boolean) {
    fields.disabled = !ready;
    if (!ready) {
      hint.textContent = 'Choose an image to start.';
      return false;
    }
    try {
      const c = read();
      hint.textContent =
        c.width +
        ' × ' +
        c.height +
        ' px · ' +
        angle +
        '° · Drag to select or use the pixel fields.';
      return true;
    } catch {
      hint.textContent = 'Use whole pixels and keep the crop inside the image.';
      return false;
    }
  }
  slider.oninput = () => {
    if (!anchor) {
      try {
        anchor = read();
      } catch {
        anchor = full();
      }
    }
    write(adjustAngle(size(), anchor, slider.valueAsNumber));
    changed();
  };
  for (const input of inputs)
    input.oninput = () => {
      anchor = undefined;
      changed();
    };
  for (const button of fields.querySelectorAll('button'))
    button.onclick = () => {
      if (button.id === 'crop-reset') {
        updateAngle(0);
        set(full());
        return;
      }
      if (button.dataset['turn']) {
        let c;
        try {
          c = read();
        } catch {
          c = full();
        }
        set(rotateCrop(size(), c, button.dataset['turn'] === 'right'));
        return;
      }
      const aspect = Number(button.dataset['aspect']);
      const area = full();
      const width = Math.max(1, Math.min(area.width, Math.round(area.height * aspect)));
      const height = Math.max(1, Math.min(area.height, Math.round(area.width / aspect)));
      set({
        angle,
        width,
        height,
        x: Math.floor((area.width - width) / 2),
        y: Math.floor((area.height - height) / 2),
      });
    };
  function point(event: PointerEvent) {
    const rect = canvas.getBoundingClientRect(),
      area = full();
    const pos = (v: number, n: number) => Math.max(0, Math.min(n, Math.round(v * n)));
    return {
      x: pos((event.clientX - rect.left) / rect.width, area.width),
      y: pos((event.clientY - rect.top) / rect.height, area.height),
    };
  }
  let drag: { x: number; y: number; id: number } | undefined;
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || drag) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { ...point(e), id: e.pointerId };
  };
  canvas.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const { x, y } = point(e),
      width = Math.abs(x - drag.x),
      height = Math.abs(y - drag.y);
    if (width && height)
      set({ angle, width, height, x: Math.min(x, drag.x), y: Math.min(y, drag.y) });
  };
  canvas.onlostpointercapture = () => {
    drag = undefined;
  };
  return { reset, show, check, read };
}
