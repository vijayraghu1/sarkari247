import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import console from 'node:console';
import { formats } from './formats.mjs';
export async function compressorChecks(page) {
  const click = (id) => page.locator('#' + id).click();
  const fit = async () =>
    assert(
      await page.evaluate(
        () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth,
      ),
    );
  await page.setViewportSize({ width: 1320, height: 920 });
  await page.locator('[data-id="T01"] .details').click();
  await page.getByRole('heading', { level: 1, name: 'Image Compressor' }).waitFor();
  const png = await page.evaluate(() => {
    const canvas = globalThis.document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 480;
    const c = canvas.getContext('2d');
    const g = c.createLinearGradient(0, 0, 0, 480);
    g.addColorStop(0, '#3d86ec');
    g.addColorStop(0.57, '#ffd3a0');
    g.addColorStop(0.58, '#489fc2');
    g.addColorStop(1, '#104579');
    c.fillStyle = g;
    c.fillRect(0, 0, 720, 480);
    c.fillStyle = '#fffaac';
    c.beginPath();
    c.arc(425, 172, 54, 0, Math.PI * 2);
    c.fill();
    let seed = 32;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let n = 0; n < 4; n++) {
      c.fillStyle = ['#9692c4', '#626ca1', '#3a5585', '#20375c'][n];
      c.beginPath();
      c.moveTo(0, 280 + n * 8);
      for (let x = 0; x <= 720; x += 4)
        c.lineTo(
          x,
          120 +
            36 * n +
            Math.sin(x / 66 + n * 0.42) * 32 +
            Math.sin(x / 157) * 35 +
            Math.min(x, 720 - x) * 0.13 +
            random() * 7,
        );
      c.lineTo(720, 280 + n * 8);
      c.fill();
    }
    for (let i = 0; i < 1300; i++) {
      const y = random() * 175;
      c.fillStyle = i % 2 === 0 ? '#bee8ff48' : '#03417940';
      c.fillRect(random() * 720, 305 + y, random() * 36, random() * 2);
      if (i % 12 === 0) {
        c.fillStyle = '#ffc17a77';
        c.fillRect(420 + (random() - 0.5) * (80 + y * 0.65), 305 + y, random() * 30, 2);
      }
    }
    return canvas.toDataURL().split(',')[1];
  });
  const load = async (name, type, buffer) =>
    page.locator('#picker').setInputFiles({ name, mimeType: type, buffer });
  const source = Buffer.from(png, 'base64');
  await load('local-only-test.png', 'image/png', source);
  await page.locator('#photo').waitFor();
  const link = page.locator('#image-download');
  const start = Date.now();
  await click('compress-button');
  await link.waitFor({ timeout: 12000 });
  console.log('PNG to JPEG, 720×480, wall ms', Date.now() - start);
  await page.screenshot({ path: 'test-results/compressor-desktop.png', fullPage: true });
  await click('show-original');
  assert(await page.locator('#photo').isVisible());
  await click('show-output');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    link.click({ noWaitAfter: true }),
  ]);
  const bytes = readFileSync(await download.path());
  assert.equal(download.suggestedFilename(), 'compressed.jpg');
  assert(bytes.length <= 20000 && bytes.length < source.length);
  assert.equal(await page.locator('#source strong').textContent(), source.length / 1000 + ' KB');
  assert.equal(
    await page.locator('#output-size').textContent(),
    ' → Result ' + bytes.length / 1000 + ' KB',
  );
  assert.equal(bytes.readUInt16BE(0), 0xffd8);
  assert.deepEqual(
    await page.evaluate(async (data) => {
      const image = await globalThis.createImageBitmap(
        new globalThis.Blob([new Uint8Array(data)], { type: 'image/jpeg' }),
      );
      const size = [image.width, image.height];
      image.close();
      return size;
    }, Array.from(bytes)),
    [720, 480],
  );
  console.log('Verified downloaded bytes', bytes.length, 'original', source.length);
  await page.setViewportSize({ width: 390, height: 1100 });
  await fit();
  await page.screenshot({ path: 'test-results/compressor-mobile.png' });
  await page.locator('#limit').fill('0.001');
  assert(await link.isHidden());
  await click('compress-button');
  await page.getByText(/couldn’t meet/).waitFor();
  assert(await link.isHidden());
  await page.locator('#limit').fill('20');
  await page.evaluate(() => {
    globalThis.document.querySelector('#compress-button').click();
    globalThis.document.querySelector('#cancel-image').click();
  });
  await page.getByText(/Compression cancelled/).waitFor();
  assert(await link.isHidden());
  await load('second.jpg', 'image/jpeg', bytes);
  await page.locator('#photo').waitFor();
  await page.locator('#encoding summary').click();
  await page.locator('#image-format').selectOption('image/webp');
  await page.locator('#quality').fill('65');
  // Headless Firefox on Windows doesn't report a WebP download event.
  // Capture the actual linked Blob there and test its bytes and re-import.
  const firefox = page.context().browser().browserType().name() === 'firefox';
  if (firefox)
    await page.evaluate(() => {
      const create = globalThis.URL.createObjectURL;
      globalThis.URL.createObjectURL = function (blob) {
        const url = create.call(this, blob);
        if (blob.type === 'image/webp') {
          globalThis.webpOutput = { url, blob };
          globalThis.URL.createObjectURL = create;
        }
        return url;
      };
    });
  await click('compress-button');
  await page.locator('#image-download:visible, #result[data-error=true]').first().waitFor();
  if (await link.isVisible()) {
    assert.equal(await link.getAttribute('download'), 'compressed.webp');
    await page.locator('#webp-help').waitFor();
    let webpBytes;
    if (firefox) {
      webpBytes = Buffer.from(
        await link.evaluate(async (a) => {
          const { url, blob } = globalThis.webpOutput;
          if (a.href !== url || globalThis.document.querySelector('#compressed-photo').src !== url)
            throw new Error('Unexpected WebP URL');
          delete globalThis.webpOutput;
          return Array.from(new globalThis.Uint8Array(await blob.arrayBuffer()));
        }),
      );
    } else {
      const [webp] = await Promise.all([
        page.waitForEvent('download'),
        link.click({ noWaitAfter: true }),
      ]);
      webpBytes = readFileSync(await webp.path());
    }
    assert.equal(webpBytes.toString('ascii', 8, 12), 'WEBP');
    assert(webpBytes.length <= 20000);
    await load('third.webp', 'image/webp', webpBytes);
    await page.locator('#photo').waitFor();
    console.log(
      firefox ? 'Verified linked WebP Blob' : 'Verified downloaded WebP',
      webpBytes.length,
    );
  } else assert.match(await page.locator('#result').innerText(), /cannot encode/);
  // Synthetic EXIF orientation 6 turns a landscape frame into a portrait.
  const exif = Buffer.from(
    'ffe100224578696600004d4d002a00000008000101120003000000010006000000000000',
    'hex',
  );
  await load(
    'portrait.jpg',
    'image/jpeg',
    Buffer.concat([bytes.subarray(0, 2), exif, bytes.subarray(2)]),
  );
  await page.locator('#photo').waitFor();
  await page.locator('#image-format').selectOption('image/jpeg');
  await page.locator('#limit').fill('60');
  await click('compress-button');
  await link.waitFor();
  assert.deepEqual(
    await page
      .locator('#compressed-photo')
      .evaluate((img) => [img.naturalWidth, img.naturalHeight]),
    [480, 720],
  );
  await load('renamed.jpg', 'image/jpeg', source);
  await page.locator('#photo').waitFor();
  await click('compress-button');
  await link.waitFor();
  await load(
    'padded scan.jpg',
    'image/jpeg',
    Buffer.concat([bytes, Buffer.alloc(50298 - bytes.length)]),
  );
  await page.locator('#photo').waitFor();
  assert.equal(await page.locator('#source strong').textContent(), '50.298 KB');
  await click('compress-button');
  await link.waitFor();
  await load('bad.jpg', 'image/jpeg', Buffer.from('<svg onload="alert(1)"></svg>'));
  await page.getByText(/correct extension/).waitFor();
  assert(await link.isHidden());
  await click('clear');
  assert.equal(await page.locator('#compressed-photo').getAttribute('src'), null);
  await formats(page);
  await page.locator('.brand').click();
}
