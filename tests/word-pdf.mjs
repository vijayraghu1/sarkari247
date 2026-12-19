import { zipSync, strToU8 } from 'fflate';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import console from 'node:console';
export async function docxChecks(page, origin, fit, accessibility) {
  const el = (id) => page.locator('#word-' + id);
  const mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const read = async (anchor) => {
    const [result] = await Promise.all([page.waitForEvent('download'), anchor.click()]);
    return readFileSync(await result.path());
  };
  const done = async () => {
    await el('cancel').waitFor({ state: 'hidden', timeout: 60000 });
    assert(await el('download').isVisible(), await el('status').innerText());
  };
  await page.goto(origin + '/tools/word-to-pdf/');
  await page.setViewportSize({ width: 320, height: 800 });
  await fit();
  await accessibility();
  await page.screenshot({ path: 'test-results/word-pdf-mobile.png' });
  await el('picker').setInputFiles({
    name: 'test.doc',
    mimeType: 'application/msword',
    buffer: Buffer.from('old'),
  });
  assert.match(await el('status').innerText(), /older/);
  await el('picker').setInputFiles({
    name: 'broken.docx',
    mimeType: mime,
    buffer: Buffer.from('not zip'),
  });
  await el('create').click();
  await el('status')
    .filter({ hasText: /Cannot read|Choose a standard/ })
    .waitFor();
  await el('clear').click();
  const png = await page.evaluate(() => {
    const c = globalThis.document.createElement('canvas');
    c.width = 150;
    c.height = 60;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0071b5';
    ctx.fillRect(0, 0, 150, 60);
    return c.toDataURL().split(',')[1];
  });
  const xml =
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>' +
    '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>APPLICATION 2026</w:t></w:r></w:p>' +
    '<w:p><w:r><w:t>भारत सरकार</w:t></w:r></w:p>' +
    '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Name</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Vi</w:t></w:r><w:r><w:t>jay</w:t></w:r><w:r><w:rPr><w:vanish/></w:rPr><w:t>Hidden</w:t></w:r></w:p></w:tc></w:tr></w:tbl>' +
    '<w:p><w:r><w:drawing><a:blip r:embed="r1"/></w:drawing></w:r></w:p>' +
    '<w:p><w:r><w:br w:type="page"/><w:t>Second sheet</w:t></w:r></w:p>' +
    '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/></w:sectPr></w:body></w:document>';
  const input = {
    name: 'example.docx',
    mimeType: mime,
    buffer: Buffer.from(
      zipSync({
        '[Content_Types].xml': strToU8(
          '<Types><Override ContentType="' + mime + '.main+xml"/></Types>',
        ),
        'word/document.xml': strToU8(xml),
        'word/_rels/document.xml.rels': strToU8(
          '<Relationships><Relationship Id="r1" Target="media/test.png"/></Relationships>',
        ),
        'word/media/test.png': Buffer.from(png, 'base64'),
      }),
    ),
  };
  await page.goto(origin);
  await page.locator('#picker').setInputFiles(input);
  await el('create').click();
  await el('cancel').click();
  assert(await el('download').isHidden());
  await el('create').click();
  await done();
  await fit();
  await el('image').evaluate((img) => img.decode());
  assert(
    await el('image').evaluate((img) => {
      const c = globalThis.document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      return data.some((v, i) => i % 4 === 2 && v > 140 && data[i - 2] < 30);
    }),
  );
  assert.equal(await el('page').innerText(), 'Page 1 of 2');
  await el('next').click();
  assert.equal(await el('page').innerText(), 'Page 2 of 2');
  await el('prev').click();
  const doc = await PDFDocument.load(await read(el('download')));
  assert.equal(doc.getPageCount(), 2);
  assert.equal(doc.getPage(0).getWidth(), 612);
  await el('paper').selectOption('a4');
  assert(await el('download').isHidden());
  await page.setViewportSize({ width: 1366, height: 900 });
  await el('margin').selectOption('12');
  await el('create').click();
  await done();
  const a4 = await PDFDocument.load(await read(el('download')));
  assert.equal(Math.round(a4.getPage(0).getWidth()), 595);
  await page.evaluate(() => globalThis.scrollTo(0, 0));
  await fit();
  await accessibility();
  await page.screenshot({ path: 'test-results/word-pdf.png' });
  await el('organize').click();
  await page.locator('#pages-grid img').first().waitFor();
  await page.locator('#pages-mode').selectOption('pdfText');
  await page.locator('#pages-run').click();
  const content = (await read(page.locator('#pages-download'))).toString();
  assert.match(content, /APPLICATION 2026[\s\S]*भारत सरकार[\s\S]*Vijay[\s\S]*Second sheet/);
  assert(!content.includes('Hidden'));
  await page.locator('#pages-mode').selectOption('pdfWord');
  await page.locator('#pages-run').click();
  await page.locator('#pages-download + .keep-result button').click();
  await page.locator('#pages-download + .keep-result a').click();
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('#saved-items select').first().selectOption('#word-pdf');
  await el('create').click();
  await done();
  assert.equal(await el('page').innerText(), 'Page 1 of 2');
  await el('clear').click();
  assert(await el('download').isHidden());
  assert(await el('preview').isHidden());
  console.log(
    'DOCX input, pictures, Hindi, table, page breaks, page sizes, text extraction, cancellation and Workspace round trip passed.',
  );
}
