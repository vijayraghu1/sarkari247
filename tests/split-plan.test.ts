import { it, expect } from 'vitest';
import { PDFDocument, degrees } from 'pdf-lib';
import { unzipSync } from 'fflate';
import { writePages } from '../src/core/pdf-edit';
import { splitPlan } from '../src/core/split-plan';

it('splits the ordered selection and keeps a short final part', () => {
  expect(splitPlan('', 7, 'fixed', 3).lengths).toEqual([3, 3, 1]);
  expect(splitPlan('7, 1–3, 5', 7, 'fixed', 2)).toEqual({
    selected: [6, 0, 1, 2, 4],
    lengths: [2, 2, 1],
  });
  expect(splitPlan('7, 1–3, 5', 7, 'ranges', 0).lengths).toEqual([1, 3, 1]);
  expect(splitPlan('', 7, 'ranges', 0).lengths).toEqual([7]);
  expect(splitPlan('1, 3', 7, 'pages', 0).lengths).toEqual([1, 1]);
  expect(splitPlan('', 300, 'fixed', 1).lengths).toHaveLength(300);
  expect(splitPlan('2-4', 7, 'fixed', 7).lengths).toEqual([3]);
});
it('rejects overlapping, empty and invalid groups', () => {
  for (const input of ['1-3, 3-5', '0', '1,', '1-8', '7-4'])
    expect(() => splitPlan(input, 7, 'ranges', 2)).toThrow();
  for (const size of [0, -1, 3.2, 301, NaN])
    expect(() => splitPlan('', 7, 'fixed', size)).toThrow();
  expect(() => splitPlan('', 0, 'single', 1)).toThrow();
});
it('exports ordered groups with the correct source dimensions and rotations', async () => {
  const doc = await PDFDocument.create();
  for (const n of [1, 2, 3, 4, 5])
    doc.addPage([400 + n, 600]).setRotation(degrees(n === 4 ? 90 : 0));
  const file = new File([new Uint8Array(await doc.save())], 'private.pdf', {
    type: 'application/pdf',
  });
  const { selected, lengths } = splitPlan('4-5, 2, 1', 5, 'ranges', 0);
  const request = {
    files: [file],
    pages: selected.map((index, i) => ({ index, file: 0, turn: i === 1 ? 180 : 0 })),
    mode: 'split' as const,
    separate: false,
    numbers: false,
    mark: '',
    partLengths: lengths,
  };
  const blob = await writePages(request);
  const zip = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  expect(Object.keys(zip)).toEqual(['part-001.pdf', 'part-002.pdf', 'part-003.pdf']);
  const pages = await Promise.all(
    Object.values(zip).map(async (bytes) =>
      (await PDFDocument.load(bytes)).getPages().map((p) => [p.getWidth(), p.getRotation().angle]),
    ),
  );
  expect(pages).toEqual([
    [
      [404, 90],
      [405, 180],
    ],
    [[402, 0]],
    [[401, 0]],
  ]);
  expect((await writePages({ ...request, partLengths: [4] })).type).toBe('application/pdf');
  for (const partLengths of [[1, 2], [0, 4], [5], [3.5, 0.5]])
    await expect(writePages({ ...request, partLengths })).rejects.toThrow(/split sizes/);
});
