import { it, expect } from 'vitest';
import { editGroup, positionList } from '../src/core/organize';
import type { Sheet } from '../src/core/pdf-pages';

const pages: Sheet[] = Array.from({ length: 6 }, (_, index) => ({ file: 0, index, turn: 0 }));
const chosen = new Set([pages[4]!, pages[1]!, pages[2]!]);
it('edits only selected positions in document order', () => {
  expect(positionList([2, 3, 5, 8, 9, 10])).toBe('2-3, 5, 8-10');
  expect(positionList([])).toBe('');
  expect(editGroup(pages, chosen, 'reverse').map((p) => p.index)).toEqual([0, 4, 2, 3, 1, 5]);
  expect(editGroup(pages, chosen, 'keep').map((p) => p.index)).toEqual([1, 2, 4]);
  expect(editGroup(pages, chosen, 'left').map((p) => p.turn)).toEqual([0, 270, 270, 0, 270, 0]);
  expect(editGroup(pages, chosen, 'flip').map((p) => p.turn)).toEqual([0, 180, 180, 0, 180, 0]);
  expect(pages.every((p) => p.turn === 0)).toBe(true);
});
it('duplicates a block after the last selection with independent annotations', () => {
  const marked = { ...pages[1]!, ink: [] };
  const input = [pages[0]!, marked, ...pages.slice(2)];
  const result = editGroup(input, new Set([marked, pages[4]!]), 'copy');
  expect(result.map((p) => p.index)).toEqual([0, 1, 2, 3, 4, 1, 4, 5]);
  expect(result[5]).toEqual(marked);
  expect(result[5]!.ink).not.toBe(marked.ink);
});
it('prevents empty output and duplication beyond the workspace limit', () => {
  expect(() => editGroup(pages, new Set(), 'keep')).toThrow();
  const many = Array.from({ length: 299 }, (_, index) => ({ file: 0, index, turn: 0 }));
  expect(editGroup(many, new Set(many.slice(0, 1)), 'copy')).toHaveLength(300);
  expect(() => editGroup(many, new Set(many.slice(0, 2)), 'copy')).toThrow();
});
