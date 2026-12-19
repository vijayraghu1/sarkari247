import { requirementReport, type Facts } from '../core/requirements';
export function requirementDesk(changed: () => void) {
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
  const list = document.querySelector<HTMLElement>('#check-report')!;
  const fields = [maximum, minimum, dpi, maxWidth, maxHeight, width, height, unit, format];
  const manual = new Set<Element>();
  for (const field of fields)
    field.oninput = () => {
      manual.add(field);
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
  function render(file?: Facts) {
    list.replaceChildren();
    if (!file)
      return { text: 'Choose a file and enter the requirements from your form.', bad: false };
    const report = requirementReport(file, rules());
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
      ? 'Check the highlighted limits. Use positive whole pixels and a valid file size.'
      : !report.count
        ? 'Enter at least one requirement to compare.'
        : report.passed + ' of ' + report.count + ' entered requirements met.';
    return { text, bad };
  }
  function reset() {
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
  return { render, reset, rules, setOutput };
}
