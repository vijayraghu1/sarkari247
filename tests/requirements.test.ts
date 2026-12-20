import { it, expect } from 'vitest';
import { requirementReport, pdfSignature, resizeSuggestion } from '../src/core/requirements';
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
it('rounds a fractional byte minimum up and a maximum down', () => {
  const limits = { ...rules, minimum: '20.0001', maximum: '20.0015' };
  expect(requirementReport(file, limits).size).toBe('Fail');
  expect(requirementReport({ ...file, bytes: 20001 }, limits).size).toBe('Pass');
  expect(requirementReport({ ...file, bytes: 20002 }, limits).size).toBe('Fail');
  expect(requirementReport(file, { ...limits, maximum: '20.0009' }).invalid).toBe(true);
  expect(requirementReport(file, { ...rules, minimum: '20' }).size).toBe('Pass');
});
it('keeps already compliant dimensions and fits ranges without forcing the minimum', () => {
  const range = { ...rules, width: '250', height: '300', maxWidth: '330', maxHeight: '450' };
  expect(resizeSuggestion(300, 400, range)).toEqual({ width: 300, height: 400 });
  expect(resizeSuggestion(600, 800, range)).toEqual({ width: 330, height: 440 });
  expect(resizeSuggestion(50, 100, range)).toEqual({ width: 250, height: 450 });
  expect(
    resizeSuggestion(600, 800, { ...range, width: '', height: '', maxWidth: '', maxHeight: '200' }),
  ).toEqual({ width: 150, height: 200 });
  expect(resizeSuggestion(600, 800, { ...range, maxWidth: '100' })).toBeUndefined();
});
