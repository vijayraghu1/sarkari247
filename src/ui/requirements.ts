import { requirementReport, type Facts } from '../core/requirements';
export function requirementDesk(changed: () => void, inspect: (file: File) => Promise<void>) {
  const input = (id: string) => document.querySelector<HTMLInputElement>('#check-' + id)!;
  const maximum = input('max'),
    width = input('width'),
    height = input('height');
  const minimum = input('min'),
    dpi = input('dpi'),
    maxWidth = input('max-width'),
    maxHeight = input('max-height');
  const unit = document.querySelector<HTMLSelectElement>('#check-unit')!;
  const format = document.querySelector<HTMLSelectElement>('#check-format')!;
  const example = document.querySelector<HTMLSelectElement>('#check-example')!;
  const hint = document.getElementById('check-example-note')!;
  const summary = document.getElementById('check-summary')!;
  const review = document.getElementById('check-review')!;
  review.onclick = () => {
    summary.focus({ preventScroll: true });
    summary.scrollIntoView({ block: 'center' });
  };
  let panel: ReturnType<typeof import('./check-files').attachReports> | undefined;
  let loading: Promise<void> | undefined;
  let revision = 0;
  function load() {
    return (loading ??= import('./check-files')
      .then(({ attachReports }) => {
        panel = attachReports(rules, inspect);
        changed();
      })
      .catch(() => {
        loading = undefined;
      }));
  }
  function stop() {
    revision++;
    panel?.clear();
    summary.hidden = review.hidden = true;
  }
  async function open(files: File[]) {
    if (
      files.length > 12 ||
      (files.length > 1 && files.reduce((total, f) => total + f.size, 0) > 36000000)
    ) {
      const result = document.getElementById('result')!;
      result.dataset['error'] = 'true';
      result.textContent =
        'Choose up to 12 files totalling 36 MB or less. The previous selection is unchanged.';
      return;
    }
    stop();
    const ticket = revision;
    if (files.length > 1) {
      await load();
      if (ticket !== revision) return;
      if (!panel) {
        document.getElementById('result')!.textContent =
          'Batch checks unavailable. Reload or choose one file.';
        return;
      }
    }
    if (files[0]) await inspect(files[0]);
    if (ticket === revision && files.length > 1) void panel?.start(files);
  }
  const list = document.querySelector<HTMLElement>('#check-report')!;
  const fields = [maximum, minimum, dpi, maxWidth, maxHeight, width, height, unit, format];
  const manual = new Set<Element>();
  for (const field of fields)
    field.oninput = () => {
      manual.add(field);
      example.value = '';
      changed();
    };
  const value = (el: HTMLInputElement) => (el.validity.badInput ? 'invalid' : el.value);
  const rules = () => ({
    minimum: value(minimum),
    dpi: value(dpi),
    maxWidth: value(maxWidth),
    maxHeight: value(maxHeight),
    maximum: value(maximum),
    width: value(width),
    height: value(height),
    unit: Number(unit.value),
    format: format.value,
  });
  function render(file?: Facts, original?: File) {
    list.replaceChildren();
    summary.hidden = review.hidden = !file;
    if (original && !panel) void load();
    panel?.update(file, original);
    if (!file)
      return { text: 'Choose a file and enter the requirements from your form.', bad: false };
    const report = requirementReport(file, rules());
    if (!panel)
      for (const row of report.rows) {
        const item = document.createElement('li');
        const badge = document.createElement('strong');
        badge.textContent = row.status;
        badge.dataset['status'] = row.status;
        item.append(row.label + ' · ' + row.actual, badge);
        list.append(item);
      }
    const bad = report.passed !== report.count;
    const text = report.invalid
      ? 'Check the limits. Use whole pixels and keep minimums below or equal to maximums.'
      : !report.count
        ? 'Enter at least one requirement to compare.'
        : report.passed + ' of ' + report.count + ' entered requirements met.';
    return { text, bad };
  }
  function resetRules() {
    example.value = '';
    hint.hidden = true;
    document.querySelector<HTMLDetailsElement>('#check-range')!.open = false;
    manual.clear();
    minimum.value =
      dpi.value =
      maxWidth.value =
      maxHeight.value =
      maximum.value =
      width.value =
      height.value =
      format.value =
        '';
    unit.value = '1000';
    list.replaceChildren();
  }
  function reset() {
    stop();
    resetRules();
  }
  document.getElementById('check-reset')!.onclick = () => {
    resetRules();
    changed();
  };
  function applyExample(name: string) {
    resetRules();
    example.value = name;
    if (name) {
      hint.hidden = false;
      for (const field of fields) manual.add(field);
      format.value = name === 'pdf' ? 'PDF' : 'JPEG';
      if (name === 'pdf') {
        unit.value = '1000000';
        maximum.value = '1';
      } else {
        const photo = name === 'photo';
        maximum.value = photo ? '50' : '20';
        width.value = photo ? '300' : '140';
        height.value = photo ? '400' : '60';
      }
    }
    changed();
  }
  example.onchange = () => applyExample(example.value);
  function setOutput(
    w: number,
    h: number,
    mime: string,
    max: number | undefined,
    min: number | undefined,
    resolution: number | undefined,
  ) {
    if (!manual.has(width) && !maxWidth.value) width.value = String(w);
    if (!manual.has(height) && !maxHeight.value) height.value = String(h);
    if (!manual.has(format)) format.value = mime.slice(6).toUpperCase();
    if (!manual.has(dpi)) dpi.value = resolution ? String(resolution) : '';
    if (!manual.has(maximum)) maximum.value = max ? String(max / Number(unit.value)) : '';
    if (!manual.has(minimum)) minimum.value = min ? String(min / Number(unit.value)) : '';
  }
  return { render, reset, rules, setOutput, open, stop, load };
}
