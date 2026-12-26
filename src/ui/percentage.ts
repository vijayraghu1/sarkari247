import { calculations, percentage, type Calculation } from '../core/percentage';
import { recipeFor, tools } from '../core/registry';

export function attachPercentage() {
  const get = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById('pct-' + id) as T;
  const select = get<HTMLSelectElement>('mode');
  const fields = [get<HTMLInputElement>('a'), get<HTMLInputElement>('b')] as const;
  const mode = () => select.value as Calculation;
  const copy = get<HTMLButtonElement>('copy');
  const feedback = get('feedback');
  const error = get('error');
  let revision = 0;
  function update() {
    revision++;
    feedback.textContent = '';
    const [a, b] = fields;
    const result = a.value.trim() && b.value.trim() ? percentage(mode(), a.value, b.value) : null;
    error.textContent = result?.error ?? '';
    error.hidden = !result?.error;
    fields.forEach((field, i) => field.setAttribute('aria-invalid', String(i === result?.field)));
    get('result').textContent = result?.value ?? '–';
    get('formula').textContent =
      result?.error ?? result?.formula ?? 'Enter both values to see the calculation.';
    get('detail').textContent = result?.detail ?? '';
    copy.disabled = !result?.value;
  }
  function choose(example = false) {
    const [, first, second, a, b] = calculations[mode()];
    get('label-a').textContent = first;
    get('label-b').textContent = second;
    fields[0].value = example ? a : '';
    fields[1].value = example ? b : '';
    update();
  }
  function reset() {
    select.value = 'of';
    choose(true);
  }
  select.onchange = () => choose();
  fields.forEach((field) => (field.oninput = update));
  get('example').onclick = () => choose(true);
  get('reset').onclick = () => {
    choose();
    fields[0].focus();
  };
  copy.onclick = async () => {
    const current = revision;
    try {
      await navigator.clipboard.writeText(get('result').textContent);
      if (current === revision) feedback.textContent = 'Result copied.';
    } catch {
      if (current === revision) feedback.textContent = 'Select the result and copy it manually.';
    }
  };
  tools.validate('number', 2, recipeFor(['T12']));
  window.addEventListener('pagehide', reset);
  reset();
  return { reset };
}
