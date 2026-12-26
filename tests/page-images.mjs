import assert from 'node:assert/strict';
import console from 'node:console';
import { readFileSync, writeFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import { unzipSync } from 'fflate';

export async function pageImageChecks(page, origin, fit, accessibility, save = false) {
  const el = (id) => page.locator('#' + id);
  const click = (id) => el(id).click();
  const range = el('pages-range');
  const type = el('pages-type');
  const run = el('pages-run');
  const gallery = el('export-gallery');
  const image = el('export-image');
  const resolution = el('export-resolution');
  async function download(id = 'pages-download') {
    await el(id).waitFor({ timeout: 45000 });
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      el(id).click({ noWaitAfter: true }),
    ]);
    return readFileSync(await file.path());
  }
  async function pixels() {
    return image.evaluate(async (img) => {
      await img.decode();
      return [img.naturalWidth, img.naturalHeight];
    });
  }
  await page.setViewportSize({ width: 1320, height: 930 });
  await page.goto(origin + '/tools/pdf-to-images/');
  await click('pages-sample');
  await el('pages-grid').locator('li').nth(1).waitFor({ timeout: 45000 });
  await click('split-even');
  assert.equal(await range.inputValue(), '2');
  await click('split-all');
  await page.getByRole('checkbox', { name: 'Select page 1', exact: true }).check();
  assert.equal(await range.inputValue(), '1');
  await range.fill('2, 2');
  assert(await run.isDisabled());
  assert.equal(await range.getAttribute('aria-invalid'), 'true');
  await range.fill('2, 1');
  await type.selectOption('png');
  assert(await el('export-quality-wrap').isHidden());
  await resolution.selectOption('custom');
  await el('export-edge').fill('4001');
  assert(await run.isDisabled());
  await el('export-edge').fill('1040');
  await run.click();
  const archive = unzipSync(await download('export-all'));
  assert.deepEqual(Object.keys(archive), ['page-002.png', 'page-001.png']);
  assert.deepEqual(await pixels(), [800, 1040]);
  assert.match(await el('export-index').textContent(), /Page 2/);
  assert.deepEqual(await download('export-save'), Buffer.from(archive['page-002.png']));
  await click('export-next');
  assert.match(await el('export-index').textContent(), /Page 1/);
  assert.deepEqual(await download('export-save'), Buffer.from(archive['page-001.png']));
  if (save)
    for (const [name, data] of Object.entries(archive))
      writeFileSync('test-results/export-' + name, data);
  await click('export-zoom');
  assert.equal(await el('export-zoom').getAttribute('aria-pressed'), 'true');
  await fit();
  await accessibility();
  await click('export-prev');
  assert.equal(await el('export-zoom').getAttribute('aria-pressed'), 'false');
  await page.setViewportSize({ width: 320, height: 850 });
  await fit();
  await accessibility();
  await click('split-odd');
  assert(await gallery.isHidden());
  assert(await el('pages-download').isHidden());
  await type.selectOption('webp');
  await resolution.selectOption('300');
  await el('export-quality').press('ArrowLeft');
  assert.equal(await el('export-percent').innerText(), '91%');
  await run.click();
  const webp = Buffer.from(unzipSync(await download('export-all'))['page-001.webp']);
  if (page.context().browser().browserType().name() !== 'firefox')
    assert.deepEqual(await download('export-save'), webp);
  assert.equal(webp.toString('ascii', 8, 12), 'WEBP');
  assert.deepEqual(await pixels(), [1667, 2167]);
  assert(await el('export-next').isHidden());
  await page.getByRole('button', { name: 'Rotate page 1', exact: true }).click();
  assert.equal(await range.inputValue(), '1');
  await type.selectOption('jpeg');
  await resolution.selectOption('180');
  await run.click();
  assert.equal((await download()).readUInt16BE(0), 0xffd8);
  assert.deepEqual(await pixels(), [1300, 1000]);
  await type.selectOption('png');
  await run.click();
  const png = await download();
  assert.equal(png.readUInt32BE(png.indexOf('pHYs') + 4), 7087);
  await type.selectOption('tiff');
  await run.click();
  const tiff = await download();
  assert.equal(tiff.readUInt32LE(0), 0x002a4949);
  assert.equal(tiff.readUInt32LE(192), 180);
  await type.selectOption('jpeg');
  await run.click();
  await gallery.waitFor();
  if (save) {
    await click('pages-undo');
    await el('pages-mode').selectOption('compressPdf');
    await el('pages-policy').selectOption('keep');
    await run.click();
    writeFileSync('test-results/page-image-source.pdf', await download());
    await el('pages-mode').selectOption('pdfImages');
  }
  await click('pages-clear');
  assert(await gallery.isHidden());
  assert.equal(await image.getAttribute('src'), null);
  assert.equal(await el('export-quality').inputValue(), '92');
  await page.goto(origin);
  console.log(
    'Page selection, resolution, JPG/PNG/WebP, rotation, gallery and ZIP downloads passed.',
  );
}
