import { expect, it } from 'vitest';
import { PDFDocument, degrees } from 'pdf-lib';
import { applyLayout } from '../src/core/pdf-layout';
import { openStatic, writePages } from '../src/core/pdf-edit';
const settings = {
  paper: 'fit',
  orientation: 'auto',
  width: 210,
  height: 297,
  margin: 0,
  top: 0,
  bottom: 0,
  left: 0,
  right: 0,
  selected: [0],
};
it.each([0, 90, 180, 270])('maps crop edges on pages rotated by %i degrees', async (angle) => {
  const doc = await PDFDocument.create();
  const p = doc.addPage([400, 600]);
  p.setCropBox(10, 20, 360, 540);
  p.setRotation(degrees(angle));
  applyLayout(p, { ...settings, left: 25.4, top: 12.7, margin: 2.54 }, 0);
  expect(p.getWidth()).toBeCloseTo(360 + 14.4 - (angle % 180 ? 36 : 72));
  expect(p.getHeight()).toBeCloseTo(540 + 14.4 - (angle % 180 ? 72 : 36));
});
it.each([
  { top: 999 },
  { left: -1 },
  { margin: NaN },
  { paper: 'a4', margin: 106 },
  { paper: 'custom', width: 0 },
])('blocks impossible dimensions %o', async (values) => {
  const doc = await PDFDocument.create();
  expect(() => applyLayout(doc.addPage(), { ...settings, ...values }, 2)).toThrow(/page 3/);
});
it('resizes only selected pages and preserves rotation and blank pages', async () => {
  const doc = await PDFDocument.create();
  doc.addPage([600, 400]).setRotation(degrees(90));
  doc.addPage([123, 321]);
  const file = new File([new Uint8Array(await doc.save())], 'test.pdf');
  const blob = await writePages({
    mode: 'layout',
    pages: [0, 1].map((index) => ({ file: 0, index, turn: 0 })),
    files: [file],
    separate: false,
    mark: '',
    numbers: false,
    layout: { ...settings, paper: 'custom', width: 100, height: 200 },
  });
  const edited = await openStatic(blob);
  expect(edited.getPage(0).getWidth()).toBeCloseTo((200 * 72) / 25.4);
  expect(edited.getPage(0).getHeight()).toBeCloseTo((100 * 72) / 25.4);
  expect(edited.getPage(0).getRotation().angle).toBe(90);
  expect(edited.getPage(1).getSize()).toEqual({ width: 123, height: 321 });
});
