import { expect, it } from 'vitest';
import { ageOn, localDate } from '../src/core/age';
it('counts only completed calendar years', () => {
  expect(ageOn('2000-01-01', '2025-01-01')).toMatchObject({
    years: 25,
    months: 0,
    days: 0,
    totalDays: 9132,
    remaining: 365,
  });
  expect(ageOn('2000-01-01', '2024-12-31')).toMatchObject({
    years: 24,
    months: 11,
    days: 30,
    remaining: 1,
  });
});
it('uses February 28 in ordinary years and restores the leap birthday', () => {
  expect(ageOn('2000-02-29', '2023-02-28')).toMatchObject({
    years: 23,
    months: 0,
    days: 0,
    remaining: 366,
  });
  expect(ageOn('2000-02-29', '2024-02-28')).toMatchObject({
    years: 23,
    months: 11,
    days: 30,
    remaining: 1,
  });
  expect(ageOn('2000-02-29', '2024-02-29')).toMatchObject({ years: 24, months: 0, days: 0 });
});
it('anchors short months without drifting and handles the same date', () => {
  expect(ageOn('2025-01-31', '2025-02-28')).toMatchObject({ months: 1, days: 0 });
  expect(ageOn('2025-01-31', '2025-03-31')).toMatchObject({ months: 2, days: 0 });
  expect(ageOn('2025-01-31', '2025-01-31')).toMatchObject({ totalDays: 0 });
  expect(localDate(new Date(2025, 0, 2, 0, 1))).toBe('2025-01-02');
});
it('rejects impossible and reversed dates', () => {
  for (const value of ['', '2023-02-29', '2025-13-01', '2025-10-25', '0000-01-01'])
    expect(ageOn(value, '2025-01-01')).toHaveProperty('error');
});
