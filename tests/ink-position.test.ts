import { expect, it } from 'vitest';
import { position } from '../src/core/ink-position';
import type { Ink } from '../src/core/pdf-pages';

const page = { width: 400, height: 800, turn: 0 };
const measure = () => ({
  width: 90,
  actualBoundingBoxLeft: 1,
  actualBoundingBoxRight: 88,
  actualBoundingBoxAscent: 14,
  actualBoundingBoxDescent: 4,
});
const mark: Ink = {
  tool: 'highlight',
  text: '',
  color: '#000000',
  size: 10,
  turn: 0,
  points: [
    { x: 0.6, y: 0.5 },
    { x: 0.1, y: 0.2 },
  ],
};
for (const turn of [0, 90, 180, 270]) {
  it('resizes around a fixed corner and limits growth on a ' + turn + ' degree page', () => {
    const view = { ...page, turn };
    const original = position(mark, view, measure);
    const b = original.bounds,
      anchor = { x: b.left, y: b.top };
    const resized = position(original.resize(anchor, 0.5), view, measure).bounds;
    expect(resized.left).toBeCloseTo(b.left);
    expect(resized.top).toBeCloseTo(b.top);
    expect(resized.width).toBeCloseTo(b.width / 2);
    expect(resized.height).toBeCloseTo(b.height / 2);
    const stretched = position(original.resize(anchor, 0.7, 1), view, measure).bounds;
    expect(stretched.width).toBeCloseTo(b.width * 0.7);
    expect(stretched.height).toBeCloseTo(b.height);
    const max = position(original.resize(anchor, 100), view, measure).bounds;
    expect(max.left + max.width).toBeLessThanOrEqual(1.00001);
    expect(max.top + max.height).toBeLessThanOrEqual(1.00001);
    expect(mark.size).toBe(10);
  });
  it('moves in screen coordinates after a ' + turn + ' degree turn', () => {
    const view = { ...page, turn };
    const original = position(mark, view, measure);
    const { left, top, width, height } = original.bounds;
    const p = { x: left + width / 2, y: top + height / 2 };
    expect(original.hit(p, 0)).toBe(true);
    expect(original.shift(p, p)).toBe(mark);
    const moved = original.shift(p, { x: p.x + 0.12, y: p.y - 0.07 });
    const result = position(moved, view, measure).bounds;
    expect(result.left).toBeCloseTo(Math.min(left + 0.12, 1 - width));
    expect(result.top).toBeCloseTo(top - 0.07);
    expect(result.width).toBeCloseTo(width);
    expect(result.height).toBeCloseTo(height);
    expect(mark.points[0]).toEqual({ x: 0.6, y: 0.5 });
  });
}
it('keeps the text width and descender inside the page', () => {
  const note = { ...mark, tool: 'text', text: 'Page', points: [{ x: 0.3, y: 0.6 }] };
  const layout = position(note, page, measure);
  expect(layout.hit({ x: 0.31, y: 0.59 }, 0)).toBe(true);
  expect(layout.hit({ x: 0.31, y: 0.62 }, 0)).toBe(false);
  const result = layout.shift({ x: 0, y: 0 }, { x: 1, y: 1 });
  expect(result.points[0]!.x).toBeCloseTo(1 - 90 / 400);
  expect(result.points[0]!.y).toBeCloseTo(1 - 4 / 800);
});
it('selects the inside of shapes and ignores empty corners outside an ellipse', () => {
  const corner = { x: 0.11, y: 0.21 };
  expect(position({ ...mark, tool: 'box' }, page, measure).hit(corner, 0)).toBe(true);
  const ellipse = position({ ...mark, tool: 'ellipse' }, page, measure);
  expect(ellipse.hit(corner, 0)).toBe(false);
  expect(ellipse.hit({ x: 0.35, y: 0.35 }, 0)).toBe(true);
});
for (const tool of ['sign', 'pen']) {
  it('picks the actual ' + tool + ' stroke and clamps all its points together', () => {
    const stroke = { ...mark, tool, points: [...mark.points, { x: 0.1, y: 0.6 }] };
    const layout = position(stroke, page, measure);
    expect(layout.hit({ x: 0.35, y: 0.35 }, 1)).toBe(true);
    expect(layout.hit({ x: 0.48, y: 0.24 }, 5)).toBe(false);
    const moved = layout.shift({ x: 0.5, y: 0.5 }, { x: 0, y: 0 });
    expect(moved.points[0]!.x).toBeCloseTo(0.51);
    expect(moved.points[1]!.y).toBeCloseTo(0.005);
    expect(moved.points[2]!.x).toBeCloseTo(0.01);
  });
}
