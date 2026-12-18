import { it, expect } from 'vitest';
import { bounds, adjustAngle, rotateCrop, validateCrop } from '../src/core/crop';
const source = { width: 600, height: 400 };
const crop = { x: 52, y: 30, width: 280, height: 150, angle: 0 };
it('preserves the selected pixels through right and left turns', () => {
  const right = rotateCrop(source, crop, true);
  expect(right).toEqual({ x: 220, y: 52, width: 150, height: 280, angle: 90 });
  expect(rotateCrop(source, right, false)).toEqual(crop);
  let current = crop;
  for (let i = 0; i < 4; i++) current = validateCrop(source, rotateCrop(source, current, true));
  expect(current).toEqual(crop);
});
it('checks rotated bounds and integer pixel positions', () => {
  for (const change of [
    { x: -1 },
    { y: 0.5 },
    { angle: 181 },
    { width: 0 },
    { angle: 90, width: 350 },
  ]) {
    expect(() => validateCrop(source, { ...crop, ...change })).toThrow();
  }
});
it('fits arbitrary rotation in a stable frame and preserves the centre', () => {
  expect(bounds(source, 45)).toEqual({ width: 708, height: 708 });
  expect(bounds(source, -45)).toEqual(bounds(source, 45));
  expect(bounds(source, 180)).toEqual(source);
  expect(() => bounds(source, NaN)).toThrow();
  const selected = { x: 200, y: 150, width: 200, height: 100, angle: 0 };
  expect(adjustAngle(source, selected, -45)).toEqual({ ...selected, x: 254, y: 304, angle: -45 });
});
