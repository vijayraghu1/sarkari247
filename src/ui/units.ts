import { convertUnit, groups } from '../core/units';
import { recipeFor, tools } from '../core/registry';

export function attachUnits() {
  const get = <T extends HTMLElement = HTMLElement>(name: string) =>
    document.getElementById('unit-' + name) as T;
  const group = get<HTMLSelectElement>('group');
  const amount = get<HTMLInputElement>('amount');
  const from = get<HTMLSelectElement>('from');
  const to = get<HTMLSelectElement>('to');
  const copy = get<HTMLButtonElement>('copy');
  const feedback = get('feedback');
  const error = get('error');
  let revision = 0;
  let output = '';
  for (const name of Object.keys(groups)) group.add(new Option(name, name));
  function update() {
    revision++;
    feedback.textContent = '';
    const result = convertUnit(amount.value, group.value, from.value, to.value);
    output = 'value' in result ? result.value : '';
    error.textContent = 'error' in result && amount.value.trim() ? result.error : '';
    error.hidden = !error.textContent;
    amount.setAttribute('aria-invalid', String(!error.hidden));
    copy.disabled = !output;
    get('source').textContent = output
      ? amount.value.trim() + ' ' + from.value + ' converts to'
      : '';
    get('result').textContent = output ? output + ' ' + to.value : '–';
    const list = get('list');
    list.replaceChildren();
    if (output) {
      for (const [symbol, name] of groups[group.value]!) {
        if (symbol === from.value || symbol === to.value) continue;
        const other = convertUnit(amount.value, group.value, from.value, symbol);
        if ('error' in other) continue;
        const row = document.createElement('div');
        row.className = 'age-row';
        const label = document.createElement('span');
        label.textContent = name;
        const value = document.createElement('strong');
        value.textContent = other.value + ' ' + symbol;
        row.append(label, value);
        list.append(row);
      }
    }
    get('more').hidden = !list.childElementCount;
  }
  function choose() {
    const units = groups[group.value]!;
    for (const field of [from, to]) {
      field.replaceChildren(...units.map(([id, name]) => new Option(name + ' (' + id + ')', id)));
    }
    to.selectedIndex = 1;
    get('note').textContent =
      group.value === 'Data storage' ? '1 KB = 1,000 bytes. 1 KiB = 1,024 bytes.' : '';
    amount.inputMode = group.value === 'Temperature' ? 'text' : 'decimal';
    update();
  }
  function reset() {
    group.selectedIndex = 0;
    amount.value = '1';
    choose();
  }
  group.onchange = choose;
  from.onchange = to.onchange = amount.oninput = update;
  get('swap').onclick = () => {
    [from.value, to.value] = [to.value, from.value];
    update();
  };
  get('reset').onclick = () => {
    reset();
    amount.select();
  };
  copy.onclick = async () => {
    const current = revision;
    try {
      await navigator.clipboard.writeText(output);
      if (current === revision) feedback.textContent = 'Value copied.';
    } catch {
      if (current === revision) feedback.textContent = 'Select the result and copy it manually.';
    }
  };
  tools.validate('number', 1, recipeFor(['T15']));
  window.addEventListener('pagehide', reset);
  reset();
  return { reset };
}
