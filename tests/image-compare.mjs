import assert from 'node:assert/strict';
import console from 'node:console';
import { readFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';

export async function resizeToFitChecks(page, origin, fit, accessibility) {
  await page.goto(origin + '/tools/image-compressor/');
  const el = (id) => page.locator('#' + id);
  await page.setViewportSize({ width: 1240, height: 720 });
  // A line drawing with fine print at the reported map dimensions.
  const png = await page.evaluate(() => {
    const canvas = globalThis.document.createElement('canvas');
    canvas.width = 2400;
    canvas.height = 1695;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 2400, 1695);
    ctx.font = '26px sans-serif';
    ctx.lineWidth = 5;
    for (let i = 0; i < 26; i++) {
      ctx.strokeStyle = ctx.fillStyle = ['#085395', '#15765e', '#c55925'][i % 3];
      ctx.beginPath();
      ctx.moveTo(0, i * 62);
      ctx.bezierCurveTo(640, i * 55 - 180, 1550, i * 68 + 190, 2400, i * 60);
      ctx.stroke();
      ctx.fillText('Map ' + i, 180 + i * 72, 60 + i * 62);
    }
    return canvas.toDataURL().split(',')[1];
  });
  await el('picker').setInputFiles({
    name: 'map.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png, 'base64'),
  });
  await el('photo').waitFor();
  const offer = el('fit-smaller'),
    submit = el('compress-button'),
    link = el('image-download');
  const request = async () => {
    await submit.click();
    await offer.waitFor({ timeout: 20000 });
    assert.equal(await offer.innerText(), 'Resize to fit 20 KB');
    assert(await link.isHidden());
  };
  await request();
  await fit();
  await accessibility();
  await el('limit').fill('19');
  assert(await offer.isHidden());
  await el('limit').fill('20');
  await request();
  await page.evaluate(() => {
    globalThis.document.querySelector('#fit-smaller').click();
    globalThis.document.querySelector('#cancel-image').click();
  });
  assert(await link.isHidden());
  assert.match(await el('result').innerText(), /cancelled/);
  await request();
  await offer.click();
  await link.waitFor({ timeout: 30000 });
  assert(await el('wipe').isVisible());
  assert(await offer.isHidden());
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    link.click({ noWaitAfter: true }),
  ]);
  const bytes = readFileSync(await download.path());
  assert(bytes.length <= 20000 && bytes.readUInt16BE(0) === 0xffd8);
  const [w, h] = await page.evaluate(async (data) => {
    const image = await globalThis.createImageBitmap(
      new globalThis.Blob([Uint8Array.from(data)], { type: 'image/jpeg' }),
    );
    const size = [image.width, image.height];
    image.close();
    return size;
  }, Array.from(bytes));
  assert(w < 2400 && w >= 64 && h === Math.round((w * 1695) / 2400));
  assert.equal(await el('result-dimensions').innerText(), '2400 × 1695 → ' + w + ' × ' + h + ' px');
  console.log('Map 2400 × 1695 →', w, '×', h, bytes.length, 'bytes');
  await page.setViewportSize({ width: 320, height: 800 });
  await fit();
  await el('show-original').click();
  assert.match(await el('dimensions').innerText(), /2400 × 1695/);
  await page.locator('[data-cap="200"]').click();
  await link.waitFor({ timeout: 20000 });
  assert.equal(await el('compressed-photo').evaluate((img) => img.naturalWidth), 2400);
  await el('clear').click();
  assert(await offer.isHidden());
  assert(await link.isHidden());
  const original = el('save-original');
  await el('picker').setInputFiles({
    name: 'already-fits.jpg',
    mimeType: 'image/jpeg',
    buffer: bytes,
  });
  await original.waitFor();
  assert.equal(await submit.innerText(), 'Compress anyway');
  await fit();
  await accessibility();
  const [copy] = await Promise.all([
    page.waitForEvent('download'),
    original.click({ noWaitAfter: true }),
  ]);
  assert(readFileSync(await copy.path()).equals(bytes));
  await el('encoding').locator('summary').click();
  await el('image-format').selectOption('image/webp');
  assert(await original.isHidden());
  assert.equal(await original.getAttribute('href'), null);
  await el('image-format').selectOption('image/jpeg');
  await el('limit').fill('1');
  assert(await original.isHidden());
  await el('limit').fill('20');
  assert(await original.isVisible());
  await el('clear').click();
  assert.equal(await original.getAttribute('href'), null);
  console.log('Byte-identical JPEG download, format, limit and reset passed.');
  await page.goto(origin);
}
export async function compareChecks(page, origin, fit, accessibility, chrome = false) {
  const el = (id) => page.locator('#' + id);
  const click = (id) => el(id).click();
  await page.setViewportSize({ width: 1340, height: 920 });
  await page.goto(origin + '/tools/image-compressor/');
  await click('image-sample');
  const slider = el('wipe-range');
  const original = el('source').locator('strong');
  const link = el('image-download');
  const sizes = [];
  for (const kb of [20, 50, 100, 200]) {
    const option = page.locator('[data-cap="' + kb + '"]');
    if (kb !== 20) await option.click();
    await link.waitFor({ timeout: 30000 });
    assert.equal(await el('limit').inputValue(), String(kb));
    assert.equal(await option.getAttribute('aria-pressed'), 'true');
    assert(await el('wipe').isVisible());
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      link.click({ noWaitAfter: true }),
    ]);
    const data = readFileSync(await dl.path());
    assert.equal(data.readUInt16BE(0), 0xffd8);
    assert(data.length > 0 && data.length <= kb * 1000);
    assert.equal(await el('output-size').textContent(), ' → Result ' + data.length / 1000 + ' KB');
    assert.deepEqual(
      await el('compressed-photo').evaluate((img) => [img.naturalWidth, img.naturalHeight]),
      [960, 640],
    );
    sizes.push(data.length);
  }
  console.log(
    'Sample PNG',
    await original.textContent(),
    'JPEG results for 20/50/100/200 KB',
    sizes,
  );
  await click('show-original');
  assert(await el('wipe').isHidden());
  await click('show-output');
  assert(await el('photo').isHidden());
  await click('show-split');
  await slider.press('Home');
  assert.equal(await slider.inputValue(), '0');
  await slider.press('End');
  assert.equal(await slider.inputValue(), '100');
  await el('wipe').scrollIntoViewIfNeeded();
  const rect = await el('wipe').boundingBox();
  const drag = async (x, d) => {
    await page.mouse.move(rect.x + x * rect.width, rect.y + rect.height / 2);
    await page.mouse.down();
    await page.mouse.move(rect.x + (x + d) * rect.width, rect.y + rect.height / 2, { steps: 6 });
    await page.mouse.up();
  };
  await drag(0.3, 0.3);
  assert.equal(await slider.inputValue(), '60');
  await page.locator('[data-magnify="4"]').click();
  await drag(0.2, 0.16);
  const transform = async () =>
    el('photo').evaluate((img) => globalThis.getComputedStyle(img).transform);
  const before = await transform();
  assert.match(before, /^matrix\(4,/);
  assert.equal(await slider.inputValue(), '60');
  await slider.press('Shift+ArrowLeft');
  assert.notEqual(await transform(), before);
  assert.equal(
    await transform(),
    await el('compressed-photo').evaluate((img) => globalThis.getComputedStyle(img).transform),
  );
  await page.locator('[data-magnify="1"]').click();
  await page.setViewportSize({ width: 320, height: 820 });
  await fit();
  await accessibility();
  if (chrome) {
    await el('wipe').scrollIntoViewIfNeeded();
    const box = await el('wipe').boundingBox();
    const session = await page.context().newCDPSession(page);
    for (const [type, x] of [
      ['touchStart', 0.6],
      ['touchMove', 0.45],
      ['touchMove', 0.25],
      ['touchEnd', 0.25],
    ]) {
      await session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints:
          type === 'touchEnd' ? [] : [{ x: box.x + box.width * x, y: box.y + box.height * 0.5 }],
      });
    }
    await session.detach();
    assert(Math.abs(Number(await slider.inputValue()) - 25) < 2);
  }
  const [mobile] = await Promise.all([page.waitForEvent('download'), click('quick-download')]);
  assert.equal(readFileSync(await mobile.path()).length, sizes.at(-1));
  await el('limit').fill('15');
  assert(await el('wipe').isHidden());
  assert(await el('quick-download').isHidden());
  await click('clear');
  assert.equal(await el('photo').getAttribute('src'), null);
  assert.equal(await el('compressed-photo').getAttribute('src'), null);
  await page.goto(origin);
  console.log('Compare, zoom, pan, size presets, reset and downloaded files passed.');
}
