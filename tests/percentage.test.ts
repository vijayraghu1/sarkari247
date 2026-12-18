import { expect, it } from 'vitest';
import { percentage } from '../src/core/percentage';
it.each([
  ['of', '15', '200', '30'],
  ['share', '425', '500', '85%'],
  ['share', '1', '3', '33.33333333%'],
  ['change', '80', '100', '25%'],
  ['change', '200', '150', '-25%'],
  ['change', '-5', '-4', '-20%'],
  ['increase', '0.1', '20', '0.12'],
  ['decrease', '800', '20', '640'],
  ['of', '12.5', '-4', '-0.5'],
  ['of', '0', '0', '0'],
  ['of', '100', '999999999999999.999999', '999999999999999.999999'],
] as const)('computes %s with %s and %s', (mode, a, b, value) => {
  expect(percentage(mode, a, b).value).toBe(value);
});
it('rejects undefined ratios and malformed inputs', () => {
  expect(percentage('change', '0', '50').field).toBe(0);
  expect(percentage('share', '50', '0').field).toBe(1);
  for (const bad of ['', '.', '1e2', '1,000', '12%', '0.0000001'])
    expect(percentage('of', bad, '10').field).toBe(0);
});
