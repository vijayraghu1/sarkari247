import { requirementReport, type Facts } from '../core/requirements';
export function requirementDesk(changed: () => void) {
  const input = (id: string) => document.querySelector<HTMLInputElement>('#check-' + id)!;
  const maximum = input('max'),
    width = input('width'),
    height = input('height');
  const unit = document.querySelector<HTMLSelectElement>('#check-unit')!;
  const format = document.querySelector<HTMLSelectElement>('#check-format')!;
  const list = document.querySelector<HTMLElement>('#check-report')!;
  for (const field of [maximum, width, height, unit, format]) field.oninput = changed;
  const value = (el: HTMLInputElement) => (el.validity.badInput ? 'invalid' : el.value);
  const rules = () => ({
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
    maximum.value = width.value = height.value = format.value = '';
    unit.value = '1000';
    list.replaceChildren();
  }
  function setMaximum(amount: string, multiplier: string) {
    if (!maximum.value) {
      maximum.value = amount;
      unit.value = multiplier;
    }
  }
  return { render, reset, rules, setMaximum };
}
