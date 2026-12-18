import { expect, it } from 'vitest';
import { placement, photoPDF } from '../src/core/photo-pdf';
const layout = { paper: 'a4', direction: 'auto', fit: 'contain', margin: 10 };
const image = { width: 800, height: 400 };
it('fits each orientation inside the chosen margins without distortion', () => {
  const p = placement(image, layout);
  expect(p.width).toBeGreaterThan(p.height);
  expect(p.x).toBeCloseTo((10 * 72) / 25.4);
  expect(p.y).toBeGreaterThan(p.x);
  expect(p.w / p.h).toBeCloseTo(2);
  const fill = placement(image, { ...layout, direction: 'portrait', fit: 'cover' });
  expect(fill.w).toBeGreaterThan(fill.innerWidth);
  expect(fill.h).toBeCloseTo(fill.innerHeight);
});
it('refuses empty jobs, unsupported streams and invalid layouts', () => {
  expect(() => photoPDF([], layout)).toThrow();
  expect(() =>
    photoPDF([{ ...image, blob: new Blob(['test'], { type: 'application/pdf' }) }], layout),
  ).toThrow();
  expect(() => placement(image, { ...layout, margin: -1 })).toThrow();
});
