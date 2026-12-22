import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { ocrChecks } from './pdf-ocr.mjs';
import { chromium } from 'playwright';
import { URL } from 'node:url';
import console from 'node:console';
const headers = Object.fromEntries(
  readFileSync('dist/_headers', 'utf8')
    .split(/\r?\n\r?\n/)[0]
    .split(/\r?\n/)
    .slice(1)
    .map((line) => {
      const at = line.indexOf(':');
      return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
    }),
);
const assets = new Set(
  readdirSync('dist', { recursive: true }).map((file) => file.replaceAll('\\', '/')),
);
const types = {
  js: 'text/javascript',
  css: 'text/css',
  html: 'text/html',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
  webmanifest: 'application/manifest+json',
};
const server = createServer((req, res) => {
  const file = req.url === '/' ? 'index.html' : req.url.slice(1);
  if (!assets.has(file) || !types[file.split('.').at(-1)]) return res.writeHead(404).end();
  res.writeHead(200, { ...headers, 'Content-Type': types[file.split('.').at(-1)] });
  res.end(readFileSync('dist/' + file));
});
const browser = await chromium.launch({ channel: 'chrome' });
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  for (const full of [false, true]) {
    const context = await browser.newContext();
    await context.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror', (e) => console.log(e.message));
    await page.goto(origin);
    await page.locator('#support summary').click();
    if (full) await page.locator('#offline-documents').check();
    await page.locator('#offline').click();
    await page
      .locator('#offline-status')
      .filter({ hasText: /Ready|unavailable/ })
      .waitFor({ timeout: 45000 });
    assert.match(await page.locator('#offline-status').innerText(), /Ready/);
    await page.evaluate(() => globalThis.navigator.serviceWorker.ready.then(() => true));
    await page.reload();
    await context.setOffline(true);
    if (!full) {
      await page.goto(origin + '/tools/image-compressor/');
      await page.locator('#image-sample').click();
      await page.locator('#wipe').waitFor();
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.locator('#image-download').click({ noWaitAfter: true }),
      ]);
      const bytes = readFileSync(await download.path());
      assert.equal(bytes.readUInt16BE(0), 0xffd8);
      assert(bytes.length <= 20_000);
      console.log('Offline sample compression and JPEG download passed.');
      await page.goto(origin + '/tools/image-resizer/');
      await page.locator('#image-sample').click();
      await page.locator('#frame-size').selectOption('35x45mm');
      await page.locator('#apply-frame').click();
      await page.locator('#image-download').waitFor();
      assert.equal(await page.locator('#result-dimensions').innerText(), '413 × 531 px');
      console.log('Offline frame preview and print resize passed.');
      await page.goto(origin + '/tools/image-cropper-rotator/');
      await page.locator('#image-sample').click();
      await page.locator('#crop-canvas').waitFor();
      await page.locator('[data-aspect="0.75"]').click();
      await page.locator('#crop-go').click();
      await page.locator('#image-download').waitFor();
      assert.equal(await page.locator('#result-dimensions').innerText(), '480 × 640 px');
      console.log('Offline crop and locked ratio passed.');
      await page.goto(origin + '/tools/image-format-converter/');
      await page.locator('#image-sample').click();
      await page.locator('#compare-formats').click();
      await page.locator('[data-output="image/png"]').click();
      await page.locator('#image-download').waitFor();
      assert.equal(await page.locator('#image-download').getAttribute('download'), 'converted.png');
      console.log('Offline format comparison and conversion passed.');
      await page.goto(origin + '/tools/images-to-pdf/');
      await page.locator('#pdf-sample').click();
      await page.locator('#pdf-create').click();
      await page.locator('#pdf-download').waitFor();
      assert.match(await page.locator('#pdf-status').innerText(), /1 page/);
      console.log('Offline photo sheet creation passed.');
      await page.goto(origin + '/tools/document-requirement-checker/');
      await page.locator('#image-sample').click();
      await page.locator('#photo').waitFor();
      await page.locator('#check-example').selectOption('photo');
      await page.locator('#check-report').filter({ hasText: 'KB over' }).waitFor();
      console.log('Offline requirement report passed.');
    }
    await page.goto(origin + '/tools/word-character-counter/');
    await page.locator('#offline-notice').waitFor();
    await page.locator('#draft').fill('one two three');
    await page.locator('.metrics td').filter({ hasText: /^13$/ }).first().waitFor();
    assert.equal(await page.locator('.metrics td').first().innerText(), '3');
    await page.goto(origin);
    await page.locator('#search').fill('pdf jodo');
    assert.equal(await page.locator('.card:visible').getAttribute('data-id'), 'T05');
    if (full) {
      await page.goto(origin + '/tools/merge-pdf/');
      await page.locator('#pages-sample').click();
      await page.locator('#pages-plan').click();
      await page.locator('#merge-order').selectOption('backs');
      await page.locator('#merge-apply').click();
      await page.locator('#pages-run').click();
      await page.locator('#pages-download').waitFor();
      assert.match(await page.locator('#pages-status').innerText(), /6 pages/);
      console.log('Offline duplex merge passed.');
      await page.goto(origin + '/tools/split-extract-pdf/');
      await page.locator('#pages-sample').click();
      await page.locator('#pages-grid li').nth(6).waitFor();
      await page.locator('[name=split-mode][value=fixed]').check();
      await page.locator('#split-step').fill('3');
      await page.locator('#pages-run').click();
      await page.locator('#pages-download').waitFor();
      assert.match(await page.locator('#pages-download').getAttribute('download'), /\.zip$/);
      console.log('Offline split passed.');
      await page.goto(origin + '/tools/pdf-page-organizer/');
      await page.locator('#pages-sample').click();
      await page.locator('#org-odd').click();
      await page.locator('#org-keep').click();
      assert.equal(await page.locator('#pages-grid li').count(), 3);
      await page.locator('#pages-run').click();
      await page.locator('#pages-download').waitFor();
      console.log('Offline organizer passed.');
      await page.goto(origin + '/tools/compress-pdf/');
      await page.locator('#pages-sample').click();
      await page.locator('#pages-run').click();
      await page.locator('#pages-download').waitFor({ timeout: 45000 });
      assert.match(await page.locator('#pdf-method').innerText(), /1 of 2 pages/);
      console.log('Offline mixed compression passed.');
      await page.goto(origin + '/tools/pdf-to-images/');
      await page.locator('#pages-sample').click();
      await page.locator('#pages-grid li').nth(1).waitFor();
      await page.locator('#split-even').click();
      await page.locator('#pages-run').click();
      await page.locator('#pages-download').waitFor({ timeout: 45000 });
      assert.match(await page.locator('#export-index').textContent(), /Page 2/);
      console.log('Offline image export passed.');
      await page.goto(origin + '/tools/pdf-editor/');
      await page.locator('#pages-sample').click();
      await page.locator('#ink-content').click();
      await page
        .locator('#object-list')
        .filter({ hasText: 'Field notes' })
        .waitFor({ timeout: 45000 });
      await page.locator('#object-query').fill('Field notes');
      await page.locator('#object-text').fill('हिन्दी परीक्षा');
      await page.locator('#object-apply').click();
      await page
        .locator('#object-list')
        .filter({ hasText: 'हिन्दी परीक्षा' })
        .waitFor({ timeout: 45000 });
      await page.locator('#object-done').click();
      await page.locator('#pages-run').click();
      await page.locator('#pages-download').waitFor({ timeout: 45000 });
      console.log('Offline Hindi PDF editing and export passed.');
      await page.goto(origin + '/tools/pdf-cleaner/');
      await page.locator('#clean-sample').click();
      await page.locator('#clean-run').click();
      await page.locator('#clean-download').waitFor({ timeout: 45000 });
      assert.equal(await page.locator('#clean-after-links').textContent(), '0');
      console.log('Offline PDF Cleaner passed.');
      await ocrChecks(
        page,
        origin,
        async () => {},
        async () => {},
      );
      assert.match(await page.locator('#offline-notice').innerText(), /OCR, text/);
    }
    await context.close();
  }
  console.log('Opt-in install, offline direct entry, local text worker and search passed.');
} finally {
  server.close();
  await browser.close();
}
