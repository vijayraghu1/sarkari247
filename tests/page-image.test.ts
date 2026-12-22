import { expect, it } from 'vitest';
import { imageScale, imageName } from '../src/core/page-image';

it('renders at the selected density or custom long edge after rotation', () => {
  expect(imageScale(360, 480, 180)).toEqual({ scale: 2.5, limited: false });
  expect(imageScale(480, 360, 0, 800)).toEqual({ scale: 800 / 480, limited: false });
  expect(imageScale(595, 842, 300)).toEqual({ scale: 300 / 72, limited: false });
});
it('caps huge pages by side and pixel area without changing aspect ratio', () => {
  for (const [w, h] of [
    [1200, 1200],
    [800, 1800],
    [1800, 800],
    [4000, 3600],
  ] as const) {
    const { scale, limited } = imageScale(w, h, 300);
    expect(limited).toBe(true);
    expect(Math.floor(Math.max(w, h) * scale)).toBeLessThanOrEqual(4000);
    expect(Math.floor(w * scale) * Math.floor(h * scale)).toBeLessThanOrEqual(12000000);
  }
});
it('uses sequential archive names with the encoded type', () => {
  expect(imageName(0, 'jpeg')).toBe('page-001.jpg');
  expect(imageName(8, 'webp')).toBe('page-009.webp');
  expect(imageName(299, 'png')).toBe('page-300.png');
});
