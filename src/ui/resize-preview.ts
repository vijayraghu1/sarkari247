// Load on demand when the resizer has an image or the preset panel is opened.
type ElementById = <T extends HTMLElement = HTMLElement>(id: string) => T;
export function attachResizePreview(
  get: ElementById,
  scale: (n: number) => void,
  invalidate: () => void,
  targetSize: () => { width: number; height: number; fit: string },
  sharedMode: () => boolean,
) {
  const photo = get<HTMLImageElement>('photo'),
    view = get('image-view');
  const input = (id: string) => get<HTMLInputElement>(id);
  const select = (id: string) => get<HTMLSelectElement>(id);
  const measure = select('measure'),
    fit = select('resize-fit'),
    codec = select('image-format');
  const dpi = input('print-dpi'),
    width = input('resize-width'),
    height = input('resize-height'),
    lock = input('ratio');
  const minimum = input('resize-min'),
    maximum = input('resize-max'),
    quality = input('quality');
  const submit = get<HTMLButtonElement>('compress-button'),
    slider = input('resize-percent');
  const quick = get<HTMLButtonElement>('apply-frame');
  quick.onclick = () => (submit.hidden ? get('cancel-image') : submit).click();
  const frames = select('frame-size'),
    label = get('scale-label'),
    caption = get('frame-caption');
  const buttons = get('resize-scale').querySelectorAll<HTMLButtonElement>('[data-scale]');
  let prepared = false;
  const presetFields = [measure, dpi, width, height, fit, minimum, maximum, codec, quality];
  const presetKey = 's247.resize';
  function preset(action: string) {
    if (sharedMode()) return;
    const note = get('preset-note');
    try {
      if (action === 'clear') {
        localStorage.removeItem(presetKey);
        note.textContent = 'Preset deleted.';
        return;
      }
      if (!prepared) {
        note.textContent = 'Choose an image first.';
        return;
      }
      if (action === 'save') {
        if (submit.disabled) throw new Error();
        const values = presetFields.map((f) => (f === fit && lock.checked ? 'contain' : f.value));
        localStorage.setItem(presetKey, JSON.stringify(values));
        note.textContent = 'Preset saved.';
        return;
      }
      const values: unknown = JSON.parse(localStorage.getItem(presetKey) ?? 'null');
      if (
        !Array.isArray(values) ||
        values.length !== presetFields.length ||
        !values.every((v) => typeof v === 'string' && v.length < 32)
      ) {
        note.textContent = 'Save a preset first.';
        return;
      }
      lock.checked = false;
      presetFields.forEach((f, i) => (f.value = values[i]));
      unitRules();
      invalidate();
      note.textContent = 'Preset applied. Review the settings.';
    } catch {
      note.textContent = 'Check the settings and browser storage permissions.';
    }
  }
  for (const action of ['save', 'use', 'clear'])
    get('preset-' + action).onclick = () => preset(action);
  const unitRules = () => {
    width.min = height.min = measure.value === 'px' ? '1' : '0.00001';
    width.step = height.step = measure.value === 'px' ? '1' : 'any';
  };
  unitRules();
  const perInch = (unit: string) =>
    unit === 'mm' ? 25.4 : unit === 'cm' ? 2.54 : unit === 'in' ? 1 : dpi.valueAsNumber;
  let lastUnit = measure.value;
  measure.onchange = () => {
    unitRules();
    const factor = perInch(measure.value) / perInch(lastUnit);
    for (const field of [width, height]) {
      if (!field.value || !Number.isFinite(factor) || factor <= 0) continue;
      const value = field.valueAsNumber * factor;
      field.value = String(
        measure.value === 'px' ? Math.max(1, Math.round(value)) : Number(value.toFixed(5)),
      );
    }
    invalidate();
  };
  function frame(w: string, h: string) {
    lock.checked = false;
    width.value = w;
    height.value = h;
    invalidate();
  }
  frames.onchange = () => {
    const selected = frames.value;
    if (!selected) {
      width.focus();
      width.select();
      return;
    }
    measure.value = selected.endsWith('mm') ? 'mm' : 'px';
    fit.value = 'contain';
    unitRules();
    const [w, h] = selected.replace('mm', '').split('x');
    frame(w!, h!);
  };
  get('swap-frame').onclick = () => {
    if (lock.checked) fit.value = 'contain';
    frame(height.value, width.value);
  };
  slider.oninput = () => {
    lock.checked = true;
    scale(slider.valueAsNumber);
    invalidate();
  };
  return (active: boolean, done: boolean) => {
    prepared = active;
    lastUnit = measure.value;
    get('frame-options').hidden = get('resize-scale').hidden = !active;
    caption.hidden = true;
    view.classList.toggle('frame-done', active && done);
    view.classList.remove('frame-active');
    if (!active) return;
    quick.hidden = done || (!submit.hidden && submit.disabled);
    quick.textContent = submit.hidden ? 'Cancel resize' : 'Resize';
    frames.value = width.value + 'x' + height.value + (measure.value === 'px' ? '' : measure.value);
    if (frames.selectedIndex < 0) frames.value = '';
    get<HTMLButtonElement>('swap-frame').disabled =
      !width.value || !height.value || width.value === height.value;
    slider.disabled = !dpi.validity.valid || !dpi.value;
    const edge = Math.max(photo.naturalWidth, photo.naturalHeight);
    slider.max = String(
      Math.min(
        200,
        Math.floor((8192 * 100) / edge),
        Math.floor(100 * Math.sqrt(12000000 / (photo.naturalWidth * photo.naturalHeight))),
      ),
    );
    let pct = 0;
    try {
      const size = targetSize();
      const w = photo.naturalWidth,
        h = photo.naturalHeight;
      const proportional = Math.abs(size.width * h - size.height * w) <= Math.max(w, h);
      if (proportional || lock.checked)
        pct = Math.round((Math.max(size.width, size.height) / edge) * 1000) / 10;
      if (!submit.hidden)
        quick.textContent = 'Resize to ' + size.width + ' × ' + size.height + ' px';
      const jpeg = codec.value === 'image/jpeg';
      view.style.setProperty('--frame-ratio', String(size.width / size.height));
      view.style.setProperty('--frame-fit', size.fit === 'stretch' ? 'fill' : size.fit);
      view.style.setProperty('--frame-paper', jpeg ? 'white' : 'transparent');
      view.classList.add('frame-active');
      const description = proportional
        ? ''
        : size.fit === 'cover'
          ? ' · Center crop'
          : size.fit === 'contain'
            ? jpeg
              ? ' · White padding'
              : ' · Transparent padding'
            : ' · Stretched';
      caption.textContent = 'Preview · ' + size.width + ' × ' + size.height + ' px' + description;
      caption.hidden = done;
    } catch {
      // The main settings panel explains invalid sizes. Never show a stale frame.
    }
    slider.value = String(pct || 100);
    label.textContent = pct ? pct + '%' : 'Custom';
    slider.setAttribute('aria-valuetext', label.textContent);
    for (const b of buttons) {
      b.disabled = slider.disabled;
      b.setAttribute('aria-pressed', String(pct === Number(b.dataset['scale'])));
    }
  };
}
