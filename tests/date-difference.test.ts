import { expect, it } from 'vitest';
import { dateDifference } from '../src/core/date-difference';

it('counts leap days with both endpoint conventions', () => {
  expect(dateDifference('2024-02-28', '2024-03-01')).toMatchObject({ days: 2, weekdays: 2 });
  expect(dateDifference('2024-02-28', '2024-03-01', true)).toMatchObject({ days: 3, weekdays: 3 });
});
it('counts a single Saturday only when included', () => {
  expect(dateDifference('2024-03-09', '2024-03-09')).toMatchObject({ days: 0, weekends: 0 });
  expect(dateDifference('2024-03-09', '2024-03-09', true)).toMatchObject({ days: 1, weekends: 1 });
});
it('counts complete weeks and weekends across clock changes', () => {
  expect(dateDifference('2024-03-01', '2024-03-11')).toEqual({
    days: 10,
    weeks: 1,
    remainder: 3,
    weekdays: 6,
    weekends: 4,
  });
  expect(dateDifference('2024-11-01', '2024-11-04', true)).toMatchObject({
    days: 4,
    weekdays: 2,
    weekends: 2,
  });
});
it('rejects invalid, incomplete and reversed dates', () => {
  for (const from of ['', '2023-02-29', '0000-01-01', '2025-01-01'])
    expect(dateDifference(from, '2024-01-01')).toHaveProperty('error');
});
it('handles the full supported calendar without overflowing the last date', () => {
  expect(dateDifference('0001-01-01', '9999-12-31', true)).toMatchObject({ days: 3652059 });
});
