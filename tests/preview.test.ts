import { describe, it, expect } from 'vitest';
import { byteLimit, fileSize, matches, storedIds } from '../src/ui/logic';
import { canPreview } from '../src/ui/workspace';
import { catalog, workflows } from '../src/content/launch';
describe('catalog', () => {
  it('finds tools using tasks, file types and aliases in any order', () => {
    const lookup = (q: string) =>
      catalog.filter((item) => matches(q, item.slice(1).join(' '))).map((item) => item[0]);
    expect(lookup('PDF JOIN')).toEqual(['T05']);
    expect(lookup('20 KB')).toContain('T01');
    expect(lookup('birthday')).toEqual(['T13']);
    expect(lookup('<script>')).toEqual([]);
    expect(lookup('  ')).toHaveLength(23);
  });
  it('accepts only unique, known IDs from storage', () => {
    expect(storedIds('["T01","T01","X",42]', ['T01'])).toEqual(['T01']);
    expect(storedIds('broken', ['T01'])).toEqual([]);
  });
  it('defines five paths using existing tools', () => {
    const ids = new Set(catalog.map((item) => item[0]));
    expect(ids.size).toBe(23);
    expect(workflows).toHaveLength(5);
    for (const [, , steps] of workflows) for (const id of steps) expect(ids.has(id)).toBe(true);
  });
});
describe('local workspace', () => {
  it('shows decimal KB below 1 MB and MB from that point', () => {
    expect(fileSize(1)).toBe('0.001 KB');
    expect(fileSize(20000)).toBe('20 KB');
    expect(fileSize(999999)).toBe('999.999 KB');
    expect(fileSize(1000000)).toBe('1 MB');
    expect(fileSize(1250000)).toBe('1.25 MB');
  });
  it('uses decimal units and rejects invalid settings', () => {
    expect(byteLimit(20, 1000)).toBe(20000);
    expect(byteLimit(0.02, 1000000)).toBe(20000);
    expect(byteLimit(1.001, 1000)).toBe(1001);
    expect(byteLimit(1.0009, 1000)).toBe(1000);
    for (const invalid of [NaN, Infinity, 0, -1, 1000001])
      expect(byteLimit(invalid, 1000)).toBeNull();
  });
  it('does not decode disguised or oversized images', async () => {
    const options = { type: 'image/png' };
    expect(await canPreview(new File(['<svg></svg>'.repeat(5)], 'a.png', options))).toBe(false);
    const bytes = new Uint8Array(64);
    const header = new DataView(bytes.buffer);
    [0x89504e47, 0x0d0a1a0a, 13, 0x49484452, 4096, 4096].forEach((n, i) =>
      header.setUint32(i * 4, n),
    );
    expect(await canPreview(new File([bytes], 'a.png', options))).toBe(false);
    expect(await canPreview(new File(['abc'], 'a.svg', options))).toBe(false);
  });
});
