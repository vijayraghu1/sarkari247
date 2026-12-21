import { PDFDocument } from 'pdf-lib';
import assert from 'node:assert/strict';
import console from 'node:console';
import { readFileSync } from 'node:fs';

export async function organizerChecks(page, origin, fit, accessibility, save = false) {
  const el = (id) => page.locator('#' + id);
  const click = (id) => el(id).click();
  const range = el('org-range');
  const grid = el('pages-grid');
  const order = async () =>
    (await grid.locator('strong').allTextContents()).map((t) => Number(t.match(/p\. (\d+)/)[1]));
  async function download() {
    await click('pages-run');
    const [file] = await Promise.all([page.waitForEvent('download'), click('pages-download')]);
    const doc = await PDFDocument.load(readFileSync(await file.path()));
    if (save) await file.saveAs('test-results/organized.pdf');
    return doc.getPages().map((p) => p.getRotation().angle);
  }
  await page.setViewportSize({ width: 1320, height: 900 });
  await page.goto(origin + '/tools/pdf-page-organizer/');
  await click('pages-sample');
  await grid.locator('img').nth(5).waitFor({ timeout: 45000 });
  await range.fill('1-4,4');
  await click('org-select');
  assert.equal(await range.getAttribute('aria-invalid'), 'true');
  assert(await el('pages-selection').isHidden());
  await range.fill('2-4');
  await range.press('Enter');
  assert.equal(await grid.locator(':checked').count(), 3);
  await fit();
  await accessibility();
  await click('org-reverse');
  const sorted = [1, 4, 3, 2, 5, 6];
  assert.deepEqual(await order(), sorted);
  await click('pages-undo');
  assert.deepEqual(await order(), [1, 2, 3, 4, 5, 6]);
  await click('pages-redo');
  assert.deepEqual(await order(), sorted);
  await grid.locator('img').nth(1).click();
  await grid
    .locator('input')
    .nth(3)
    .click({ modifiers: ['Shift'] });
  assert.equal(await range.inputValue(), '2-4');
  await click('org-invert');
  assert.equal(await range.inputValue(), '1, 5-6');
  await click('org-copy');
  assert.deepEqual(await order(), [...sorted, 1, 5, 6]);
  await click('pages-undo');
  await click('org-even');
  assert.equal(await range.inputValue(), '2, 4, 6');
  await click('org-keep');
  assert.deepEqual(await order(), [4, 2, 6]);
  assert(await el('pages-redo').isDisabled());
  await click('pages-undo');
  await click('org-all');
  assert(await el('pages-remove').isDisabled());
  assert(await el('org-keep').isDisabled());
  await range.fill('9-15');
  await click('org-select');
  assert(await el('pages-selection').isHidden());
  await click('org-all');
  await page.setViewportSize({ width: 320, height: 840 });
  await fit();
  await accessibility();
  await click('org-flip');
  await click('pages-undo');
  await click('org-odd');
  await click('org-left');
  assert.deepEqual(await download(), [270, 0, 270, 0, 270, 0]);
  await click('pages-undo');
  assert(await el('pages-download').isHidden());
  await click('pages-clear');
  assert(await el('organizer').isHidden());
  await click('pages-sample');
  await el('organizer').waitFor();
  assert(await el('pages-redo').isDisabled());
  assert(await el('pages-undo').isDisabled());
  await page.goto(origin);
  console.log('Organizer selections, group edits, history, reset and PDF rotations passed.');
}
