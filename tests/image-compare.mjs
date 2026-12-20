import assert from 'node:assert/strict';
import console from 'node:console';
import { readFileSync } from 'node:fs';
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
