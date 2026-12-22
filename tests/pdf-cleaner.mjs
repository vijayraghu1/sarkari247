import assert from 'node:assert/strict';
import console from 'node:console';
import { readFileSync, writeFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import { PDFDocument } from 'pdf-lib';

export async function cleanerChecks(page, origin, fit, accessibility, save = false) {
  const el = (id) => page.locator('#clean-' + id);
  const click = (id) => el(id).click({ timeout: 30000 });
  const check = async (id, value) => assert.equal(await el(id).textContent(), String(value));
  const run = async () => {
    await click('run');
    await el('download').waitFor({ timeout: 45000 });
  };
  await page.setViewportSize({ width: 1320, height: 930 });
  await page.goto(origin + '/tools/pdf-cleaner/');
  assert.equal(await page.locator('h1:visible').innerText(), 'PDF Cleaner');
  await click('sample');
  await el('report').waitFor({ timeout: 30000 });
  await check('before-links', 1);
  await check('before-attachments', 1);
  await el('details').locator('summary').click();
  assert.match(await el('fields').innerText(), /Sample author/);
  await run();
  await check('after-links', 0);
  await check('after-comments', 1);
  await check('after-attachments', 0);
  await check('after-metadata', 0);
  await fit();
  await accessibility();
  if (save) await page.screenshot({ path: 'test-results/cleaner-desktop.png' });
  await el('links').uncheck();
  assert(await el('download').isHidden());
  await run();
  await check('after-links', 1);
  await page.setViewportSize({ width: 360, height: 810 });
  await el('links').check();
  await el('comments').check();
  await run();
  await check('after-comments', 0);
  await fit();
  await accessibility();
  if (save) await page.screenshot({ path: 'test-results/cleaner-phone.png' });
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    el('download').click({ noWaitAfter: true }),
  ]);
  const buffer = readFileSync(await dl.path());
  if (save) writeFileSync('test-results/cleaner-output.pdf', buffer);
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  assert.equal(doc.getAuthor(), undefined);
  assert.equal(doc.getPageCount(), 1);
  assert.equal(doc.getPage(0).node.Annots(), undefined);
  await page.locator('#clean-download + .keep-result button').click();
  await page.locator('#clean-download + .keep-result a').click();
  await page.locator('#saved-items select').first().selectOption('#pdf-cleaner');
  await el('report').waitFor({ timeout: 30000 });
  await check('before-links', 0);
  await check('before-comments', 0);
  await click('clear');
  assert.equal(await el('fields').textContent(), '');
  assert(await el('report').isHidden());
  await el('picker').setInputFiles({
    name: 'broken.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('not a pdf'),
  });
  await el('status')
    .filter({ hasText: /complete PDF|read this PDF/i })
    .waitFor();
  assert(await el('download').isHidden());
  await el('picker').setInputFiles({ name: 'clean.pdf', mimeType: 'application/pdf', buffer });
  await el('report').waitFor();
  await check('before-links', 0);
  await check('before-metadata', 0);
  await page.goto(origin + '/tools/pdf-to-text/');
  await page
    .locator('#pages-picker')
    .setInputFiles({ name: 'clean.pdf', mimeType: 'application/pdf', buffer });
  await page.locator('#pages-run').click();
  await page.locator('#pages-download').waitFor({ timeout: 45000 });
  const [text] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#pages-download').click({ noWaitAfter: true }),
  ]);
  assert.match(
    readFileSync(await text.path(), 'utf8'),
    /Workshop handout[\s\S]*https:\/\/example.org/,
  );
  console.log(
    'Cleaner report, selective removal, text, downloads, mobile and accessibility passed.',
  );
}
