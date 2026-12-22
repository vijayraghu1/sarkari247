import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync, writeFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import console from 'node:console';

export async function paragraphChecks(page, origin, fit, accessibility, save = false) {
  const el = (id) => page.locator('#' + id);
  const open = async (buffer, tool = 'pdf-editor') => {
    await page.goto(origin + '/tools/' + tool + '/');
    await el('pages-picker').setInputFiles({
      name: 'paragraph.pdf',
      mimeType: 'application/pdf',
      buffer,
    });
  };
  const download = async () => {
    await el('pages-run').click();
    await el('pages-download').waitFor({ timeout: 45000 });
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      el('pages-download').click({ noWaitAfter: true }),
    ]);
    return readFileSync(await file.path());
  };
  const doc = await PDFDocument.create();
  const p = doc.addPage([520, 650]);
  for (const [i, text] of ['An old paragraph', 'with more text', 'and one last line'].entries())
    p.drawText(text, { x: 45, y: 591 - i * 22, size: 16 });
  p.drawText('Footer', { x: 45, y: 24, size: 12 });
  await page.setViewportSize({ width: 1340, height: 950 });
  await open(Buffer.from(await doc.save()));
  const apply = async () => {
    await el('object-apply').click();
    await el('object-info')
      .filter({ hasText: /Preview updated|original font|Could not|paragraph extends/ })
      .waitFor({ timeout: 45000 });
    assert.match(await el('object-info').innerText(), /Preview updated/);
  };
  await el('ink-content').click();
  await page.locator('#object-hits button[title="An old paragraph"]').click({ timeout: 45000 });
  await el('object-flow').check();
  await el('object-text').fill('This line\nwould overwrite the following line.');
  await el('object-apply').click();
  await el('object-overlap-label').waitFor();
  assert.match(await el('object-info').innerText(), /overlaps other text/);
  await el('object-text').fill('An old paragraph');
  await el('object-join').check();
  assert.equal(
    await el('object-text').inputValue(),
    'An old paragraph with more text and one last line',
  );
  const line = 'A new paragraph wraps across several lines when the column is narrow.';
  await el('object-text').fill(line);
  await el('object-width').fill('145');
  const small = parseInt(await el('object-lines').innerText());
  await el('object-width').fill('240');
  assert(small > parseInt(await el('object-lines').innerText()));
  await apply();
  assert.doesNotMatch(await el('object-list').textContent(), /more text|one last line/);
  await el('object-undo').click();
  await el('object-list').filter({ hasText: 'one last line' }).waitFor({ timeout: 45000 });
  await el('object-redo').click();
  await el('object-list').filter({ hasText: 'A new' }).waitFor({ timeout: 45000 });
  await el('object-done').click();
  await el('ink-paragraph').click();
  await el('object-text').waitFor({ timeout: 45000 });
  await el('object-hits').click({ position: { x: 70, y: 315 } });
  await el('object-inline').fill('long\n'.repeat(39) + 'page');
  await el('object-apply').click();
  assert.match(await el('object-info').innerText(), /extends past/);
  const hindi = 'परीक्षा के लिए हिन्दी का यह अनुच्छेद अपने आप अगली पंक्ति में जाएगा।';
  await el('object-inline').fill(hindi);
  await el('object-width').fill('202');
  await el('object-leading').selectOption('1.75');
  await el('object-alignment').selectOption('center');
  assert(parseInt(await el('object-lines').innerText()) > 1);
  await fit();
  await accessibility();
  await apply();
  if (save) await page.screenshot({ path: 'test-results/paragraph.png' });
  await el('object-done').click();
  await el('ink-layer').waitFor();
  for (const [i, name] of ['line', 'arrow', 'whiteout'].entries()) {
    await page.locator('[data-ink="' + name + '"]').click();
    const layer = el('ink-layer');
    await layer.scrollIntoViewIfNeeded();
    const r = await layer.boundingBox();
    const x = r.x + r.width * 0.61,
      y = r.y + r.height * (0.22 + 0.08 * i);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 80, y + 15, { steps: 5 });
    await page.mouse.up();
  }
  await el('ink-manage').click();
  assert.equal(await el('ink-list').locator('option').count(), 3);
  await el('ink-done').click();
  const bytes = await download();
  if (save) writeFileSync('test-results/paragraph.pdf', bytes);
  await open(bytes, 'pdf-to-text');
  const txt = (await download()).toString('utf8').replace(/\s+/g, ' ');
  assert(
    txt.includes(line) &&
      txt.includes(hindi) &&
      txt.includes('Footer') &&
      !txt.includes('one last line'),
    txt,
  );
  console.log('Paragraph grouping, reflow, alignment, Hindi, undo, and extraction passed.');
}

export async function expandedOcrChecks(page, origin, fit, accessibility) {
  const el = (id) => page.locator('#' + id);
  await page.setViewportSize({ width: 375, height: 840 });
  await page.goto(origin + '/tools/pdf-ocr/');
  const doc = await PDFDocument.create();
  const data = await page.evaluate(() => {
    const c = globalThis.document.createElement('canvas');
    c.width = 1400;
    c.height = 420;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = 'black';
    ctx.font = '82px Arial';
    ctx.fillText('Bonjour le monde 2026', 80, 200);
    return c.toDataURL().split(',')[1];
  });
  doc
    .addPage([700, 210])
    .drawImage(await doc.embedPng(Buffer.from(data, 'base64')), { width: 700, height: 210 });
  const file = {
    name: 'original.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await doc.save()),
  };
  await el('pages-picker').setInputFiles(file);
  await el('pages-language').selectOption('fra');
  assert.equal(await el('pages-language').locator('option').count(), 120);
  await el('pages-run').click();
  await el('pages-transcript').waitFor({ timeout: 70000 });
  assert.match(await el('pages-transcript').inputValue(), /Bonjour le monde 2026/i);
  await fit();
  await accessibility();
  await page.goto(origin + '/tools/pdf-editor/');
  await el('pages-picker').setInputFiles(file);
  await el('ink-ocr').click();
  await el('scan-language').selectOption('fra');
  await el('scan-run').click();
  await el('scan-list')
    .filter({ hasText: /Bonjour/i })
    .waitFor({ timeout: 70000 });
  await fit();
  await el('scan-text').fill('Salut');
  await el('scan-apply').click();
  await el('scan-done').click();
  await el('pages-run').click({ timeout: 45000 });
  await el('pages-download').waitFor({ timeout: 45000 });
  console.log('French OCR and editing a recognized word on mobile passed.');
}
