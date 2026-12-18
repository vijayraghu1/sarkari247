import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import console from 'node:console';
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
