import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import { Buffer } from 'node:buffer';
import { readFileSync, writeFileSync } from 'node:fs';
import console from 'node:console';

export async function documentChecks(page, origin, fit, accessibility, save = false) {
  const el = (id) => page.locator('#dc-' + id);
  const open = async (buffer) => {
    await page.goto(origin + '/tools/pdf-editor/');
    await page
      .locator('#pages-picker')
      .setInputFiles({ name: 'account.pdf', mimeType: 'application/pdf', buffer });
  };
  const applied = async (id) => {
    await el(id).click();
    await el('note')
      .filter({ hasText: /Applied ·/ })
      .waitFor({ timeout: 30000 });
  };
  const download = async () => {
    const [f] = await Promise.all([
      page.waitForEvent('download'),
      el('download').click({ noWaitAfter: true }),
    ]);
    return readFileSync(await f.path());
  };
  const doc = await PDFDocument.create();
  const p = doc.addPage([420, 500]);
  p.drawText('Original text', { x: 30, y: 440, size: 16 });
  doc.addPage([480, 550]).drawText('Last page', { x: 50, y: 400, size: 16 });
  await page.setViewportSize({ width: 1300, height: 870 });
  await open(Buffer.from(await doc.save()));
  await page.locator('#ink-layout').click({ timeout: 45000 });
  await el('load').click();
  await page.waitForFunction(() =>
    globalThis.document.querySelector('#dc-body')?.value.includes('Original text'),
  );
  await el('body').fill(
    'First paragraph\n' + 'Text wraps on a new page. '.repeat(108) + '\nअंतिम पंक्ति',
  );
  await applied('apply');
  const count = Number((await el('count').innerText()).split(' ')[1]);
  assert(count >= 4);
  assert.equal(await el('place').inputValue(), 'update');
  await el('body').fill('Only one short paragraph now.');
  await applied('apply');
  assert.equal(await el('count').innerText(), 'of 3');
  await el('undo').click();
  assert.equal(await el('count').innerText(), 'of ' + count);
  await el('undo').click();
  assert.equal(await el('count').innerText(), 'of 2');
  await el('redo').click();
  assert.equal(await el('count').innerText(), 'of ' + count);
  await el('table').click();
  const first = page.locator('#dc-cells input').first();
  await first.focus();
  await first.evaluate((a) => {
    const data = new globalThis.DataTransfer();
    data.setData(
      'text/plain',
      'Product\tCost\n' +
        Array.from({ length: 25 }, (_, i) => 'Item ' + i + '\t' + (i + 40)).join('\n'),
    );
    // Firefox discards clipboardData supplied to the synthetic ClipboardEvent constructor.
    const event = new globalThis.Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: data });
    a.dispatchEvent(event);
  });
  await el('col').click();
  await first.focus();
  await el('merge').click();
  assert.equal(await page.locator('#dc-cells td').first().getAttribute('colspan'), '2');
  await el('split').click();
  await page.locator('#dc-cells input').nth(1).focus();
  await el('dropCol').click();
  await first.focus();
  await el('desc').click();
  assert.equal(await page.locator('#dc-cells input').nth(2).inputValue(), 'Item 24');
  await el('asc').click();
  assert.equal(await page.locator('#dc-cells tr').first().locator('input').count(), 2);
  await first.focus();
  await el('weight').fill('2');
  await el('head').check();
  await el('step').selectOption('1.25');
  await applied('apply');
  await el('img').waitFor();
  await fit();
  await accessibility();
  if (save) await page.screenshot({ path: 'test-results/layout.png' });
  const tab = await download();
  if (save) writeFileSync('test-results/table.pdf', tab);
  const size = (await PDFDocument.load(tab)).getPageCount();
  assert(size >= count + 2);
  await el('load').click();
  await page.waitForFunction(
    () =>
      globalThis.document.querySelector('#dc-cells input')?.value === 'Product' &&
      globalThis.document.querySelectorAll('#dc-cells tr').length < 26,
  );
  assert.equal(await page.locator('#dc-cells input').nth(1).inputValue(), 'Cost');
  await el('form').click();
  await el('page').selectOption({ index: 0 });
  await el('name').fill('Applicant');
  await el('required').check();
  await el('y').fill('94');
  await applied('add');
  await el('field-0').fill('Vijay');
  await applied('save');
  const form = await download();
  if (save) writeFileSync('test-results/form.pdf', form);
  const pdf = await PDFDocument.load(form);
  assert.equal(pdf.getForm().getTextField('Applicant').getText(), 'Vijay');
  assert.equal(pdf.getPageCount(), size);
  await page.setViewportSize({ width: 370, height: 800 });
  await open(form);
  await el('field-0').waitFor({ timeout: 30000 });
  assert.equal(await el('field-0').inputValue(), 'Vijay');
  await el('field-0').fill('नमस्ते');
  await applied('save');
  await el('img').waitFor();
  await fit();
  await accessibility();
  if (save) await page.screenshot({ path: 'test-results/interactive.png' });
  const final = await PDFDocument.load(await download());
  assert.equal(final.getForm().getTextField('Applicant').getText(), 'नमस्ते');
  await open(Buffer.from(await doc.save()));
  await page.locator('#ink-paragraph').click({ timeout: 45000 });
  await page.locator('#object-text').fill('Paragraph from page editor');
  await page.locator('#object-multi').click();
  await el('body').waitFor();
  assert.equal(await el('body').inputValue(), 'Paragraph from page editor');
  await applied('apply');
  page.once('dialog', (d) => d.accept());
  await el('keep').click();
  await page.locator('#ink-total').filter({ hasText: '/ 3' }).waitFor();
  await page.locator('#pages-run').click();
  await page.locator('#pages-download').waitFor();
  console.log(
    'Document reflow, table import and export, undo and interactive form reopening passed.',
  );
}
