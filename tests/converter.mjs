import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import console from 'node:console';
import { unzipSync } from 'fflate';

export async function formatChecks(page, origin, fit, accessibility) {
  const el = (id) => page.locator('#' + id);
  await page.setViewportSize({ width: 1320, height: 920 });
  await page.goto(origin + '/tools/image-format-converter/');
  await el('image-sample').click();
  await el('photo').waitFor();
  await page.locator('[data-fill="#2358ee"]').click();
  assert.equal(
    await el('photo').evaluate((img) => globalThis.getComputedStyle(img).backgroundColor),
    'rgb(35, 88, 238)',
  );
  await el('compare-formats').evaluate((btn) => {
    btn.click();
    btn.click();
  });
  assert.equal(await el('format-status').textContent(), '');
  await el('compare-formats').click();
  await el('format-options').waitFor();
  for (const format of ['jpeg', 'webp', 'png']) {
    const choice = page.locator('[data-output="image/' + format + '"]');
    const size = await choice.locator('strong').textContent();
    assert.match(size, /^[\d.,]+ [KM]B$/);
    await choice.click();
    await el('image-download').waitFor();
    assert.equal(await el('convert-format').inputValue(), 'image/' + format);
    assert.equal((await el('output-size').textContent()).trim(), '→ Result ' + size);
    const [r, g, b, a] = await el('compressed-photo').evaluate((img) => {
      const ctx = globalThis.document.createElement('canvas').getContext('2d');
      ctx.drawImage(img, 0, 0);
      return Array.from(ctx.getImageData(5, 5, 1, 1).data);
    });
    if (format === 'jpeg')
      assert(Math.abs(r - 35) < 5 && Math.abs(g - 88) < 5 && Math.abs(b - 238) < 5 && a === 255);
    else assert.equal(a, 0);
  }
  await fit();
  await page.setViewportSize({ width: 320, height: 800 });
  await fit();
  await accessibility();
  const download = async (id) => {
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      el(id).click({ noWaitAfter: true }),
    ]);
    return readFileSync(await file.path());
  };
  const png = await download('quick-download');
  assert.equal(png.readUInt32BE(0), 0x89504e47);
  assert.equal(
    await page.locator('[data-output="image/png"] strong').textContent(),
    (png.length / 1000).toLocaleString('en-US', { maximumFractionDigits: 3 }) + ' KB',
  );
  const input = { name: 'sample.png', mimeType: 'image/png', buffer: png };
  await page.locator('#batch summary').click();
  await el('batch-picker').setInputFiles([input, input]);
  await el('batch-link').waitFor();
  const entries = unzipSync(await download('batch-link'));
  assert.deepEqual(Object.keys(entries), ['image-1.png', 'image-2.png']);
  for (const bytes of Object.values(entries)) {
    const data = Buffer.from(bytes);
    assert.equal(data.readUInt32BE(0), 0x89504e47);
    assert.equal(data.readUInt32BE(16), 960);
    assert.equal(data.readUInt32BE(20), 640);
  }
  await el('convert-format').selectOption('image/jpeg');
  assert(await el('batch-link').isHidden());
  await el('convert-quality').fill('80');
  assert(await el('format-options').isHidden());
  await el('compare-formats').click();
  await el('format-options').waitFor();
  assert.match(await el('format-status').textContent(), /80%/);
  await el('convert-fill').fill('#ff0000');
  assert(await el('format-options').isHidden());
  await el('compare-formats').click();
  await el('clear').click();
  assert(await el('format-comparison').isHidden());
  await page.goto(origin);
  console.log('Format sizes, preview pixels, mobile download, PNG ZIP and invalidation passed.');
}

export async function converterChecks(page) {
  const el = (id) => page.locator('#' + id);
  await el('expand').click();
  await page.locator('[data-id="T04"] .details').click();
  assert.match(page.url(), /\/tools\/image-format-converter\/$/);
  const input = await page.evaluate(() => {
    const canvas = globalThis.document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 320;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#2358ee';
    ctx.beginPath();
    ctx.arc(240, 160, 120, 0, Math.PI * 2);
    ctx.fill();
    return canvas.toDataURL().split(',')[1];
  });
  await el('picker').setInputFiles({
    name: 'transparent.png',
    mimeType: 'image/png',
    buffer: Buffer.from(input, 'base64'),
  });
  await el('photo').waitFor();
  await el('convert-fill').fill('#ff6600');
  const link = el('image-download');
  for (const [type, ext] of [
    ['jpeg', 'jpg'],
    ['webp', 'webp'],
    ['png', 'png'],
  ]) {
    await el('convert-format').selectOption('image/' + type);
    assert(await link.isHidden());
    await el('compress-button').click();
    await link.waitFor();
    assert.equal(await link.getAttribute('download'), 'converted.' + ext);
    const pixels = await el('compressed-photo').evaluate((img) => {
      const ctx = globalThis.document.createElement('canvas').getContext('2d');
      ctx.drawImage(img, 0, 0);
      return [img.naturalWidth, img.naturalHeight, ...ctx.getImageData(5, 5, 1, 1).data];
    });
    assert.deepEqual(pixels.slice(0, 2), [480, 320]);
    if (type === 'jpeg')
      assert(
        pixels[2] > 245 && Math.abs(pixels[3] - 102) < 5 && pixels[4] < 6 && pixels[5] === 255,
      );
    else assert.equal(pixels[5], 0);
    if (type === 'webp' && page.context().browser().browserType().name() === 'firefox') continue;
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      link.click({ noWaitAfter: true }),
    ]);
    const bytes = readFileSync(await file.path());
    if (type === 'jpeg') assert.equal(bytes.readUInt16BE(0), 0xffd8);
    else if (type === 'png') assert.equal(bytes.readUInt32BE(0), 0x89504e47);
    else assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.deepEqual(
      await page.evaluate(async (b) => {
        const img = await globalThis.createImageBitmap(
          new globalThis.Blob([new globalThis.Uint8Array(b)]),
        );
        const size = [img.width, img.height];
        img.close();
        return size;
      }, Array.from(bytes)),
      [480, 320],
    );
  }
  assert.match(
    await el('drop').evaluate((node) => globalThis.getComputedStyle(node).backgroundImage),
    /conic-gradient/,
  );
  for (const width of [1320, 390, 320]) {
    await page.setViewportSize({ width, height: 960 });
    assert(
      await page.evaluate(
        () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth,
      ),
    );
    if (width !== 320)
      await page.screenshot({ path: 'test-results/converter-' + width + '.png', fullPage: true });
  }
  await el('send-resized').click();
  await el('photo').waitFor();
  assert.match(page.url(), /\/tools\/image-compressor\/$/);
  await el('undo-resize').click();
  await el('photo').waitFor();
  assert.match(page.url(), /\/tools\/image-format-converter\/$/);
  await el('clear').click();
  await page.locator('.brand').click();
  console.log('Converter dimensions, JPEG background, transparency, handoff and restore passed.');
}
