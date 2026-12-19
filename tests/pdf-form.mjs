import { PDFDocument } from 'pdf-lib';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import console from 'node:console';

export async function formChecks(page, origin, fit, accessibility) {
  const el = (id) => page.locator('#form-' + id);
  const open = async (doc) => {
    await el('picker').setInputFiles({
      name: 'example.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await doc.save()),
    });
    await el('cancel').waitFor({ state: 'hidden', timeout: 60000 });
  };
  const download = async () => {
    await el('create').click();
    await el('cancel').waitFor({ state: 'hidden', timeout: 60000 });
    assert(await el('download').isVisible(), await el('status').innerText());
    await el('image').waitFor({ timeout: 40000 });
    const [result] = await Promise.all([page.waitForEvent('download'), el('download').click()]);
    return PDFDocument.load(readFileSync(await result.path()));
  };
  const doc = await PDFDocument.create();
  const first = doc.addPage([500, 580]),
    second = doc.addPage([500, 580]);
  first.drawText('Application form', { x: 40, y: 510, size: 21 });
  first.drawText('Full name', { x: 40, y: 445, size: 13 });
  first.drawText('I confirm the information is correct.', { x: 72, y: 342, size: 13 });
  first.drawText('City', { x: 40, y: 282, size: 13 });
  second.drawText('Delivery method', { x: 40, y: 460, size: 15 });
  second.drawText('Post', { x: 75, y: 406, size: 12 });
  second.drawText('Email', { x: 75, y: 356, size: 12 });
  const form = doc.getForm(),
    name = form.createTextField('Full name');
  name.enableRequired();
  name.setMaxLength(36);
  name.addToPage(first, { x: 40, y: 390, width: 310, height: 38 });
  form.createCheckBox('I confirm').addToPage(first, { x: 40, y: 338, width: 16, height: 16 });
  const city = form.createDropdown('City');
  city.setOptions(['Pune', 'Delhi']);
  city.addToPage(first, { x: 40, y: 228, width: 212, height: 36 });
  const radio = form.createRadioGroup('Delivery method');
  radio.addOptionToPage('Post', second, { x: 40, y: 400, width: 18, height: 18 });
  radio.addOptionToPage('Email', second, { x: 40, y: 350, width: 18, height: 18 });
  await page.goto(origin + '/tools/pdf-form-filler/');
  await page.setViewportSize({ width: 320, height: 780 });
  await fit();
  await accessibility();
  await open(doc);
  await el('image').waitFor({ timeout: 30000 });
  await fit();
  await el('create').click();
  assert.match(await el('status').innerText(), /required field/);
  const input = (id) => page.locator('#answer-' + id);
  await input(0).fill('विजय कुमार');
  await input(1).check();
  await input(2).selectOption('Pune');
  await input(3).focus();
  await input(3).selectOption('Email');
  await el('prev').click();
  await el('image').waitFor();
  await fit();
  await page.screenshot({ path: 'test-results/form-mobile.png' });
  const editable = await download();
  assert.equal(editable.getPageCount(), 2);
  assert.equal(editable.getForm().getTextField('Full name').getText(), 'विजय कुमार');
  assert.equal(editable.getForm().getCheckBox('I confirm').isChecked(), true);
  assert.equal(editable.getForm().getDropdown('City').getSelected()[0], 'Pune');
  assert.equal(editable.getForm().getRadioGroup('Delivery method').getSelected(), 'Email');
  await page.setViewportSize({ width: 1366, height: 950 });
  await fit();
  await accessibility();
  await page.evaluate(() => globalThis.scrollTo(0, 0));
  await page.screenshot({ path: 'test-results/form-desktop.png' });
  await page.locator('#form-download + .keep-result button').click();
  await page.locator('#form-download + .keep-result a').click();
  page.once('dialog', (d) => d.accept());
  await page.locator('#saved-items select').first().selectOption('#pdf-form');
  await el('cancel').waitFor({ state: 'hidden', timeout: 60000 });
  assert.equal(await input(0).inputValue(), 'विजय कुमार');
  await input(0).fill('Vijay');
  await el('format').selectOption('flat');
  assert(await el('download').isHidden());
  const flat = await download();
  assert.equal(flat.getPageCount(), 2);
  assert.equal(flat.getForm().getFields().length, 0);
  await page.evaluate(() => globalThis.scrollTo(0, 0));
  await page.screenshot({ path: 'test-results/form-flat.png' });
  await el('clear').click();
  assert.equal(await el('fields').locator('input,textarea,select').count(), 0);
  assert(await el('download').isHidden());
  const empty = await PDFDocument.create();
  empty.addPage();
  await open(empty);
  await el('editor').waitFor();
  assert.match(await el('status').innerText(), /No interactive fields/);
  await el('editor').click();
  assert.equal(page.url(), origin + '/tools/pdf-editor/');
  await page.locator('#pages-clear').waitFor({ state: 'attached' });
  console.log(
    'Editable and flattened forms, Hindi, required answers, choices, page preview, reset and static fallback passed.',
  );
}
