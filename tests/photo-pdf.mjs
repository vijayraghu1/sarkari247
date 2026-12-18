import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import console from 'node:console';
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
  await page.locator('#pages-preview').click();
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
