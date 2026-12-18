import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import console from 'node:console';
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
