import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import { strFromU8, unzipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import console from 'node:console';

export async function wordChecks(page, origin, fit, accessibility) {
  const el = (id) => page.locator('#pages-' + id);
  const download = async () => {
    await el('download').waitFor({ timeout: 60000 });
    const [file] = await Promise.all([page.waitForEvent('download'), el('download').click()]);
    assert.equal(file.suggestedFilename(), 'pdf-to-word.docx');
    await file.saveAs('test-results/pdf-to-word.docx');
    const zip = unzipSync(readFileSync(await file.path()));
    assert.deepEqual(
      Object.keys(zip).sort(),
      ['[Content_Types].xml', '_rels/.rels', 'word/document.xml'].sort(),
    );
    const parts = Object.values(zip).map((data) => strFromU8(data));
    return await page.evaluate((xml) => {
      const docs = xml.map((s) => new globalThis.DOMParser().parseFromString(s, 'application/xml'));
      if (docs.some((doc) => doc.querySelector('parsererror')))
        throw new Error('Malformed Word XML');
      const body = docs.find((doc) => doc.documentElement.localName === 'document');
      return {
        text: Array.from(body.getElementsByTagNameNS('*', 't'), (node) => node.textContent),
        breaks: body.getElementsByTagNameNS('*', 'pageBreakBefore').length,
      };
    }, parts);
  };
  await page.goto(origin + '/tools/pdf-to-word/');
  await page.setViewportSize({ width: 320, height: 780 });
  await fit();
  await accessibility();
  const doc = await PDFDocument.create();
  doc.addPage().drawText('Alpha & <Beta>');
  doc.addPage();
  doc.addPage().drawText('Last page');
  await el('picker').setInputFiles({
    name: 'sample.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await doc.save()),
  });
  await el('grid').locator('li').first().waitFor();
  await el('range').fill('3,1-2');
  await el('run').click();
  assert.deepEqual(await download(), { text: ['Last page', 'Alpha & <Beta>', ''], breaks: 2 });
  assert.match(await el('status').innerText(), /No text on pages 2/);
  await fit();
  await el('word-breaks').uncheck();
  assert(await el('download').isHidden());
  await el('word-format').selectOption('lines');
  await el('range').fill('1,3');
  await el('run').click();
  assert.deepEqual(await download(), { text: ['Alpha & <Beta>', 'Last page'], breaks: 0 });
  await page.setViewportSize({ width: 1366, height: 900 });
  await fit();
  await page.screenshot({ path: 'test-results/word.png' });
  await page.locator('#pages-download + .keep-result button').click();
  await page.locator('#pages-download + .keep-result a').click();
  assert.match(await page.locator('#saved-items').innerText(), /pdf-to-word.docx/);
  await page.goto(origin + '/tools/pdf-to-word/');
  const scan = await PDFDocument.create();
  const png = await page.evaluate(() => {
    const c = globalThis.document.createElement('canvas');
    c.width = 1300;
    c.height = 420;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = 'black';
    ctx.font = '88px Arial, Nirmala UI, sans-serif';
    ctx.fillText('भारत सरकार 2026', 85, 200);
    return c.toDataURL().split(',')[1];
  });
  const img = await scan.embedPng(Buffer.from(png, 'base64'));
  scan.addPage([650, 210]).drawImage(img, { width: 650, height: 210 });
  await el('picker').setInputFiles({
    name: 'scan.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await scan.save()),
  });
  await el('run').click();
  await el('status')
    .filter({ hasText: /No selectable text/ })
    .waitFor();
  assert(await el('download').isHidden());
  await el('word-source').selectOption('hin+eng');
  await el('run').click();
  await el('cancel').click();
  assert(await el('download').isHidden());
  await el('run').click();
  const result = await download();
  assert.match(result.text.join(' '), /(भारत|सरकार).*2026/);
  await el('clear').click();
  assert(await el('download').isHidden());
  assert.equal(await el('word-source').inputValue(), 'text');
  console.log(
    'PDF to Word: editable DOCX, XML, order, page breaks, Workspace, OCR, cancellation and reset passed.',
  );
}
