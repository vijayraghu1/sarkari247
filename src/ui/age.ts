import { ageOn, localDate } from '../core/age';
import { tools, recipeFor } from '../core/registry';
export function attachAge() {
  const get = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById('age-' + id) as T;
  const birth = get<HTMLInputElement>('birth'),
    date = get<HTMLInputElement>('date'),
    error = get('error'),
    progress = get<HTMLProgressElement>('progress');
  const format = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  let today = true;
  function clear() {
    error.hidden = true;
    error.textContent = '';
    get('details').hidden = true;
    get('empty').hidden = false;
    get('heading').textContent = 'Age on selected date';
    for (const key of ['years', 'months', 'days']) get(key).textContent = '–';
    for (const key of ['total', 'left', 'next']) get(key).textContent = '';
    progress.value = 0;
    progress.max = 365;
  }
  function reset() {
    birth.value = '';
    today = true;
    date.value = localDate(new Date());
    clear();
  }
  function calculate() {
    tools.validate('date', 1, recipeFor(['T13']));
    clear();
    if (today) date.value = localDate(new Date());
    const result = ageOn(birth.value, date.value);
    if ('error' in result) {
      error.textContent = result.error;
      error.hidden = false;
      (!birth.value ? birth : date).focus();
      return;
    }
    get('heading').textContent = 'Age on ' + format.format(new Date(date.value + 'T00:00:00Z'));
    for (const key of ['years', 'months', 'days'] as const)
      get(key).textContent = String(result[key]);
    const count = (n: number, label: string) =>
      n.toLocaleString('en-US') + ' ' + label + (n === 1 ? '' : 's');
    get('total').textContent =
      count(result.totalMonths, 'completed month') + ' · ' + count(result.totalDays, 'total day');
    get('left').textContent = count(result.remaining, 'day') + ' away';
    progress.max = result.span;
    progress.value = result.span - result.remaining;
    get('next').textContent = format.format(result.next);
    get('empty').hidden = true;
    get('details').hidden = false;
  }
  birth.oninput = clear;
  date.oninput = () => {
    today = false;
    clear();
  };
  get('go').onclick = calculate;
  get('today').onclick = () => {
    today = true;
    date.value = localDate(new Date());
    if (birth.value) calculate();
    else clear();
  };
  get('reset').onclick = () => {
    reset();
    birth.focus();
  };
  for (const field of [birth, date])
    field.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        calculate();
      }
    };
  window.addEventListener('pagehide', reset);
  reset();
  return {
    reset,
    show() {
      if (today && date.value !== localDate(new Date())) {
        date.value = localDate(new Date());
        clear();
      }
    },
  };
}
