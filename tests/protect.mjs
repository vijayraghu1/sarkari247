import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import console from 'node:console';
import { PDFDocument } from 'pdf-lib';

export async function protectChecks(page, origin, fit, accessibility) {
  const el = (id) => page.locator('#protect-' + id);
  const fill = async (pass) => {
    await el('password').fill(pass);
    await el('confirm').fill(pass);
  };
  const doc = await PDFDocument.create();
  for (const n of [1, 2])
    doc.addPage([390, 500]).drawText('Application ' + n, { x: 30, y: 435, size: 22 });
  const field = doc.getForm().createTextField('City');
  field.addToPage(doc.getPage(0), { x: 30, y: 350, width: 140, height: 25 });
  field.setText('Pune');
  const input = {
    name: 'letter.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await doc.save()),
  };
  await page.goto(origin + '/tools/protect-pdf/');
  await page.setViewportSize({ width: 320, height: 800 });
  await fit();
  await accessibility();
  await el('picker').setInputFiles(input);
  await el('image').waitFor({ timeout: 45000 });
  await el('generate').click();
  assert.equal((await el('password').inputValue()).length, 20);
  assert.equal(await el('confirm').inputValue(), '');
  await el('show').click();
  assert.equal(await el('password').getAttribute('type'), 'password');
  await fill('short');
  await el('run').click();
  assert.match(await el('status').innerText(), /8 characters/);
  const password = 'नमस्ते-Example-2026';
  await el('password').fill(password);
  await el('run').click();
  assert.match(await el('status').innerText(), /do not match/);
  await el('confirm').fill(password);
  await fit();
  await page.evaluate(() => globalThis.scrollTo(0, 0));
  await page.screenshot({ path: 'test-results/protect-mobile.png' });
  await el('run').click();
  await el('cancel').click();
  assert.equal(await el('password').inputValue(), '');
  assert(await el('download').isHidden());
  await page.setViewportSize({ width: 1366, height: 930 });
  await fill(password);
  await page.evaluate(() => globalThis.scrollTo(0, 0));
  await page.screenshot({ path: 'test-results/protect-desktop.png' });
  await el('run').click();
  await el('cancel').waitFor({ state: 'hidden', timeout: 130000 });
  assert(await el('download').isVisible(), await el('status').innerText());
  assert.equal(await el('password').inputValue(), '');
  assert.equal(await el('confirm').inputValue(), '');
  await fit();
  await accessibility();
  const [download] = await Promise.all([page.waitForEvent('download'), el('download').click()]);
  const bytes = readFileSync(await download.path());
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  for (const [value, code] of [
    [undefined, 1],
    ['incorrect-test-password', 2],
    [password, 0],
  ]) {
    const task = getDocument({
      data: new Uint8Array(bytes),
      password: value,
      useSystemFonts: true,
    });
    try {
      if (code)
        await assert.rejects(
          task.promise,
          (e) => e.name === 'PasswordException' && e.code === code,
        );
      else {
        const pdf = await task.promise;
        assert.equal(pdf.numPages, 2);
        for (const i of [1, 2]) {
          const p = await pdf.getPage(i);
          const content = await p.getTextContent();
          assert.equal(content.items.map((x) => x.str).join(''), 'Application ' + i);
        }
        const annotations = await (await pdf.getPage(1)).getAnnotations();
        assert.equal(annotations.find((a) => a.fieldName === 'City')?.fieldValue, 'Pune');
      }
    } finally {
      await task.destroy();
    }
  }
  await page.locator('#protect-download + .keep-result button').click();
  await page.locator('#protect-download + .keep-result a').click();
  assert.equal(await page.locator('#saved-items select').count(), 0);
  assert.match(await page.locator('#saved-items').innerText(), /protected.pdf/);
  await page.goto(origin + '/tools/protect-pdf/');
  await el('picker').setInputFiles({ ...input, buffer: bytes });
  await el('status')
    .filter({ hasText: /Password-protected/ })
    .waitFor({ timeout: 45000 });
  assert(await el('run').isDisabled());
  await page.goto(origin);
  await page.locator('#picker').setInputFiles(input);
  await page.locator('#workspace-protect').click();
  await el('image').waitFor({ timeout: 45000 });
  await fill(password);
  await page.goBack();
  assert.equal(await el('password').inputValue(), '');
  assert.equal(await el('confirm').inputValue(), '');
  console.log(
    'Protected PDF: password checks, pages, form values, cancellation, navigation and Workspace passed.',
  );
}
