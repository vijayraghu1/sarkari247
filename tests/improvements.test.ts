import { expect, it } from 'vitest';
import { searchIntent, toolScore } from '../src/core/tool-search';
import { catalog } from '../src/content/launch';
import { excludedWeekdays } from '../src/core/date-difference';
import { density, printSize, setDensity } from '../src/core/print-size';
import { requirementReport } from '../src/core/requirements';
it.each([
  ['pdf to jpg', 'T20'],
  ['pdf to webp', 'T20'],
  ['pdf to image', 'T20'],
  ['JPG to PDF', 'T07'],
  ['Photo to pdf', 'T07'],
  ['signature resize', 'T02'],
  ['photo 50kb', 'T01'],
  ['signature 10kb', 'T01'],
  ['pdf 200kb', 'T19'],
  ['date of birth', 'T13'],
  ['image 300x400', 'T02'],
  ['फोटो साइज', 'T01'],
  ['फोटो ५० केबी', 'T01'],
  ['pdf jodo', 'T05'],
  ['pdf ko jodna', 'T05'],
  ['photo size kam', 'T01'],
  ['photo 50 kb', 'T01'],
  ['compres pdf', 'T19'],
  ['pdf to text', 'T21'],
  ['pdf to word', 'T26'],
  ['docx to pdf', 'T27'],
  ['pdf form fill', 'T28'],
  ['pdf password lagao', 'T29'],
  ['remove pdf links', 'T30'],
  ['pdf meta data hatao', 'T30'],
  ['पीडीएफ लॉक', 'T29'],
  ['फॉर्म भरें', 'T28'],
  ['वर्ड से पीडीएफ', 'T27'],
  ['पीडीएफ से वर्ड', 'T26'],
  ['Hindi OCR', 'T25'],
  ['json beautify', 'T17'],
  ['join pdf', 'T05'],
  ['pdf जोड़ें', 'T05'],
  ['rotate pdf', 'T08'],
  ['photo 50 kb 300×400', 'T02'],
])('routes %s to %s', (query, id) => {
  const intent = searchIntent(query);
  const ranked = catalog
    .map(([key, name, group, caption, , , aliases]) => ({
      key,
      score: toolScore(intent, key, name, [group, caption, aliases].join(' ')),
    }))
    .filter((x) => x.score)
    .sort((a, b) => b.score - a.score);
  expect(ranked[0]?.key).toBe(id);
});
it('only suggests unambiguous, supported limits', () => {
  expect(searchIntent('photo 0.05mb').cap).toEqual({ amount: 0.05, unit: 1000000 });
  expect(searchIntent('photo 20kb to 50kb').cap).toBeUndefined();
  expect(searchIntent('photo 0x0').dimensions).toBeUndefined();
  expect(searchIntent('photo 300x400').dimensions).toEqual({ width: 300, height: 400 });
});
it('converts physical dimensions and reads encoded JPEG print density', async () => {
  expect(printSize(2.54, 5.08, 'cm', 300)).toEqual({ width: 300, height: 600 });
  expect(printSize(25.4, 50.8, 'mm', 300)).toEqual(printSize(1, 2, 'in', 300));
  const img = new Blob([new Uint8Array([255, 216, 255, 217])], { type: 'image/jpeg' });
  expect(await density(img)).toBeUndefined();
  const a = await setDensity(img, 300),
    b = await setDensity(a, 150);
  expect(await density(a)).toBe(300);
  expect(await density(b)).toBe(150);
  expect(a.size).toBe(b.size);
});
it('checks inclusive ranges and rejects reversed ranges', () => {
  const file = { bytes: 10000, format: 'JPEG', width: 300, height: 400, dpi: 300 };
  const rules = {
    minimum: '10',
    maximum: '20',
    unit: 1000,
    width: '280',
    maxWidth: '300',
    height: '400',
    maxHeight: '410',
    format: 'JPEG',
    dpi: '300',
  };
  expect(requirementReport(file, rules).passed).toBe(5);
  expect(requirementReport({ ...file, bytes: 9999 }, rules).size).toBe('Fail');
  expect(requirementReport(file, { ...rules, maxWidth: '200' }).invalid).toBe(true);
  expect(requirementReport(file, { ...rules, minimum: '21' }).invalid).toBe(true);
});
it('deduplicates holiday dates and ignores weekends and outside dates', () => {
  const dates = '2026-12-25,2026-12-25,2026-12-26,2026-12-28,2026-12-29';
  expect(excludedWeekdays('2026-12-25', '2026-12-28', true, dates)).toBe(2);
  expect(excludedWeekdays('2026-12-25', '2026-12-28', false, dates)).toBe(1);
  expect(excludedWeekdays('2026-12-25', '2026-12-28', true, 'invalid')).toBeNull();
});
