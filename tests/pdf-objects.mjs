import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import console from 'node:console';
import { PDFDocument } from 'pdf-lib';

export async function objectChecks(page, origin, fit, accessibility, save = false) {
  const el = (id) => page.locator('#' + id);
  const click = (id) => el(id).click({ timeout: 45000 });
  const list = el('object-list');
  const wait = (text) => list.filter({ hasText: text }).waitFor({ timeout: 45000 });
  async function apply(id = 'object-apply') {
    await click(id);
    await el('object-info')
      .filter({ hasText: /Preview updated|Could not/ })
      .waitFor({ timeout: 45000 });
    assert.match(await el('object-info').innerText(), /Preview updated/);
  }
  async function download() {
    await click('pages-run');
    const link = el('pages-download');
    await link.waitFor({ timeout: 45000 });
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      link.click({ noWaitAfter: true }),
    ]);
    return readFileSync(await dl.path());
  }
  await page.setViewportSize({ width: 1366, height: 940 });
  await page.goto(origin + '/tools/pdf-editor/');
  await click('pages-sample');
  await click('ink-content');
  await wait('Field notes');
  const title = page.locator('#object-hits button[title="Field notes"]');
  assert.match(await title.evaluate((b) => globalThis.getComputedStyle(b).backgroundColor), /0\)$/);
  await title.click();
  assert.equal(await el('object-text').inputValue(), 'Field notes');
  assert.equal(await el('object-font').inputValue(), 'original');
  assert.match(await el('object-font').locator('option:checked').textContent(), /Helvetica/);
  await el('object-text').fill('Project notes');
  assert.equal(await page.locator(':modal').count(), 0);
  assert(await el('object-inline').isVisible());
  assert.equal(await el('object-inline').inputValue(), 'Project notes');
  await el('object-size').fill('30');
  await el('object-font').selectOption('Helvetica-Bold');
  await el('object-x').fill('2');
  await apply();
  await wait('Project notes');
  await click('object-undo');
  await wait('Field notes');
  await click('object-redo');
  await wait('Project notes');
  await el('object-query').fill('Project notes');
  await fit();
  await accessibility();
  if (save) await page.screenshot({ path: 'test-results/editor.png' });
  await apply('object-remove');
  assert.doesNotMatch(await list.textContent(), /Project notes/);
  await click('object-undo');
  await wait('Project notes');
  // Navigate before the browser dispatches the queued dialog close event.
  await el('object-done').evaluate(async (button) => {
    button.click();
    await Promise.resolve();
    await Promise.resolve();
    const picker = button.ownerDocument.getElementById('ink-page');
    picker.value = '2';
    picker.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
  });
  await click('ink-content');
  await wait('image');
  await page.setViewportSize({ width: 360, height: 810 });
  await list.selectOption({ index: 1 });
  await fit();
  await accessibility();
  const png = await page.evaluate(() => {
    const canvas = globalThis.document.createElement('canvas');
    canvas.width = 120;
    canvas.height = 156;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#dbeafe';
    ctx.fillRect(0, 0, 120, 156);
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(10, 60, 100, 36);
    return canvas.toDataURL().split(',')[1];
  });
  await el('object-image').setInputFiles({
    name: 'test.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png, 'base64'),
  });
  await el('object-angle').fill('15');
  await el('object-scale').fill('65');
  await apply();
  await wait('image');
  await click('object-add-text');
  await el('object-hits').click({ position: { x: 20, y: 55 } });
  assert(await el('object-inline').evaluate((n) => n === n.ownerDocument.activeElement));
  await el('object-inline').fill('Second page\nExtra line');
  assert.equal(await el('object-text').inputValue(), 'Second page\nExtra line');
  await apply();
  assert.equal(await el('object-text').inputValue(), 'Second page');
  await wait('Second page');
  await click('object-done');
  const bytes = await download();
  assert.equal((await PDFDocument.load(bytes)).getPageCount(), 2);
  if (save) {
    const { writeFileSync } = await import('node:fs');
    writeFileSync('test-results/edited.pdf', bytes);
  }
  await page.goto(origin + '/tools/pdf-to-text/');
  await el('pages-picker').setInputFiles({
    name: 'edited.pdf',
    mimeType: 'application/pdf',
    buffer: bytes,
  });
  const text = (await download()).toString('utf8');
  assert.match(text, /Project notes/);
  assert.doesNotMatch(text, /Field notes/);
  assert.match(text, /Second page/);
  assert.match(text, /Extra line/);
  console.log(
    'Native PDF content edits, undo, mobile, image replacement and re-extraction passed.',
  );
}
