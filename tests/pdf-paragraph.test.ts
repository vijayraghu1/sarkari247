import { expect, it } from 'vitest';
import { wrapParagraph, followingLines } from '../src/core/pdf-paragraph';
import type { PageObject } from '../src/core/pdf-objects';

const letters = new Intl.Segmenter('hi', { granularity: 'grapheme' });
const measure = (s: string) => [...letters.segment(s)].length;
it('preserves graphemes, hard returns and empty lines', () => {
  expect(wrapParagraph('क्षिकि\r\n\n👩‍💻e\u0301', 1, measure).lines).toEqual([
    'क्षि',
    'कि',
    '',
    '👩‍💻',
    'e\u0301',
  ]);
  expect(wrapParagraph('one two three', 7, measure, 'center')).toEqual({
    lines: ['one two', 'three'],
    offsets: [0, 1],
  });
  expect(wrapParagraph('سلام\nHi', 10, measure).offsets).toEqual([6, 0]);
});
it('blocks unsafe dimensions and overly long paragraphs', () => {
  expect(() => wrapParagraph('word', 0, measure)).toThrow(/positive/);
  expect(() => wrapParagraph('word', 0.1, measure)).toThrow(/too narrow/);
  expect(() => wrapParagraph('a\n'.repeat(50), 1, measure)).toThrow(/50 lines/);
  expect(wrapParagraph('a'.repeat(252), 500, measure).lines.map((l) => l.length)).toEqual([250, 2]);
});
it('only joins consecutive lines within a single column', () => {
  const line = (index: number, x: number, y: number): PageObject => ({
    index,
    x,
    y,
    w: 0.25,
    h: 0.02,
    size: 12,
    kind: 'text',
    text: 'abc',
    color: '#000',
    font: 'Arial',
    baseline: { x, y },
  });
  const first = line(0, 0.1, 0.1),
    next = line(1, 0.1, 0.13),
    other = line(2, 0.6, 0.13),
    footer = line(3, 0.1, 0.92);
  expect(followingLines(first, [first, next, other, footer], 500, 600)).toEqual([next]);
  expect(followingLines(first, [first, next, line(3, 0.25, 0.13)], 500, 600)).toEqual([]);
  expect(followingLines(first, [first, { ...next, size: 18 }], 500, 600)).toEqual([]);
});
