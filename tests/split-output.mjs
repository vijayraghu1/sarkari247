import assert from 'node:assert/strict';
import console from 'node:console';
import { readFileSync, writeFileSync } from 'node:fs';
import { unzipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';

export async function splitChecks(page, origin, fit, accessibility, save = false) {
  const el = (id) => page.locator('#' + id);
  const click = (id) => el(id).click();
  const mode = (name) => page.locator('[name=split-mode][value=' + name + ']').check();
  const range = el('pages-range');
  async function download() {
    await click('pages-run');
    await el('pages-download').waitFor({ timeout: 45000 });
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      el('pages-download').click({ noWaitAfter: true }),
    ]);
    return readFileSync(await dl.path());
  }
  async function checkParts(counts, keep = false) {
    const files = unzipSync(await download());
    assert.deepEqual(
      Object.keys(files),
      counts.map((_, i) => 'part-00' + (i + 1) + '.pdf'),
    );
    for (const [i, bytes] of Object.values(files).entries()) {
      assert.equal((await PDFDocument.load(bytes)).getPageCount(), counts[i]);
      if (keep) writeFileSync('test-results/split-part-' + (i + 1) + '.pdf', bytes);
    }
  }
  await page.setViewportSize({ width: 1320, height: 920 });
  await page.goto(origin + '/tools/split-extract-pdf/');
  await click('pages-sample');
  await el('pages-grid').locator('li').nth(6).waitFor();
  await el('split-summary')
    .filter({ hasText: /7 of 7/ })
    .waitFor();
  await mode('fixed');
  await el('split-step').fill('0');
  assert(await el('pages-run').isDisabled());
  assert.equal(await el('split-step').getAttribute('aria-invalid'), 'true');
  await el('split-step').fill('3');
  assert.deepEqual(await el('split-parts').locator('bdi').allTextContents(), ['1–3', '4–6', '7']);
  await fit();
  await accessibility();
  await checkParts([3, 3, 1], save);
  await mode('ranges');
  assert(await el('pages-download').isHidden());
  await range.fill('1-2,2-7');
  assert(await el('pages-run').isDisabled());
  await range.fill('1-2, 3-7');
  await page.setViewportSize({ width: 320, height: 810 });
  await fit();
  await accessibility();
  await checkParts([2, 5]);
  await mode('single');
  await click('split-odd');
  assert.equal(await range.inputValue(), '1, 3, 5, 7');
  await click('split-even');
  assert.equal(await range.inputValue(), '2, 4, 6');
  await click('split-all');
  for (const n of [2, 5])
    await page.getByRole('checkbox', { name: 'Select page ' + n, exact: true }).check();
  assert.equal(await range.inputValue(), '2, 5');
  assert.equal((await PDFDocument.load(await download())).getPageCount(), 2);
  await click('pages-clear');
  assert(await el('pages-download').isHidden());
  assert(await el('pages-sample').isVisible());
  await page.goto(origin);
  console.log('PDF split, ranges, shortcuts, thumbnail selection, ZIP and reset passed.');
}
