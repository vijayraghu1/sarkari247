import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import console from 'node:console';
import { PDFDocument } from 'pdf-lib';

export async function sheetChecks(page, origin, fit, accessibility) {
  const el = (id) => page.locator('#pdf-' + id);
  const press = (name) => page.getByRole('button', { name, exact: true }).click();
  await page.setViewportSize({ width: 1320, height: 930 });
  await page.goto(origin + '/tools/images-to-pdf/');
  await el('sample').click();
  await el('pages').locator('li').nth(1).waitFor();
  assert.equal(await el('position').textContent(), 'Page 1 of 1');
  await el('count').selectOption('1');
  await el('next').click();
  assert.equal(await el('position').textContent(), 'Page 2 of 2');
  await el('prev').click();
  await el('sort').click();
  const first = el('pages').locator('bdi').first();
  assert.match(await first.textContent(), /colour-study/);
  await el('reverse').click();
  assert.match(await first.textContent(), /landscape/);
  await el('undo').click();
  assert.match(await first.textContent(), /colour-study/);
  await press('Remove page 1');
  await el('undo').click();
  assert.equal(await el('pages').locator('li').count(), 2);
  await el('count').selectOption('2');
  await el('paper').selectOption('a5');
  await el('direction').selectOption('landscape');
  await press('Rotate image 1');
  for (let i = 0; i < 3; i++) await press('Rotate image 2');
  await el('fit').selectOption('cover');
  await fit();
  await page.setViewportSize({ width: 320, height: 870 });
  await fit();
  assert((await el('drop').boundingBox()).height < 110);
  await accessibility();
  const pixels = async (locator) =>
    locator.evaluate(async (source) => {
      if (source.decode) await source.decode();
      const c = globalThis.document.createElement('canvas');
      c.width = 256;
      c.height = 192;
      const ctx = c.getContext('2d');
      ctx.drawImage(source, 0, 0, c.width, c.height);
      // Compare regional colour averages across the high-res sheet and the small organizer thumbnail.
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      const colors = new Array(32 * 24 * 3).fill(0);
      for (let y = 0; y < c.height; y++)
        for (let x = 0; x < c.width; x++) {
          const block = Math.floor(y / 8) * 32 + Math.floor(x / 8);
          for (let k = 0; k < 3; k++) colors[3 * block + k] += data[(y * c.width + x) * 4 + k] / 64;
        }
      return colors;
    });
  const expected = await pixels(el('sheet'));
  await el('create').click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    el('download').click({ noWaitAfter: true }),
  ]);
  const bytes = readFileSync(await download.path());
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), 1);
  assert.deepEqual(pdf.getPage(0).getSize(), { width: 595.276, height: 419.528 });
  assert(!bytes.includes('colour-study'));
  await el('organize').click();
  const actual = await pixels(page.locator('#pages-grid img').first());
  const difference =
    expected.reduce((sum, v, i) => sum + Math.abs(v - actual[i]), 0) / expected.length;
  assert(difference < 12, 'Mean preview difference ' + difference);
  await page.locator('#pages-clear').click();
  await page.locator('#pages-desk a[href="/tools/images-to-pdf/"]').click();
  await el('count').selectOption('4');
  assert(await el('download').isHidden());
  await el('clear').click();
  assert(await el('tools').isHidden());
  assert.equal(await el('count').inputValue(), '1');
  await page.goto(origin);
  console.log(
    'Photo sheets, order, rotations, undo, A5 download and rendered PDF passed. Mean pixel difference',
    difference,
  );
}

export async function pdfChecks(page) {
  const el = (id) => page.locator('#pdf-' + id);
  await page.locator('[data-id="T07"] .details').click();
  assert.match(page.url(), /\/tools\/images-to-pdf\/$/);
  const images = await page.evaluate(() =>
    [true, false].map((wide) => {
      const c = globalThis.document.createElement('canvas');
      c.width = wide ? 720 : 400;
      c.height = wide ? 400 : 720;
      const ctx = c.getContext('2d');
      ctx.fillStyle = wide ? '#165cc9' : '#138065';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.strokeStyle = 'white';
      ctx.lineWidth = 4;
      ctx.strokeRect(12, 12, c.width - 24, c.height - 24);
      ctx.beginPath();
      ctx.arc(c.width / 2, c.height / 2, 120, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'white';
      ctx.font = 'bold 35px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(wide ? 'Landscape' : 'Portrait', c.width / 2, c.height / 2 + 10);
      return c.toDataURL().split(',')[1];
    }),
  );
  await el('picker').setInputFiles(
    images.map((data, i) => ({
      name: 'sample-' + i + '.png',
      mimeType: 'image/png',
      buffer: Buffer.from(data, 'base64'),
    })),
  );
  await page.getByRole('button', { name: 'Move up page 2' }).click();
  assert.match(await el('pages').locator('li').first().textContent(), /sample-1/);
  await el('create').click();
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    el('download').click({ noWaitAfter: true }),
  ]);
  const engine = page.context().browser().browserType().name();
  await dl.saveAs('test-results/photos-' + engine + '.pdf');
  const raw = readFileSync(await dl.path()).toString('latin1');
  assert.match(raw, /^%PDF-1.4/);
  assert.match(raw, /\/Count 2/);
  assert(!raw.includes('sample-'));
  assert(raw.indexOf('595.2760 841.8900') < raw.indexOf('841.8900 595.2760'));
  for (const width of [1320, 390, 320]) {
    await page.setViewportSize({ width, height: 960 });
    assert(
      await page.evaluate(
        () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth,
      ),
      'overflow ' + width,
    );
    if (width !== 320)
      await page.screenshot({ path: 'test-results/pdf-' + width + '.png', fullPage: true });
  }
  await el('organize').click();
  await page.locator('#pages-grid li').nth(1).waitFor();
  await page.locator('#pages-grid img').nth(1).waitFor();
  await page.locator('#pages-clear').click();
  await page.locator('#pages-desk a[href="/tools/images-to-pdf/"]').click();
  await el('margin').selectOption('0');
  assert(await el('download').isHidden());
  await page.getByRole('button', { name: 'Remove page 1' }).click();
  assert.equal(await el('pages').locator('li').count(), 1);
  await el('clear').click();
  assert(await el('create').isDisabled());
  await page.locator('.brand').click();
  console.log('Image PDF ordering, export, layout, removal and reset passed.');
}
