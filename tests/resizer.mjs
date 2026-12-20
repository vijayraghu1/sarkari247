import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import console from 'node:console';
export async function frameChecks(page, origin, fit, accessibility) {
  const el = (id) => page.locator('#' + id);
  await page.setViewportSize({ width: 1340, height: 940 });
  await page.goto(origin + '/tools/image-resizer/');
  const loaded = () =>
    page.evaluate(() =>
      globalThis.performance
        .getEntriesByType('resource')
        .some((item) => item.name.includes('/_astro/resize-preview.')),
    );
  assert.equal(await loaded(), false);
  await el('image-sample').click();
  const frames = el('frame-size');
  await frames.waitFor();
  assert(await loaded());
  const w = el('resize-width'),
    h = el('resize-height'),
    limit = el('resize-max'),
    link = el('image-download');
  const dimensions = async (x, y) =>
    assert.deepEqual([await w.inputValue(), await h.inputValue()], [String(x), String(y)]);
  await dimensions(960, 640);
  await el('resize-percent').fill('65');
  await dimensions(624, 416);
  await el('resize-percent').press('ArrowRight');
  await dimensions(634, 422);
  await page.locator('[data-scale="75"]').click();
  await dimensions(720, 480);
  await limit.fill('50');
  await frames.selectOption('300x400');
  await dimensions(300, 400);
  assert.equal(await limit.inputValue(), '50');
  assert((await el('ratio').isChecked()) === false);
  const box = await el('photo').boundingBox();
  assert(Math.abs(box.width / box.height - 0.75) < 0.01);
  assert.match(await el('frame-caption').innerText(), /White padding/);
  await el('swap-frame').click();
  await dimensions(400, 300);
  await el('swap-frame').click();
  const exportCopy = async (id, width, height, dpi, pad) => {
    await el(id).click();
    await link.waitFor({ timeout: 18000 });
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      link.click({ noWaitAfter: true }),
    ]);
    const file = readFileSync(await dl.path());
    assert(file.length <= 50000 && file.readUInt16BE(0) === 0xffd8);
    assert.equal(file.readUInt16BE(14), dpi);
    assert.equal(file.readUInt16BE(16), dpi);
    const [actualW, actualH, r, g, b] = await page.evaluate(async (data) => {
      const image = await globalThis.createImageBitmap(
        new globalThis.Blob([new Uint8Array(data)], { type: 'image/jpeg' }),
      );
      const canvas = globalThis.document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      const pixel = ctx.getImageData(10, 10, 1, 1).data;
      const values = [image.width, image.height, ...pixel];
      image.close();
      return values;
    }, Array.from(file));
    assert.deepEqual([actualW, actualH], [width, height]);
    assert.equal(Math.min(r, g, b) > 245, pad);
    console.log('Frame', width, height, dpi + ' DPI', file.length, 'bytes, padded', pad);
  };
  await exportCopy('apply-frame', 300, 400, 300, true);
  await el('show-split').click();
  assert(await el('wipe').isVisible());
  await page.locator('[data-magnify="2"]').click();
  await el('resize-fit').selectOption('cover');
  assert(await link.isHidden());
  assert(await el('wipe').isHidden());
  assert.match(await el('frame-caption').innerText(), /Center crop/);
  await exportCopy('compress-button', 300, 400, 300, false);
  await page.setViewportSize({ width: 320, height: 860 });
  await fit();
  await frames.selectOption('35x45mm');
  await dimensions(35, 45);
  await exportCopy('apply-frame', 413, 531, 300, true);
  await el('measure').selectOption('cm');
  await dimensions(3.5, 4.5);
  await el('measure').selectOption('px');
  await dimensions(413, 531);
  await frames.selectOption('35x45mm');
  await el('print-dpi').fill('200');
  await exportCopy('apply-frame', 276, 354, 200, true);
  assert(await el('quick-download').isVisible());
  await frames.selectOption('140x60');
  await dimensions(140, 60);
  await fit();
  await accessibility();
  await el('encoding').locator('summary').click();
  await el('image-format').selectOption('image/webp');
  assert.match(await el('frame-caption').innerText(), /Transparent padding/);
  await el('image-format').selectOption('image/jpeg');
  await el('resize-min').fill('60');
  assert(await el('apply-frame').isHidden());
  await el('resize-min').fill('');
  await el('resize-percent').fill('50');
  await dimensions(480, 320);
  assert(await el('ratio').isChecked());
  await el('ratio').uncheck();
  await w.fill('9999');
  assert(await el('apply-frame').isHidden());
  assert(await el('frame-caption').isHidden());
  await el('clear').click();
  assert(await el('resize-scale').isHidden());
  assert(await frames.isHidden());
  await page.goto(origin);
  console.log('Live framing, percentages, units, DPI, crop, padding, size and clear passed.');
}
export async function resizeChecks(page) {
  await page.locator('[data-id="T02"] .details').click();
  const el = (id) => page.locator('#' + id);
  await page.getByRole('heading', { level: 1, name: 'Image Resizer' }).waitFor();
  const bytes = await page.evaluate(() => {
    const canvas = globalThis.document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 800;
    const ctx = canvas.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 1200, 800);
    g.addColorStop(0, '#60c4e8');
    g.addColorStop(1, '#235abe');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1200, 800);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 80px sans-serif';
    ctx.fillText('Sample photo', 340, 425);
    return canvas.toDataURL().split(',')[1];
  });
  await el('picker').setInputFiles({
    name: 'landscape.png',
    mimeType: 'image/png',
    buffer: Buffer.from(bytes, 'base64'),
  });
  await el('photo').waitFor();
  const w = el('resize-width'),
    h = el('resize-height'),
    submit = el('compress-button'),
    link = el('image-download');
  await w.fill('600');
  assert.equal(await h.inputValue(), '400');
  await h.fill('200');
  assert.equal(await w.inputValue(), '300');
  await el('ratio').uncheck();
  await w.fill('8193');
  assert(await submit.isDisabled());
  await w.fill('300');
  await h.fill('400');
  await submit.click();
  await link.waitFor();
  assert.equal(await link.getAttribute('download'), 'resized-300x400.jpg');
  await page.locator('[data-scale="50"]').click();
  assert(await link.isHidden());
  await el('ratio').check();
  await submit.click();
  await link.waitFor();
  assert.equal(await el('result-dimensions').innerText(), '600 × 400 px');
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    link.click({ noWaitAfter: true }),
  ]);
  const downloaded = readFileSync(await file.path());
  assert.deepEqual(
    await page.evaluate(async (data) => {
      const bmp = await globalThis.createImageBitmap(
        new globalThis.Blob([new globalThis.Uint8Array(data)], { type: 'image/jpeg' }),
      );
      const size = [bmp.width, bmp.height];
      bmp.close();
      return size;
    }, Array.from(downloaded)),
    [600, 400],
  );
  for (const width of [1320, 390, 320]) {
    await page.setViewportSize({ width, height: 960 });
    assert(
      await page.evaluate(
        () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth,
      ),
    );
    if (width !== 320)
      await page.screenshot({ path: 'test-results/resize-' + width + '.png', fullPage: true });
  }
  await el('send-resized').click();
  await el('photo').waitFor();
  assert.match(page.url(), /\/tools\/image-compressor\/$/);
  assert.match(await el('dimensions').textContent(), /600 × 400/);
  await submit.click();
  await link.waitFor();
  await el('undo-resize').click();
  await el('photo').waitFor();
  assert.match(page.url(), /\/tools\/image-resizer\/$/);
  assert.equal(await w.inputValue(), '1200');
  await el('clear').click();
  await page.locator('.brand').click();
  console.log('Resize, download, compression handoff and restore passed.');
}
