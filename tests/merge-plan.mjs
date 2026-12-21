import { PDFDocument } from 'pdf-lib';
import assert from 'node:assert/strict';
import console from 'node:console';
import { readFileSync } from 'node:fs';

export async function mergeChecks(page, origin, fit, accessibility, save = false) {
  const el = (id) => page.locator('#' + id);
  const click = (id) => el(id).click();
  const grid = el('pages-grid').locator('li > strong');
  await page.setViewportSize({ width: 1320, height: 920 });
  await page.goto(origin + '/tools/merge-pdf/');
  await click('pages-sample');
  await grid.nth(5).waitFor();
  await click('pages-plan');
  await el('merge-source-0').fill('1-4');
  assert(await el('merge-apply').isDisabled());
  assert.equal(await el('merge-source-0').getAttribute('aria-invalid'), 'true');
  await page.getByRole('button', { name: 'Odd pages from file 1' }).click();
  await page.getByRole('button', { name: 'Even pages from file 2' }).click();
  assert.equal(await el('merge-source-0').inputValue(), '1, 3');
  await el('merge-order').selectOption('alternate');
  assert.match(await el('merge-status').textContent(), /3 pages.*Unpaired/);
  await click('merge-apply');
  assert.deepEqual(await grid.allTextContents(), [
    '1 · File 1, p. 1',
    '2 · File 2, p. 2',
    '3 · File 1, p. 3',
  ]);
  await click('pages-undo');
  assert.equal(await grid.count(), 6);
  await click('pages-plan');
  await el('merge-order').selectOption('backs');
  await fit();
  await accessibility();
  await page.setViewportSize({ width: 320, height: 810 });
  await fit();
  assert(await el('merge-dialog').evaluate((d) => d.scrollWidth <= d.clientWidth));
  await accessibility();
  await click('merge-apply');
  await fit();
  const expected = [
    '1 · File 1, p. 1',
    '2 · File 2, p. 3',
    '3 · File 1, p. 2',
    '4 · File 2, p. 2',
    '5 · File 1, p. 3',
    '6 · File 2, p. 1',
  ];
  assert.deepEqual(await grid.allTextContents(), expected);
  await click('pages-plan');
  await el('merge-dialog').waitFor();
  assert.equal(await el('merge-order').inputValue(), 'alternate');
  await el('merge-source-0').fill('2');
  await page.keyboard.press('Escape');
  assert.deepEqual(await grid.allTextContents(), expected);
  await click('pages-run');
  const [download] = await Promise.all([page.waitForEvent('download'), click('pages-download')]);
  const bytes = readFileSync(await download.path());
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 6);
  assert(doc.getPages().every((p) => p.getWidth() === 360 && p.getHeight() === 480));
  if (save) await download.saveAs('test-results/merge-duplex.pdf');
  await page.getByRole('button', { name: 'Remove file 1', exact: true }).click();
  assert(await el('pages-run').isDisabled());
  assert(await el('pages-download').isHidden());
  await click('pages-undo');
  assert.deepEqual(await grid.allTextContents(), expected);
  await click('pages-clear');
  assert(await el('pages-plan').isHidden());
  assert.equal(await grid.count(), 0);
  await page.goto(origin);
  console.log(
    'PDF ranges, invalid input, odd/even, duplex order, undo, download and reset passed.',
  );
}
