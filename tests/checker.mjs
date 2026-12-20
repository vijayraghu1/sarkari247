import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import console from 'node:console';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';

export async function reportChecks(page, origin, fit, accessibility) {
  const el = (id) => page.locator('#' + id);
  await page.setViewportSize({ width: 1320, height: 920 });
  await page.goto(origin + '/tools/document-requirement-checker/');
  await el('image-sample').click();
  await el('photo').waitFor();
  await el('check-example').selectOption('photo');
  assert.equal(await el('check-width').inputValue(), '300');
  assert.match(await el('check-report').innerText(), /KB over/);
  await el('check-example').selectOption('sign');
  assert.equal(await el('check-height').inputValue(), '60');
  const sample = await el('photo').evaluate((img) => {
    const canvas = globalThis.document.createElement('canvas');
    canvas.width = 300;
    canvas.height = 400;
    canvas.getContext('2d').drawImage(img, 0, 0, 300, 400);
    return canvas.toDataURL('image/jpeg', 0.75).split(',')[1];
  });
  const doc = await PDFDocument.create();
  doc.addPage();
  const jpeg = {
    name: 'portrait.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from(sample, 'base64'),
  };
  const pdf = {
    name: 'scan.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await doc.save()),
  };
  const broken = { ...jpeg, name: 'unknown.jpg', buffer: Buffer.from('invalid') };
  await el('check-example').selectOption('pdf');
  await el('picker').setInputFiles([pdf, jpeg, broken]);
  await el('check-progress').filter({ hasText: '3 of 3 checked' }).waitFor();
  const rows = el('check-list').locator('button');
  assert.match(await rows.nth(0).innerText(), /All 2 met/);
  assert.match(await rows.nth(1).innerText(), /1 of 2 met/);
  await el('check-example').selectOption('photo');
  assert.match(await rows.nth(1).innerText(), /All 4 met/);
  await rows.nth(2).click();
  await el('check-advice').filter({ hasText: 'byte count' }).waitFor();
  await rows.nth(1).click();
  await el('photo').waitFor();
  await el('check-score').filter({ hasText: 'All 4 met' }).waitFor();
  await fit();
  await page.setViewportSize({ width: 320, height: 840 });
  await fit();
  await accessibility();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    el('check-save').click({ noWaitAfter: true }),
  ]);
  const report = readFileSync(await file.path(), 'utf8');
  assert.equal(file.suggestedFilename(), 'requirements.txt');
  assert.match(
    report,
    /scan\.pdf[\s\S]+PDF signature[\s\S]+portrait\.jpg[\s\S]+All 4 met[\s\S]+unknown\.jpg[\s\S]+Unknown/,
  );
  await el('check-reset').click();
  assert.equal(await el('check-score').textContent(), 'No rules set');
  assert.equal(await rows.count(), 3);
  await el('check-width').fill('200');
  await el('check-range').locator('summary').click();
  await el('check-max-width').fill('350');
  await page.locator('#check-fixes [href="/tools/image-resizer/"]').click();
  assert.equal(await el('resize-width').inputValue(), '300');
  assert.equal(await el('resize-height').inputValue(), '400');
  assert.equal(await el('resize-fit').inputValue(), 'contain');
  assert(await el('check-group').isHidden());
  await el('clear').click();
  await page.goto(origin);
  console.log('Examples, mixed batch, report download, mobile layout and range handoff passed.');
}
export async function checkerChecks(page) {
  const el = (id) => page.locator('#' + id);
  await el('expand').click();
  await page.locator('[data-id="T11"] .details').click();
  assert.match(page.url(), /\/tools\/document-requirement-checker\/$/);
  const data = await page.evaluate(() => {
    const canvas = globalThis.document.createElement('canvas');
    canvas.width = 300;
    canvas.height = 400;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#439bc4';
    ctx.fillRect(0, 0, 300, 400);
    ctx.fillStyle = 'white';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('Sample photo', 50, 210);
    return canvas.toDataURL().split(',')[1];
  });
  await el('picker').setInputFiles({
    name: 'photo.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from(data, 'base64'),
  });
  await el('photo').waitFor();
  await el('check-max').fill('20');
  await el('check-width').fill('300');
  await el('check-height').fill('400');
  await el('check-format').selectOption('JPEG');
  assert.match(await el('check-report').innerText(), /PNG/);
  assert.match(await el('result').textContent(), /3 of 4/);
  await el('compress-link').click();
  await el('compress-button').click();
  await el('send-check').click();
  await el('photo').waitFor();
  assert.match(await el('result').textContent(), /4 of 4/);
  assert(await el('checked-download').isVisible());
  for (const width of [1320, 390, 320]) {
    await page.setViewportSize({ width, height: 960 });
    assert(
      await page.evaluate(
        () => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth,
      ),
    );
    if (width !== 320)
      await page.screenshot({ path: 'test-results/check-' + width + '.png', fullPage: true });
  }
  await el('check-width').fill('150');
  await el('check-height').fill('200');
  await page.locator('#check-fixes [href="/tools/image-resizer/"]').click();
  assert.equal(await el('resize-width').inputValue(), '150');
  await el('compress-button').click();
  await el('send-check').click();
  await el('photo').waitFor();
  assert.match(await el('result').textContent(), /5 of 5/);
  await el('check-dpi').fill('');
  await el('picker').setInputFiles('tests/pdf-pilot/locked.pdf');
  await page.getByText('Format · PDF signature', { exact: false }).waitFor();
  assert.equal(await page.locator('#check-report [data-status=Unknown]').count(), 2);
  await el('clear').click();
  assert.equal(await el('check-max').inputValue(), '');
  await page.locator('.brand').click();
  console.log('Checker format, dimensions, PDF signature, handoff and clear passed.');
}
