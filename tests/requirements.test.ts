import { it, expect } from 'vitest';
import { requirementReport, pdfSignature } from '../src/core/requirements';
const file = { bytes: 20000, width: 300, height: 400, format: 'JPEG' };
const rules = { maximum: '20', unit: 1000, width: '300', height: '400', format: 'JPEG' };
it('compares exact bytes and pixels without rounding the cap', () => {
  expect(requirementReport(file, rules).passed).toBe(4);
  expect(requirementReport({ ...file, bytes: 20001 }, rules).size).toBe('Fail');
  expect(requirementReport(file, { ...rules, maximum: '0.02', unit: 1000000 }).size).toBe('Pass');
  expect(requirementReport(file, { ...rules, width: '300.1' }).invalid).toBe(true);
});
it('distinguishes missing evidence, unspecified rules and failures', () => {
  const report = requirementReport({ ...file, width: 0, format: 'PNG' }, { ...rules, height: '' });
  expect(report.rows.map((row) => row.status)).toEqual(['Pass', 'Fail', 'Unknown', 'Skipped']);
});
it('requires both PDF signature markers', async () => {
  expect(await pdfSignature(new Blob(['%PDF-1.7\nexample\n%%EOF\n']))).toBe(true);
  expect(await pdfSignature(new Blob(['%PDF-1.7\ntruncated file']))).toBe(false);
});
