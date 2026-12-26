import { splitPlan, type SplitMode } from '../core/split-plan';
import { pageNumbers } from '../core/pdf-pages';

const help: Record<SplitMode, string> = {
  single: 'Tick thumbnails to set the page list, or leave this field blank for all pages.',
  pages: 'Each selected page becomes a separate PDF. Multiple files download together as a ZIP.',
  fixed: 'Count from the first selected page. The last file includes any remaining pages.',
  ranges: 'Each comma starts a new PDF. For example, 1-3, 4-6, 7 creates three files.',
};
export function attachSplit(changed: () => void, checked: () => number[]) {
  const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const range = get<HTMLInputElement>('pages-range'),
    step = get<HTMLInputElement>('split-step'),
    run = get<HTMLButtonElement>('pages-run'),
    parts = get('split-parts'),
    summary = get('split-summary');
  const radios = Array.from(get('split-modes').querySelectorAll('input'));
  const edge = get<HTMLInputElement>('export-edge'),
    resolution = get<HTMLSelectElement>('export-resolution'),
    quality = get<HTMLInputElement>('export-quality'),
    format = get<HTMLSelectElement>('pages-type');
  get('pages-images').oninput = changed;
  const mode = () => radios.find((el) => el.checked)!.value as SplitMode;
  let count = 0;
  const plan = () => splitPlan(range.value, count, mode(), step.valueAsNumber);
  function choose(indices: number[]) {
    range.value = indices.map((i) => i + 1).join(', ');
  }
  for (const name of ['all', 'odd', 'even']) {
    get('split-' + name).onclick = () => {
      const indices = Array.from({ length: count }, (_, i) => i);
      choose(name === 'all' ? [] : indices.filter((i) => i % 2 === (name === 'odd' ? 0 : 1)));
      range.dispatchEvent(new Event('input'));
    };
  }
  get('pages-use-checked').onclick = () => range.focus();
  function useChecked() {
    choose(checked());
    changed();
  }
  for (const radio of radios) radio.onchange = changed;
  step.oninput = changed;
  function reset() {
    edge.value = edge.defaultValue;
    edge.removeAttribute('aria-invalid');
    resolution.value = '180';
    quality.value = quality.defaultValue;
    radios[0]!.checked = true;
    step.value = '2';
    range.removeAttribute('aria-invalid');
    range.removeAttribute('aria-describedby');
    step.removeAttribute('aria-invalid');
  }
  function render(total: number, images = false) {
    count = total;
    const method = mode();
    const grid = get('pages-grid');
    get('split-step-wrap').hidden = method !== 'fixed';
    get('split-hint').textContent = help[method];
    get('split-output').hidden = !count;
    get<HTMLButtonElement>('split-even').disabled = count < 2;
    for (const id of ['odd', 'all']) get<HTMLButtonElement>('split-' + id).disabled = !count;
    range.removeAttribute('aria-invalid');
    step.removeAttribute('aria-invalid');
    if (images) {
      const custom = resolution.value === 'custom',
        png = ['png', 'tiff'].includes(format.value);
      get('export-edge-wrap').hidden = !custom;
      get('export-quality-wrap').hidden = png || format.value === 'avif';
      get('export-percent').textContent = quality.value + '%';
      get('export-tip').textContent =
        (png ? 'Lossless image. ' : '') +
        'Up to 4,000 px per side and 12 MP. Larger pages scale down.';
      const output = get('export-plan');
      output.textContent = '';
      output.classList.remove('bad');
      edge.removeAttribute('aria-invalid');
      range.setAttribute('aria-describedby', 'export-plan');
      edge.setAttribute('aria-describedby', 'export-plan');
      run.disabled = true;
      run.textContent = 'Export images';
      if (!count) return;
      let indices: number[] = [];
      try {
        indices = pageNumbers(range.value, count);
        if (custom && (!edge.value || !edge.validity.valid))
          throw new Error('Enter a whole number from 64 to 4,000 pixels.');
        const name = format.selectedOptions[0]!.textContent!.trim();
        const single = indices.length === 1;
        output.textContent =
          indices.length +
          ' of ' +
          count +
          ' pages · ' +
          (single ? '1 ' + name : indices.length + ' ' + name + ' images in ZIP');
        run.textContent = single ? 'Export ' + name : 'Export images';
        run.disabled = false;
      } catch (e) {
        (indices.length ? edge : range).setAttribute('aria-invalid', 'true');
        output.textContent = (e as Error).message;
        output.classList.add('bad');
      }
      markSelection(indices);
      return;
    }
    range.setAttribute('aria-describedby', 'split-hint split-summary');
    parts.replaceChildren();
    summary.classList.remove('bad');
    summary.textContent = '';
    run.disabled = true;
    run.textContent = 'Extract pages';
    if (!count) return;
    let selected: number[] = [],
      lengths: number[] = [];
    try {
      ({ selected, lengths } = plan());
    } catch (e) {
      const invalid = method === 'fixed' && (!step.value || !step.validity.valid) ? step : range;
      invalid.setAttribute('aria-invalid', 'true');
      summary.classList.add('bad');
      summary.textContent = (e as Error).message;
    }
    function markSelection(indices: number[]) {
      const included = new Set(indices);
      Array.from(grid.children).forEach((row, i) =>
        row.classList.toggle('split-skipped', !!indices.length && !included.has(i)),
      );
    }
    markSelection(selected);
    if (!selected.length) return;
    run.disabled = false;
    const zip = lengths.length > 1;
    run.textContent = zip ? 'Create ZIP' : 'Extract PDF';
    summary.textContent =
      selected.length +
      ' of ' +
      count +
      ' pages · ' +
      (zip ? lengths.length + ' PDFs in ZIP' : '1 PDF');
    let offset = 0;
    for (const [index, n] of lengths.entries()) {
      const group = selected.slice(offset, offset + n).map((p) => p + 1);
      offset += n;
      const row = document.createElement('li');
      const name = document.createElement('span'),
        positions = document.createElement('bdi');
      name.textContent = zip ? (method === 'pages' ? 'Page ' : 'Part ') + (index + 1) : 'Pages';
      positions.textContent =
        n > 1 && group.every((p, i) => p === group[0]! + i)
          ? group[0] + '–' + group[n - 1]
          : group.join(', ');
      row.append(name, positions);
      parts.append(row);
    }
    parts.tabIndex = parts.scrollHeight > parts.clientHeight ? 0 : -1;
  }
  return { render, reset, plan, useChecked };
}
