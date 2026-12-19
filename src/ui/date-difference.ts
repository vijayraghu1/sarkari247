import { localDate } from '../core/age';
import { dateDifference, excludedWeekdays } from '../core/date-difference';
import { recipeFor, tools } from '../core/registry';

export function attachDifference() {
  const get = <T extends HTMLElement = HTMLElement>(name: string) =>
    document.getElementById('diff-' + name) as T;
  const start = get<HTMLInputElement>('start');
  const end = get<HTMLInputElement>('end');
  const inclusive = get<HTMLInputElement>('inclusive');
  const excluded = get<HTMLInputElement>('exclude');
  const error = get('error');
  const count = (value: number, unit: string) =>
    value.toLocaleString('en-US') + ' ' + unit + (value === 1 ? '' : 's');
  function clear() {
    error.hidden = true;
    error.textContent = '';
    get('heading').textContent = inclusive.checked ? 'Both dates included' : 'Elapsed time';
    get('days').textContent = '–';
    get('hint').textContent = 'Choose two dates to see the day count and weekly breakdown.';
    get('details').hidden = true;
    get('weekdays').textContent = get('weekends').textContent = '';
  }
  function reset() {
    start.value = end.value = excluded.value = '';
    get('working').textContent = '';
    inclusive.checked = false;
    clear();
  }
  function calculate() {
    tools.validate('date', 2, recipeFor(['T14']));
    clear();
    const result = dateDifference(start.value, end.value, inclusive.checked);
    if ('error' in result) {
      error.textContent = result.error;
      error.hidden = false;
      (!start.value || !start.validity.valid ? start : end).focus();
      return;
    }
    const off = excludedWeekdays(start.value, end.value, inclusive.checked, excluded.value);
    if (off === null) {
      error.textContent = 'Enter holidays as YYYY-MM-DD separated by commas.';
      error.hidden = false;
      excluded.focus();
      return;
    }
    get('working').textContent = (result.weekdays - off).toLocaleString('en-US');
    get('days').textContent = count(result.days, 'day');
    get('hint').textContent =
      count(result.weeks, 'week') + ' and ' + count(result.remainder, 'day');
    get('weekdays').textContent = result.weekdays.toLocaleString('en-US');
    get('weekends').textContent = result.weekends.toLocaleString('en-US');
    get('details').hidden = false;
  }
  function refresh() {
    if (start.value && end.value) calculate();
    else clear();
  }
  for (const field of [start, end, excluded]) {
    field.oninput = clear;
    field.onkeydown = (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        calculate();
      }
    };
  }
  inclusive.onchange = refresh;
  get('go').onclick = calculate;
  get('swap').onclick = () => {
    [start.value, end.value] = [end.value, start.value];
    refresh();
  };
  get('today').onclick = () => {
    end.value = localDate(new Date());
    refresh();
  };
  get('reset').onclick = () => {
    reset();
    start.focus();
  };
  window.addEventListener('pagehide', reset);
  reset();
  return { reset };
}
