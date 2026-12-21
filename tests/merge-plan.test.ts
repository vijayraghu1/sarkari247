import { expect, it } from 'vitest';
import { mergeOrder, pageList, sourceSelection } from '../src/core/merge-plan';

const first = sourceSelection([], 0, 3, '1-3');
const second = sourceSelection([], 1, 3, '1-3');
it('alternates normal or reversed backs without losing extra pages or mutating the inputs', () => {
  expect(mergeOrder([first, second], 'alternate')).toEqual([
    first[0],
    second[0],
    first[1],
    second[1],
    first[2],
    second[2],
  ]);
  expect(mergeOrder([first.slice(0, 2), second], 'backs')).toEqual([
    first[0],
    second[2],
    first[1],
    second[1],
    second[0],
  ]);
  expect(mergeOrder([first, second.slice(0, 1)], 'alternate')).toEqual([
    first[0],
    second[0],
    first[1],
    first[2],
  ]);
  expect(second.map((p) => p.index)).toEqual([0, 1, 2]);
  expect(mergeOrder([second, first], 'files')).toEqual([...second, ...first]);
});
it('round trips original page lists with gaps, repeated pages, rotations and custom order', () => {
  const copies = [...second, { ...first[1]!, turn: 90 }, first[0]!, { ...first[1]!, turn: 180 }];
  const range = pageList(copies.filter((p) => !p.file).map((p) => p.index));
  expect(range).toBe('2, 1-2');
  const result = sourceSelection(copies, 0, 3, range);
  expect(result).toEqual(copies.slice(3));
  expect(result[0]).not.toBe(copies[3]);
  expect(sourceSelection(copies, 0, 3, '3, 1').map((p) => p.index)).toEqual([2, 0]);
});
it('validates every source separately and caps the combined output', () => {
  for (const value of ['', '0', '2-1', '4', '2,,3', '1e1', '1,'])
    expect(() => sourceSelection(first, 0, 3, value)).toThrow();
  expect(() => sourceSelection([], 1, 300, '1-300, 1')).toThrow();
  expect(() => mergeOrder([first, second, first], 'alternate')).toThrow();
  expect(() => mergeOrder([first, []], 'files')).toThrow();
  const huge = sourceSelection([], 0, 300, '1-298');
  expect(() => mergeOrder([huge, second], 'files')).toThrow();
  expect(mergeOrder([huge, second.slice(1)], 'alternate')).toHaveLength(300);
});
