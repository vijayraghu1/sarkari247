import { expect, it } from 'vitest';
import { convertUnit, groups } from '../src/core/units';

it.each([
  ['Length', '1', 'in', 'cm', '2.54'],
  ['Length', '.5', 'ft', 'in', '6'],
  ['Length', '1', 'cm', 'in', '0.393700787402'],
  ['Mass', '16', 'oz', 'lb', '1'],
  ['Mass', '1', 'lb', 'kg', '0.45359237'],
  ['Temperature', '0', '°C', '°F', '32'],
  ['Temperature', '-40', '°F', '°C', '-40'],
  ['Temperature', '-459.67', '°F', 'K', '0'],
  ['Temperature', '273.15', 'K', '°C', '0'],
  ['Area', '1', 'ac', 'ft²', '43560'],
  ['Volume', '1', 'US gal', 'L', '3.785411784'],
  ['Volume', '1', 'imp gal', 'L', '4.54609'],
  ['Speed', '36', 'km/h', 'm/s', '10'],
  ['Time', '1', 'wk', 'h', '168'],
  ['Data storage', '1', 'MB', 'KB', '1000'],
  ['Data storage', '1', 'MiB', 'KiB', '1024'],
  ['Data storage', '1', 'B', 'bit', '8'],
  ['Pressure', '1', 'atm', 'kPa', '101.325'],
  ['Energy', '1', 'kWh', 'J', '3600000'],
  ['Power', '1', 'MW', 'W', '1000000'],
  ['Frequency', '1', 'Hz', 'GHz', '0.000000001'],
  ['Frequency', '9.999999999999', 'Hz', 'Hz', '10'],
])('%s converts %s %s into %s', (group, raw, from, to, value) => {
  expect(convertUnit(raw, group, from, to)).toEqual({ value });
});
it('rejects incompatible units and bad input', () => {
  for (const raw of ['', '1,000', '--2', '1e3', 'NaN', 'Infinity', '0x12', '3'.repeat(33)])
    expect(convertUnit(raw, 'Length', 'm', 'ft')).toHaveProperty('error');
  expect(convertUnit('1', 'Length', 'm', 'kg')).toHaveProperty('error');
  expect(convertUnit('1', 'constructor', 'm', 'm')).toHaveProperty('error');
  expect(convertUnit('-273.15000000000000001', 'Temperature', '°C', 'K')).toHaveProperty('error');
});
it('checks every supported pair in both directions', () => {
  for (const [category, units] of Object.entries(groups)) {
    expect(new Set(units.map(([id]) => id)).size).toBe(units.length);
    for (const [from, , factor] of units) {
      expect(Number.isSafeInteger(factor) && factor > 0).toBe(true);
      for (const [to] of units) {
        const converted = convertUnit('42', category, from, to);
        if ('error' in converted) throw new Error(converted.error);
        const reverse = convertUnit(converted.value, category, to, from);
        if ('error' in reverse) throw new Error(reverse.error);
        expect(Number(reverse.value)).toBeCloseTo(42, 7);
      }
    }
  }
});
