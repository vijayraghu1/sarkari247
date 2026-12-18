const day = 86_400_000;
export function parseDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return null;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value) ? date : null;
}
// Always anchor the target month to the birth day so short months don't
// permanently shift subsequent anniversaries.
function anniversary(birth: Date, months: number) {
  const date = new Date(birth);
  date.setUTCMonth(date.getUTCMonth() + months + 1, 0);
  date.setUTCDate(Math.min(birth.getUTCDate(), date.getUTCDate()));
  return date.getTime();
}
export function ageOn(birthValue: string, asOf: string) {
  const birth = parseDate(birthValue),
    end = parseDate(asOf);
  if (!birth || !end) return { error: 'Enter two valid dates.' } as const;
  if (end < birth)
    return { error: 'The calculation date must be on or after the date of birth.' } as const;
  let completed =
    (end.getUTCFullYear() - birth.getUTCFullYear()) * 12 + end.getUTCMonth() - birth.getUTCMonth();
  if (anniversary(birth, completed) > end.getTime()) completed--;
  const years = Math.floor(completed / 12);
  const next = anniversary(birth, (years + 1) * 12);
  const last = anniversary(birth, years * 12);
  return {
    years,
    months: completed % 12,
    days: (end.getTime() - anniversary(birth, completed)) / day,
    totalDays: (end.getTime() - birth.getTime()) / day,
    totalMonths: completed,
    next,
    remaining: (next - end.getTime()) / day,
    span: (next - last) / day,
  };
}
export function localDate(now: Date) {
  return [
    String(now.getFullYear()).padStart(4, '0'),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}
