import assert from 'node:assert/strict';
import console from 'node:console';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';

export async function compressionChecks(page, origin, fit, accessibility, save = false) {
  const el = (id) => page.locator('#' + id);
  const click = (id) => el(id).click();
  const preset = (index) => el('pdf-limits').locator('button').nth(index);
  const target = el('pages-target');
  const status = el('pages-status');
  async function download() {
    await click('pages-run');
    const link = el('pages-download');
    await link.waitFor({ timeout: 45000 });
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      link.click({ noWaitAfter: true }),
    ]);
    const bytes = readFileSync(await file.path());
    const pdf = await PDFDocument.load(bytes);
    assert.equal(pdf.getPageCount(), 2);
    return { bytes, file, pdf };
  }
  await page.setViewportSize({ width: 1320, height: 960 });
  await page.goto(origin + '/tools/compress-pdf/');
  await click('pages-sample');
  await el('pages-grid').locator('li').nth(1).waitFor({ timeout: 30000 });
  assert(await el('pages-protect').isChecked());
  await preset(1).click();
  assert.equal(await target.inputValue(), '200');
  assert.equal(await preset(1).getAttribute('aria-pressed'), 'true');
  const mixed = await download();
  if (save) await mixed.file.saveAs('test-results/compressed-mixed.pdf');
  assert.match(await el('pdf-method').innerText(), /1 of 2 pages.*82%/);
  assert.match(await el('pages-caption').innerText(), /^Page 2/);
  assert.match(await status.innerText(), /Target met/);
  assert(mixed.bytes.length <= 200000);
  await fit();
  await accessibility();
  await page.setViewportSize({ width: 320, height: 860 });
  await fit();
  await accessibility();
  await preset(3).click();
  assert.equal(await el('pages-unit').inputValue(), 'MB');
  assert(await el('pages-download').isHidden());
  assert(await el('pdf-savings').isHidden());
  await target.fill('31');
  await click('pages-run');
  await status.filter({ hasText: /1 KB to 30 MB/ }).waitFor();
  assert(await el('pages-download').isHidden());
  await target.fill('0.001');
  await download();
  assert.match(await status.innerText(), /Above target/);
  assert(await status.evaluate((el) => el.classList.contains('bad')));
  assert.match(await el('pdf-method').innerText(), /82%.*144 DPI/);
  await el('pages-protect').uncheck();
  await target.fill('0.04');
  const small = await download();
  assert(small.bytes.length <= 40000);
  assert.match(await status.innerText(), /Target met/);
  await el('pages-policy').selectOption('keep');
  assert(await el('pages-scans').isHidden());
  const original = await download();
  if (save) await original.file.saveAs('test-results/compression-original.pdf');
  assert(original.bytes.length > mixed.bytes.length);
  console.log('Mixed sample bytes', original.bytes.length, mixed.bytes.length, small.bytes.length);
  await click('pages-clear');
  assert.equal(await el('pages-unit').inputValue(), 'KB');
  assert.equal(await target.inputValue(), '');
  assert(await el('pages-protect').isChecked());
  assert(await el('pdf-savings').isHidden());
  await el('pages-mode').selectOption('pdfText');
  await el('pages-picker').setInputFiles({
    name: 'mixed.pdf',
    mimeType: 'application/pdf',
    buffer: mixed.bytes,
  });
  await click('pages-run');
  const [textFile] = await Promise.all([page.waitForEvent('download'), click('pages-download')]);
  assert.match(
    readFileSync(await textFile.path(), 'utf8'),
    /Try copying this line after compression/,
  );
  await click('pages-clear');
  await el('pages-mode').selectOption('compressPdf');
  // An image with a text overlay must not be treated as a plain scan.
  original.pdf.getPage(1).drawText('Searchable overlay', { x: 28, y: 8, size: 9 });
  await el('pages-picker').setInputFiles({
    name: 'text-on-scan.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await original.pdf.save()),
  });
  await download();
  assert.match(await el('pdf-method').innerText(), /No image-only pages/);
  await page.goto(origin);
  console.log('Mixed PDF, text extraction, quality protection, adaptive target and reset passed.');
}
