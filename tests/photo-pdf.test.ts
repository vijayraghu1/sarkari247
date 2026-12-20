import { expect, it } from 'vitest';
import { sheets, photoPDF } from '../src/core/photo-pdf';
import { PDFDocument } from 'pdf-lib';
const layout = { paper: 'a4', direction: 'auto', fit: 'contain', margin: 10 };
const image = { width: 800, height: 400 };
it('fits each orientation inside the chosen margins without distortion', () => {
  const page = sheets([image], layout)[0]!;
  const p = page.cells[0]!;
  expect(page.width).toBeGreaterThan(page.height);
  expect(p.x).toBeCloseTo((10 * 72) / 25.4);
  expect(p.y).toBeGreaterThan(p.x);
  expect(p.w / p.h).toBeCloseTo(2);
  const fill = sheets([image], { ...layout, direction: 'portrait', fit: 'cover' })[0]!.cells[0]!;
  expect(fill.w).toBeGreaterThan(fill.innerWidth);
  expect(fill.h).toBeCloseTo(fill.innerHeight);
});
it('refuses empty jobs, unsupported streams and invalid layouts', () => {
  expect(() => photoPDF([], layout)).toThrow();
  expect(() =>
    photoPDF([{ ...image, blob: new Blob(['test'], { type: 'application/pdf' }) }], layout),
  ).toThrow();
  expect(() => sheets([image], { ...layout, margin: -1 })).toThrow();
  expect(() => sheets([image], { ...layout, perPage: 3 })).toThrow();
  expect(() => sheets([{ ...image, turns: -1 }], layout)).toThrow();
  expect(() => sheets(Array(21).fill(image), layout)).toThrow();
});
it.each([1, 2, 4, 6, 9])(
  'keeps %i pictures per sheet in order and within the margins',
  (perPage) => {
    const photos = Array.from({ length: 19 }, (_, i) => ({ ...image, turns: i % 4, id: i }));
    for (const paper of ['a4', 'a5', 'letter', 'legal'])
      for (const direction of ['auto', 'portrait', 'landscape']) {
        const pages = sheets(photos, { ...layout, perPage, paper, direction, margin: 20 });
        const m = (20 * 72) / 25.4;
        expect(pages).toHaveLength(Math.ceil(19 / perPage));
        expect(pages.flatMap((page) => page.cells.map((cell) => cell.image))).toEqual(photos);
        for (const { width, height, cells } of pages) {
          expect(cells.length).toBeLessThanOrEqual(perPage);
          for (const [index, cell] of cells.entries()) {
            expect(cell.x).toBeGreaterThanOrEqual(m - 0.001);
            expect(cell.y).toBeGreaterThanOrEqual(m - 0.001);
            expect(cell.x + cell.w).toBeLessThanOrEqual(width - m + 0.001);
            expect(cell.y + cell.h).toBeLessThanOrEqual(height - m + 0.001);
            expect(cell.w / cell.h).toBeCloseTo(cell.image.turns % 2 ? 0.5 : 2);
            for (const earlier of cells.slice(0, index))
              expect(
                earlier.top + earlier.innerHeight < cell.top ||
                  earlier.left + earlier.innerWidth < cell.left,
              ).toBe(true);
          }
        }
      }
  },
);
it('writes the expected sheet sizes, resources and number of images across a partial last page', async () => {
  const blob = new Blob(['sample'], { type: 'image/jpeg' });
  const inputs = Array.from({ length: 5 }, (_, i) => ({ ...image, blob, turns: i % 4 }));
  const file = photoPDF(inputs, { ...layout, paper: 'legal', perPage: 4, direction: 'landscape' });
  const doc = await PDFDocument.load(await file.arrayBuffer());
  expect(doc.getPageCount()).toBe(2);
  expect(doc.getPage(0).getSize()).toEqual({ width: 1008, height: 612 });
  const data = await file.text();
  expect(data.match(/\/Subtype \/Image/g)).toHaveLength(5);
  expect(data.match(/\/Photo\d+ Do/g)).toHaveLength(5);
});
