import { it, expect } from 'vitest';
import { targetBytes, fitScans } from '../src/core/pdf-compression';
const start = { quality: 0.82, dpi: 144 };
const bytes = (n: number) => new Blob([new Uint8Array(n)]);

it('uses decimal KB and MB and rejects unsupported target sizes', () => {
  expect(targetBytes('', 'KB')).toBe(0);
  expect(targetBytes('200', 'KB')).toBe(200000);
  expect(targetBytes('0.2', 'MB')).toBe(200000);
  expect(targetBytes('30', 'MB')).toBe(30000000);
  for (const amount of ['0', '0.0009', '30.1', '-2', 'NaN'])
    expect(() => targetBytes(amount, 'MB')).toThrow();
});
it('keeps the original when within target or encoding is larger', async () => {
  const source = bytes(100);
  const result = await fitScans(source, 120, start, false, 2, async () => {
    throw new Error('unexpected encode');
  });
  expect(result.blob).toBe(source);
  expect((await fitScans(source, 0, start, false, 1, async () => bytes(120))).blob).toBe(source);
});
it('respects quality protection even when the target is too small', async () => {
  let runs = 0;
  const result = await fitScans(bytes(300), 80, start, true, 1, async (settings) => {
    expect(settings).toEqual(start);
    runs++;
    return bytes(148);
  });
  expect(runs).toBe(1);
  expect(result.used).toEqual(start);
  expect(result.blob.size).toBe(148);
});
it('refines a fitting scan without exceeding the cap or trial budget', async () => {
  for (const [count, max] of [
    [1, 5],
    [9, 3],
    [26, 2],
  ] as const) {
    let runs = 0;
    const result = await fitScans(bytes(300), 115, start, false, count, async (settings) => {
      runs++;
      return bytes(settings.dpi);
    });
    expect(runs).toBe(max);
    expect(result.blob.size).toBeLessThanOrEqual(115);
    expect(result.used?.dpi).toBe(count > 25 ? 72 : 108);
  }
});
