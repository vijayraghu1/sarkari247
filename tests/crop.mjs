import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import console from 'node:console';
export async function cropFrameChecks(page, origin, fit, accessibility, chrome = false) {
  const el = (id) => page.locator('#' + id);
  await page.setViewportSize({ width: 1360, height: 920 });
  await page.goto(origin + '/tools/image-cropper-rotator/');
  const loaded = () =>
    page.evaluate(() =>
      globalThis.performance
        .getEntriesByType('resource')
        .some((r) => r.name.includes('/_astro/crop.')),
    );
  assert.equal(await loaded(), false);
  await el('image-sample').click();
  const canvas = el('crop-canvas');
  await canvas.waitFor();
  assert(await loaded());
  const read = async () =>
    page
      .locator('#crop-settings input[type=number]')
      .evaluateAll((all) => all.map((i) => i.valueAsNumber));
  const ratio = page.locator('[data-aspect="0.75"]');
  await ratio.click();
  assert.deepEqual(await read(), [240, 0, 480, 640]);
  const drag = async (from, to) => {
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    const move = ([x, y]) =>
      page.mouse.move(box.x + box.width * x, box.y + box.height * y, { steps: 5 });
    await move(from);
    await page.mouse.down();
    await move(to);
    await page.mouse.up();
  };
  await drag([0.5, 0.5], [0.625, 0.5]);
  const moved = await read();
  assert(Math.abs(moved[0] - 360) <= 2);
  assert.deepEqual(moved.slice(1), [0, 480, 640]);
  await drag([0.87, 0.99], [0.745, 0.74]);
  const shrunk = await read();
  assert(shrunk[2] < 400 && shrunk[2] > 330);
  assert(Math.abs(shrunk[2] - shrunk[3] * 0.75) <= 1);
  assert.deepEqual(shrunk.slice(0, 2), moved.slice(0, 2));
  await el('crop-undo').click();
  assert.deepEqual(await read(), moved);
  await el('crop-redo').click();
  assert.deepEqual(await read(), shrunk);
  await canvas.press('Shift+ArrowDown');
  assert.equal((await read())[1], 10);
  await canvas.press('Control+z');
  assert.deepEqual(await read(), shrunk);
  await el('crop-right').click();
  assert.equal(await page.locator('[data-aspect][aria-pressed=true]').innerText(), '4:3');
  await el('crop-left').click();
  assert.deepEqual(await read(), shrunk);
  await el('crop-grid').click();
  assert.equal(await el('crop-grid').getAttribute('aria-pressed'), 'false');
  await el('crop-reset').click();
  await page.setViewportSize({ width: 320, height: 830 });
  await ratio.click();
  await fit();
  if (chrome) {
    await canvas.scrollIntoViewIfNeeded();
    const rect = await canvas.boundingBox();
    const session = await page.context().newCDPSession(page);
    for (const [type, x] of [
      ['touchStart', 0.5],
      ['touchMove', 0.55],
      ['touchMove', 0.6],
      ['touchEnd', 0.6],
    ]) {
      await session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints:
          type === 'touchEnd' ? [] : [{ x: rect.x + rect.width * x, y: rect.y + rect.height / 2 }],
      });
    }
    await session.detach();
    const touched = await read();
    assert(Math.abs(touched[0] - 336) < 5);
    assert.equal(touched[2], 480);
  }
  await el('crop-angle').fill('18');
  await el('crop-trim').click();
  const [, , width, height] = await read();
  assert(width < 480 && Math.abs(width - height * 0.75) <= 1);
  await fit();
  await accessibility();
  await el('crop-go').click();
  await el('quick-download').waitFor();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    el('quick-download').click(),
  ]);
  const values = await page.evaluate(
    async (data) => {
      const img = await globalThis.createImageBitmap(
        new globalThis.Blob([new Uint8Array(data)], { type: 'image/jpeg' }),
      );
      const c = globalThis.document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const white = (x, y) => Math.min(...ctx.getImageData(x, y, 1, 1).data) > 245;
      const result = [
        c.width,
        c.height,
        white(1, 1),
        white(c.width - 2, 1),
        white(1, c.height - 2),
        white(c.width - 2, c.height - 2),
      ];
      img.close();
      return result;
    },
    Array.from(readFileSync(await download.path())),
  );
  assert.deepEqual(values, [width, height, false, false, false, false]);
  await el('show-original').click();
  await el('crop-undo').click();
  assert(await el('image-download').isHidden());
  await el('clear').click();
  assert(await canvas.isHidden());
  await el('image-sample').click();
  await canvas.waitFor();
  assert.deepEqual(await read(), [0, 0, 960, 640]);
  assert(await el('crop-undo').isDisabled());
  console.log(
    'Crop sample, handles, move, ratios, keyboard, undo, reset and trimmed JPEG corners passed.',
    width,
    height,
  );
  await page.goto(origin);
}
export async function cropChecks(page) {
  const el = (id) => page.locator('#' + id);
  await page.locator('[data-id="T03"] .details').click();
  const data = await page.evaluate(() => {
    const canvas = globalThis.document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 400;
    const ctx = canvas.getContext('2d');
    ['red', 'lime', 'blue', 'yellow', 'cyan', 'magenta'].forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.fillRect((i % 3) * 200, i >= 3 ? 200 : 0, 200, 200);
      ctx.fillStyle = 'black';
      ctx.font = 'bold 42px sans-serif';
      ctx.fillText(String(i + 1), (i % 3) * 200 + 90, i >= 3 ? 315 : 115);
    });
    return canvas.toDataURL().split(',')[1];
  });
  await el('picker').setInputFiles({
    name: 'grid.png',
    mimeType: 'image/png',
    buffer: Buffer.from(data, 'base64'),
  });
  const area = el('crop-canvas');
  await area.waitFor();
  const slider = el('crop-angle');
  await page.setViewportSize({ width: 390, height: 880 });
  await slider.scrollIntoViewIfNeeded();
  const track = await slider.boundingBox();
  const move = (fraction) =>
    page.mouse.move(track.x + track.width * fraction, track.y + track.height / 2, { steps: 5 });
  await move(0.5);
  await page.mouse.down();
  await move(0.25);
  assert(Number(await slider.inputValue()) < 0);
  await move(0.75);
  await page.mouse.up();
  assert(Number(await slider.inputValue()) > 0);
  await slider.fill('45');
  await page.screenshot({ path: 'test-results/angle.png' });
  await el('compress-button').click();
  await el('image-download').waitFor();
  assert.equal(await el('result-dimensions').innerText(), '708 × 708 px');
  await slider.press('ArrowLeft');
  assert.equal(await slider.inputValue(), '44.9');
  assert(await el('image-download').isHidden());
  await el('crop-reset').click();
  assert.equal(await slider.inputValue(), '0');
  for (const width of [320, 390, 1320]) {
    await page.setViewportSize({ width, height: 960 });
    assert(
      await page.evaluate(
        () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth,
      ),
      'overflow ' + width,
    );
  }
  await area.scrollIntoViewIfNeeded();
  const box = await area.boundingBox();
  await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.1);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.8, { steps: 4 });
  await page.mouse.up();
  assert(Math.abs(Number(await el('crop-width-px').inputValue()) - 360) < 4);
  await el('crop-reset').click();
  await el('crop-right').click();
  assert.equal(await el('crop-height-px').inputValue(), '600');
  await el('crop-height-px').fill('400');
  await page.screenshot({ path: 'test-results/crop.png', fullPage: true });
  await el('compress-button').click();
  const link = el('image-download');
  await link.waitFor();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    link.click({ noWaitAfter: true }),
  ]);
  const result = await page.evaluate(
    async (bytes) => {
      const img = await globalThis.createImageBitmap(
        new globalThis.Blob([new globalThis.Uint8Array(bytes)], { type: 'image/jpeg' }),
      );
      const c = globalThis.document.createElement('canvas');
      c.width = c.height = 400;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const pixel = (x, y) =>
        Array.from(ctx.getImageData(x, y, 1, 1).data)
          .slice(0, 3)
          .map((v) => Number(v > 128))
          .join('');
      return [
        img.width,
        img.height,
        pixel(30, 30),
        pixel(370, 30),
        pixel(30, 370),
        pixel(370, 370),
      ];
    },
    Array.from(readFileSync(await file.path())),
  );
  assert.deepEqual(result, [400, 400, '110', '100', '011', '010']);
  await el('crop-left').click();
  assert(await link.isHidden());
  assert.equal(await el('crop-width-px').inputValue(), '400');
  await el('compress-button').click();
  await el('send-crop').click();
  await el('photo').waitFor();
  assert.match(page.url(), /\/tools\/image-resizer\/$/);
  assert.equal(await el('resize-width').inputValue(), '400');
  await el('undo-resize').click();
  await area.waitFor();
  assert.equal(await el('crop-width-px').inputValue(), '600');
  await el('clear').click();
  await page.locator('.brand').click();
  console.log('Crop drag, rotation, corner colours, export, handoff and restore passed.');
}
