import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { unzipSync } from 'fflate';
import console from 'node:console';
import { PDFDocument } from 'pdf-lib';
export async function journeys(page, origin, fit) {
  const el = (id) => page.locator('#' + id);
  const click = (id) => el(id).click();
  const download = async (id) => {
    const [file] = await Promise.all([page.waitForEvent('download'), click(id)]);
    return readFileSync(await file.path());
  };
  await page.goto(origin + '/tools/age-calculator/');
  for (const [query, target] of [
    ['pdf to png', 'pdf-to-images'],
    ['pdf to webp', 'pdf-to-images'],
    ['jpg to pdf', 'images-to-pdf'],
    ['photo 50kb 300x400', 'image-resizer'],
  ]) {
    await click('switch-tool');
    await el('quick-query').fill(query);
    await page.keyboard.press('Enter');
    assert.equal(page.url(), origin + '/tools/' + target + '/');
    if (query === 'pdf to png') assert.equal(await el('pages-type').inputValue(), 'png');
    if (query === 'pdf to webp') assert.equal(await el('pages-type').inputValue(), 'webp');
  }
  const image = await page.evaluate(() => {
    const c = globalThis.document.createElement('canvas');
    c.width = 600;
    c.height = 800;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#7bc8e5';
    ctx.fillRect(0, 0, 600, 800);
    ctx.fillStyle = '#132846';
    ctx.font = '36px sans-serif';
    ctx.fillText('TEST', 50, 100);
    return c.toDataURL().split(',')[1];
  });
  const input = { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') };
  await el('picker').setInputFiles(input);
  await el('photo').waitFor();
  assert.equal(await el('resize-width').inputValue(), '300');
  assert.equal(await el('resize-height').inputValue(), '400');
  assert.equal(await el('resize-max').inputValue(), '50');
  await page.locator('#image-presets summary').click();
  await click('preset-save');
  await el('resize-width').fill('250');
  await click('preset-use');
  assert.equal(await el('resize-width').inputValue(), '300');
  await click('preset-clear');
  await page.locator('#batch summary').click();
  await el('batch-picker').setInputFiles([input, input]);
  await el('batch-link').waitFor();
  const entries = Object.values(unzipSync(await download('batch-link')));
  assert.equal(entries.length, 2);
  for (const data of entries) assert(data.length <= 50000 && data[0] === 255);
  await fit();
  await click('compress-button');
  await click('send-check');
  await el('photo').waitFor();
  assert.match(await el('result').textContent(), /5 of 5/);
  await click('clear');
  await page.goto(origin);
  await page.locator('.flow').first().click();
  await el('picker').setInputFiles(input);
  await el('crop-canvas').waitFor();
  await el('crop-right').click();
  await el('finish-width').fill('240');
  await el('finish-height').fill('140');
  await el('finish-max').fill('20');
  await click('compress-button');
  await el('image-download').waitFor();
  assert.match(await el('result').innerText(), /Checked.*240 × 140.*20 KB/);
  const prepared = await download('image-download');
  assert(prepared.length <= 20000);
  const keep = page.locator('#image-download + .keep-result');
  await keep.locator('button').click();
  await keep.locator('button').click();
  await keep.locator('a').click();
  assert.equal(await el('saved-items').locator('li').count(), 1);
  await fit();
  await page.screenshot({ path: 'test-results/saved-mobile.png' });
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.screenshot({ path: 'test-results/saved-desktop.png' });
  await el('saved-items').locator('select').selectOption('#images-pdf');
  await el('pdf-create').click();
  await page.locator('#pdf-download + .keep-result button').click();
  await page.locator('#pdf-download + .keep-result a').click();
  assert.equal(await el('saved-items').locator('li').count(), 2);
  await el('saved-items').locator('select').first().selectOption('#organize');
  await page.locator('#pages-grid img').waitFor();
  await page.locator('#navigation [href="#workspace"]').click();
  await click('recent-clear');
  assert(await el('recent-row').isHidden());
  await page.locator('.actions [data-share]').click();
  await click('mode-confirm');
  assert.equal(await el('saved-items').locator('li').count(), 0);
  await click('exit-shared');
  await click('mode-confirm');
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(origin + '/tools/compress-pdf/');
  const pdf = await PDFDocument.create();
  for (let i = 1; i <= 3; i++) pdf.addPage([400, 600]).drawText('Page ' + i, { x: 10, y: 100 });
  const data = Buffer.from(await pdf.save());
  await el('pages-picker').setInputFiles({
    name: 'example.pdf',
    mimeType: 'application/pdf',
    buffer: data,
  });
  await page.locator('#pages-grid img').nth(2).waitFor();
  await click('pages-review-order');
  assert(await el('pages-grid').evaluate((grid) => grid === globalThis.document.activeElement));
  await el('pages-target').fill('1');
  await click('pages-run');
  await el('pages-download').waitFor();
  const out = await download('pages-download');
  assert(out.length <= data.length);
  assert.match(await el('pages-status').innerText(), /Above target/);
  await el('pages-clear').click();
  await el('pages-mode').selectOption('pdfText');
  await el('pages-picker').setInputFiles({
    name: 'test.pdf',
    mimeType: 'application/pdf',
    buffer: out,
  });
  await el('pages-run').click();
  await el('pages-download').waitFor();
  assert.match((await download('pages-download')).toString(), /Page 1[\s\S]*Page 3/);
  await el('pages-mode').selectOption('organize');
  await page.getByLabel('Select page 2', { exact: true }).check();
  await page.getByLabel('Select page 3', { exact: true }).check();
  await fit();
  await click('pages-move');
  assert.match(await page.locator('#pages-grid strong').first().innerText(), /p. 2/);
  await click('pages-undo');
  assert.match(await page.locator('#pages-grid strong').first().innerText(), /p. 1/);
  console.log(
    'Directional search, presets, batch ZIP, DPI, text-safe compression and multi-page moves passed.',
  );
}
