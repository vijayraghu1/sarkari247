import { parseDate } from './age';

export function dateDifference(from: string, to: string, inclusive = false) {
  const start = parseDate(from);
  const end = parseDate(to);
  if (!start || !end) return { error: 'Enter two valid dates.' } as const;
  if (end < start)
    return { error: 'End date comes before start date. Swap the dates or edit them.' } as const;
  const days = (end.getTime() - start.getTime()) / 86_400_000 + Number(inclusive);
  const weeks = Math.floor(days / 7);
  const remainder = days % 7;
  let weekends = weeks * 2;
  for (let offset = 0; offset < remainder; offset++) {
    const weekday = (start.getUTCDay() + offset) % 7;
    if (weekday === 0 || weekday === 6) weekends++;
  }
  return { days, weeks, remainder, weekdays: days - weekends, weekends };
}
export function excludedWeekdays(from: string, to: string, inclusive: boolean, holidays: string) {
  const list = new Set(
    holidays
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  );
  let excluded = 0;
  for (const item of list) {
    const d = parseDate(item);
    if (!d) return null;
    if (item >= from && (item < to || (inclusive && item === to)) && d.getUTCDay() % 6 !== 0)
      excluded++;
  }
  return excluded;
}
