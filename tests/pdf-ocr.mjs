import { PDFDocument } from 'pdf-lib';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import console from 'node:console';
export async function ocrChecks(page, origin, fit, accessibility) {
  const el = (id) => page.locator('#pages-' + id);
  await page.goto(origin + '/tools/pdf-ocr/');
  await page.setViewportSize({ width: 360, height: 800 });
  const pdf = await PDFDocument.create();
  for (const line of ['EXAM RESULT 2026', 'भारत सरकार']) {
    const data = await page.evaluate((value) => {
      const c = globalThis.document.createElement('canvas');
      c.width = 1300;
      c.height = 420;
      const ctx = c.getContext('2d');
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, 1300, 420);
      ctx.fillStyle = 'black';
      ctx.font = '88px Arial, Nirmala UI, sans-serif';
      ctx.fillText(value, 85, 200);
      return c.toDataURL().split(',')[1];
    }, line);
    const image = await pdf.embedPng(Buffer.from(data, 'base64'));
    pdf.addPage([650, 210]).drawImage(image, { width: 650, height: 210 });
  }
  await el('picker').setInputFiles([
    { name: 'scan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) },
  ]);
  const done = async () => {
    await el('cancel').waitFor({ state: 'hidden', timeout: 60000 });
    assert(
      !(await el('status').getAttribute('class'))?.includes('bad'),
      await el('status').innerText(),
    );
  };
  await done();
  const run = async (lang, range) => {
    await el('language').selectOption(lang);
    await el('range').fill(range);
    await el('run').click();
    await done();
    await el('transcript').waitFor();
    return el('transcript').inputValue();
  };
  await el('search-layer').check();
  assert.match(await run('eng', '1'), /EXAM RESULT 2026/i);
  await el('searchable').waitFor();
  await fit();
  await accessibility();
  await el('transcript').fill('Corrected result 2026');
  const [download] = await Promise.all([page.waitForEvent('download'), el('download').click()]);
  assert.equal(readFileSync(await download.path(), 'utf8'), 'Corrected result 2026');
  assert.match(await run('hin', '2'), /भारत|सरकार/);
  assert.match(await run('hin+eng', '2,1'), /(भारत|सरकार)[\s\S]*2026/);
  const [searchable] = await Promise.all([page.waitForEvent('download'), el('searchable').click()]);
  const layer = readFileSync(await searchable.path());
  await el('range').fill('1');
  assert(await el('download').isHidden());
  await el('run').click();
  await el('cancel').click();
  assert(await el('review').isHidden());
  await el('clear').click();
  await el('mode').selectOption('pdfText');
  await el('picker').setInputFiles({
    name: 'searchable.pdf',
    mimeType: 'application/pdf',
    buffer: layer,
  });
  await done();
  await el('run').click();
  await done();
  const [extracted] = await Promise.all([page.waitForEvent('download'), el('download').click()]);
  assert.match(readFileSync(await extracted.path(), 'utf8'), /(भारत|सरकार)[\s\S]*2026/);
  await el('clear').click();
  console.log('Image-only PDF OCR, both languages, page order, corrections and cancel passed.');
}
