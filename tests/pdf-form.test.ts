import { expect, it } from 'vitest';
import { PDFDocument, PDFName } from 'pdf-lib';
import { fillForm } from '../src/core/pdf-form';
import { openStatic, preparePdf } from '../src/core/pdf-edit';

async function fixture() {
  const doc = await PDFDocument.create();
  const first = doc.addPage(),
    second = doc.addPage();
  const form = doc.getForm();
  const text = form.createTextField('Name');
  text.enableRequired();
  text.setMaxLength(20);
  text.addToPage(first);
  const check = form.createCheckBox('Agree');
  check.addToPage(first);
  const radio = form.createRadioGroup('Delivery');
  radio.addOptionToPage('Post', second, { x: 10, y: 30 });
  radio.addOptionToPage('Email', second, { x: 10, y: 60 });
  const select = form.createDropdown('City');
  select.setOptions(['Delhi', 'Pune']);
  select.select('Pune');
  select.addToPage(second);
  const address = form.createTextField('Address');
  address.enableMultiline();
  address.addToPage(second);
  const fixed = form.createTextField('Reference');
  fixed.setText('Ref 01');
  fixed.enableReadOnly();
  fixed.addToPage(first);
  return doc;
}
const file = async (doc: PDFDocument) =>
  new Blob([new Uint8Array(await doc.save())], { type: 'application/pdf' });
it('round trips text, multiline fields, radio buttons, checkboxes and dropdowns on multiple pages', async () => {
  const formFile = await file(await fixture());
  await expect(preparePdf(formFile)).rejects.toThrow();
  const { fields } = await fillForm({ formFile });
  expect(fields.map((f) => f.kind)).toEqual([
    'text',
    'check',
    'radio',
    'choice',
    'multiline',
    'text',
  ]);
  expect(fields[2]?.page).toBe(1);
  const answers = ['Anita', 'yes', 'Email', 'Delhi', 'Building 1\nSector 2', 'Ref 01'];
  const { blob } = await fillForm({ formFile, answers });
  const reopened = await fillForm({ formFile: blob! });
  expect(reopened.fields.map((f) => f.value)).toEqual(answers);
  const flat = await fillForm({ formFile, answers, flat: true });
  expect((await openStatic(flat.blob!)).getPageCount()).toBe(2);
  expect((await fillForm({ formFile: flat.blob! })).fields).toHaveLength(0);
});
it('rejects missing answers and changes to read-only fields', async () => {
  const formFile = await file(await fixture());
  const answers = (await fillForm({ formFile })).fields.map((f) => f.value);
  await expect(fillForm({ formFile, answers })).rejects.toThrow(/required/);
  answers[0] = 'Anna';
  answers[5] = 'Illegal change';
  await expect(fillForm({ formFile, answers })).rejects.toThrow(/required/);
});
it('does not allow active forms, XFA or non-PDF files', async () => {
  const xfa = await fixture();
  xfa.getForm().acroForm.dict.set(PDFName.of('XFA'), xfa.context.obj([]));
  await expect(
    fillForm({
      formFile: new Blob([new Uint8Array(await xfa.save({ updateFieldAppearances: false }))]),
    }),
  ).rejects.toThrow(/XFA/);
  const active = await fixture();
  active.addJavaScript('test', 'void 0');
  await expect(fillForm({ formFile: await file(active) })).rejects.toThrow(/scripts/);
  await expect(fillForm({ formFile: new Blob(['invalid']) })).rejects.toThrow(/complete/);
});
