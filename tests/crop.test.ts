import { it, expect } from 'vitest';
import { bounds, adjustAngle, rotateCrop, validateCrop } from '../src/core/crop';
import { centeredFrame, dragFrame, grip, moveFrame } from '../src/core/crop-frame';
const source = { width: 600, height: 400 };
const crop = { x: 52, y: 30, width: 280, height: 150, angle: 0 };
it('distinguishes drawing, dragging a selection and grabbing a handle', () => {
  const p = { x: 100, y: 80 };
  expect(grip(crop, p, source, 12, 12)).toBe('move');
  expect(grip({ ...source, angle: 0, x: 0, y: 0 }, p, source, 12, 12)).toBe('draw');
  expect(grip(crop, { x: 55, y: 29 }, source, 12, 12)).toBe('nw');
  expect(grip(crop, { x: 320, y: 88 }, source, 12, 12)).toBe('e');
  expect(moveFrame(source, crop, -999, 999)).toEqual({ ...crop, x: 0, y: 250 });
  expect(dragFrame(source, crop, p, { x: 18, y: 14 }, 'draw', 0)).toEqual({
    x: 18,
    y: 14,
    width: 82,
    height: 66,
    angle: 0,
  });
});
it('keeps locked drag handles inside rotated images and preserves the ratio within pixel rounding', () => {
  for (const angle of [-95, 0, 12, 90, 157])
    for (const ratio of [1, 0.75, 16 / 9, 9 / 16]) {
      const area = bounds(source, angle);
      const frame = centeredFrame(source, angle, ratio);
      for (const mode of ['ne', 'nw', 'se', 'sw', 'n', 's', 'w', 'e', 'draw'] as const)
        for (const to of [
          { x: 0, y: 0 },
          { x: area.width, y: area.height },
          { x: 109, y: 88 },
        ]) {
          const result = dragFrame(area, frame, { x: 154, y: 154 }, to, mode, ratio);
          expect(validateCrop(source, result)).toBe(result);
          expect(Math.abs(result.width - result.height * ratio)).toBeLessThanOrEqual(1.4);
        }
    }
});
it('trims all four rotated corners back inside the source', () => {
  for (const angle of [-179.9, -111, -90.2, -45, 0.1, 9, 45, 89.9, 120]) {
    const r = (angle * Math.PI) / 180;
    const area = bounds(source, angle);
    for (const ratio of [0.75, 1, 16 / 9]) {
      const frame = centeredFrame(source, angle, ratio, true);
      for (const x of [frame.x, frame.x + frame.width])
        for (const y of [frame.y, frame.y + frame.height]) {
          const dx = x - area.width / 2,
            dy = y - area.height / 2;
          expect(Math.abs(dx * Math.cos(r) + dy * Math.sin(r))).toBeLessThanOrEqual(
            source.width / 2,
          );
          expect(Math.abs(dy * Math.cos(r) - dx * Math.sin(r))).toBeLessThanOrEqual(
            source.height / 2,
          );
        }
    }
  }
});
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
