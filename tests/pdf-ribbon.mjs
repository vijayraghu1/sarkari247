import { PDFDocument as PDF, PDFName, PDFString, degrees } from 'pdf-lib';
import { readFileSync } from 'node:fs';
import { Buffer as Buf } from 'node:buffer';
import { TextEncoder } from 'node:util';
import console from 'node:console';
import assert from 'node:assert/strict';
export async function ribbonChecks(page, origin, fit, accessibility) {
  await page.setViewportSize({ width: 1366, height: 810 });
  await page.goto(origin + '/tools/pdf-editor/');
  await page.locator('#pages-sample').click();
  await page.locator('#ink-stage').waitFor();
  await page.locator('#ink-thumbs img').first().waitFor();
  const tab = (key) => page.locator('.rb-tabs').getByText(key, { exact: true }).click(),
    btn = (key) => page.locator('.rb-belt [data-action="' + key + '"]').click();
  const pop = page.locator('.rb-dialog'),
    hide = () => pop.getByRole('button', { name: 'Close', exact: true }).click(),
    download = async (fn) => {
      const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 18000 }), fn()]);
      return PDF.load(readFileSync(await dl.path()));
    };
  await fit();
  await accessibility();
  await page.getByRole('button', { name: 'Hide ribbon' }).click();
  assert(await page.locator('.rb-belt').isHidden());
  await tab('Comment');
  await btn('Note');
  const entry = page.locator('#ink-text');
  await entry.fill('Draft note');
  await entry.press('Enter');
  await btn('Manage comments');
  const pixels = () => page.locator('#ink-layer').evaluate((canvas) => canvas.toDataURL());
  const before = await pixels();
  await page.locator('#ink-edit').fill('Preview changes');
  assert.notEqual(await pixels(), before);
  assert.equal(await page.locator(':modal').count(), 0);
  await page.locator('#ink-done').click();
  await page.waitForFunction(
    (original) => globalThis.document.querySelector('#ink-layer').toDataURL() === original,
    before,
  );
  await page.locator('#ink-undo').click();
  await btn('Stamp');
  await entry.press('Escape');
  assert(await page.locator('#ink-manage').isDisabled());
  await btn('Hide comments');
  assert(await page.locator('#ink-layer').isHidden());
  await btn('Hide comments');
  await page.getByRole('button', { name: 'Hide all tools' }).click();
  assert(await page.locator('.rb-head').isHidden());
  await page.locator('.rb-restore').click();
  await tab('Help');
  await btn('Settings');
  await pop.getByText('Underline', { exact: true }).click();
  await hide();
  await tab('Comment');
  assert.equal(await page.locator('[data-action="Underline"]').count(), 0);
  await tab('Fill & Sign');
  await btn('Check');
  assert.match(await page.locator('#ink-info').innerText(), /1 mark/);
  await tab('Home');
  await btn('Find');
  await pop.locator('input').fill('Field notes');
  await pop.getByText(/Page 1/).click();
  await page.locator('#ink-stage').waitFor();
  await btn('Double');
  await pop.locator('img').nth(1).waitFor();
  await hide();
  await btn('Continuous');
  await pop.locator('img').nth(1).waitFor();
  await pop.getByText('Next', { exact: true }).click();
  await pop.getByText('2 / 2', { exact: true }).waitFor();
  await hide();
  await page.locator('[title="Bookmarks"]').click();
  await pop.getByText('Bookmark this page').click();
  await pop.getByText('Go to page 1').waitFor();
  await hide();
  await btn('Print');
  await pop.getByText('Open print dialog').waitFor();
  assert.equal(await pop.locator('img').count(), 2);
  await hide();
  await tab('Edit');
  await btn('Header & footer');
  await pop.getByPlaceholder('Header').fill('Report');
  assert.equal((await download(() => pop.getByText('Download copy').click())).getPageCount(), 2);
  await btn('Link');
  await pop.getByPlaceholder('Link label').fill('Website');
  await pop.getByPlaceholder('https://').fill('https://sarkari247.com/');
  assert.equal(
    (await download(() => pop.getByText('Download copy').click())).getPage(0).node.Annots().size(),
    1,
  );
  await tab('Protect');
  await btn('Signature field');
  const unsigned = await download(() => pop.getByText('Download copy').click());
  assert.equal(unsigned.getForm().getFields()[0].getName(), 'Signature');
  await tab('Fill & Sign');
  await btn('Request signature');
  await pop.getByText('Prepare request', { exact: true }).click();
  const request = await download(() =>
    pop.getByText('Download unsigned PDF', { exact: true }).click(),
  );
  assert.equal(request.getForm().getFields()[0].getName(), 'Signature');
  await hide();
  await tab('Protect');
  await btn('Password');
  await pop.getByPlaceholder('New password').fill('local-test-1234');
  await pop.getByPlaceholder('Confirm password').fill('different');
  await pop.getByText('Encrypt and download').click();
  assert.match(await pop.getByRole('alert').innerText(), /do not match/);
  await pop.getByPlaceholder('Confirm password').fill('local-test-1234');
  const [protectedCopy] = await Promise.all([
    page.waitForEvent('download', { timeout: 45000 }),
    pop.getByText('Encrypt and download').click(),
  ]);
  const bytes = readFileSync(await protectedCopy.path());
  assert((await PDF.load(bytes, { ignoreEncryption: true })).isEncrypted);
  await tab('Page');
  await page.locator('#ink-thumbs button').first().click();
  await btn('Rotate right');
  await page.locator('#ink-thumbs img').first().waitFor();
  const range = page.locator('.rb-belt').getByLabel('Page range', { exact: true });
  assert.equal(await range.inputValue(), '1');
  assert.equal(
    await page.locator('#ink-thumbs button').first().getAttribute('aria-pressed'),
    'true',
  );
  await range.fill('1');
  const extracted = await download(() => btn('Extract pages'));
  assert.equal(extracted.getPageCount(), 1);
  assert.equal(extracted.getPage(0).getRotation().angle, 90);
  page.once('dialog', (dialog) => dialog.accept());
  await btn('Delete pages');
  assert.equal(await page.locator('#ink-thumbs button').count(), 1);
  await btn('Undo pages');
  assert.equal(await page.locator('#ink-thumbs button').count(), 2);
  assert.equal(await range.inputValue(), '1');
  await tab('Protect');
  await page.locator('#ink-stage').waitFor();
  await btn('Mark redaction');
  const area = await page.locator('#ink-layer').boundingBox();
  await page.mouse.move(area.x + 40, area.y + 30);
  await page.mouse.down();
  await page.mouse.move(area.x + 130, area.y + 60, { steps: 5 });
  await page.mouse.up();
  page.once('dialog', (dialog) => dialog.accept());
  const flat = await download(() => btn('Export redacted'));
  assert.equal(flat.getPageCount(), 2);
  assert(!flat.getPage(0).node.Resources().lookup(PDFName.of('Font'))?.keys().length);
  await page.setViewportSize({ width: 320, height: 740 });
  await fit();
  await accessibility();
  assert((await page.locator('#ink-view').boundingBox()).height > 300);
  console.log('Ribbon controls, views, page operations and exported PDFs passed.');
}
export async function rotationChecks(page, origin) {
  const doc = await PDF.create();
  for (const n of [0, 1]) {
    const p = doc.addPage([680, 590]);
    p.setCropBox(28, 20, 610, 550);
    p.setRotation(degrees(90));
    for (const x of [50, 315])
      for (let i = 0; i < 5; i++)
        p.drawText(
          (x === 50 ? 'Protected' : 'Editable') + ' column on this page.',
          n
            ? { x: 154 + i * 22, y: x + 20, size: 12, rotate: degrees(90) }
            : { x: x + 28, y: 441 - i * 22, size: 12 },
        );
  }
  await page.setViewportSize({ width: 1220, height: 840 });
  await page.goto(origin + '/tools/pdf-editor/');
  await page.locator('#pages-picker').setInputFiles({
    name: 'turned.pdf',
    mimeType: 'application/pdf',
    buffer: Buf.from(await doc.save()),
  });
  await page.locator('#ink-layout').click({ timeout: 45000 });
  const field = (id) => page.locator('#dc-' + id);
  await field('design').click();
  await field('analyze').click();
  await field('scope').waitFor();
  const opts = await field('scope').locator('option').allTextContents();

  assert.equal(opts.length, 5);
  const last = opts.findIndex((s) => s.includes('Page 2') && s.includes('Editable'));
  assert(last > 0);
  await field('scope').selectOption({ index: last });
  await field('copy').fill('Revised block on a rotated page. Follow the original direction.');
  await field('reflow').click();
  await field('download').waitFor({ timeout: 40000 });
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    field('download').click({ noWaitAfter: true }),
  ]);
  const bytes = readFileSync(await dl.path());
  const savedDoc = await PDF.load(bytes);
  assert.equal(savedDoc.getPage(1).getRotation().angle, 90);
  assert.equal(savedDoc.getPage(1).getCropBox().x, 28);
  await field('flow').click();
  await field('start').fill('2');
  await field('end').fill('2');
  await field('load').click();
  await page.waitForFunction(() =>
    globalThis.document.querySelector('#dc-body').value.includes('Revised'),
  );
  const output = await field('body').inputValue();
  assert(output.includes('Protected') && !output.includes('Editable'), output);
  console.log('Rotated and cropped single block edits passed.');
}
export async function blankFormChecks(page, origin) {
  const doc = await PDF.create();
  doc.addPage([450, 620]);
  const template =
    '<template xmlns="http://www.xfa.org/schema/xfa-template/3.3/"><subform name="Order" layout="tb"><pageSet><pageArea name="Sheet"><contentArea x="20pt" y="20pt" w="400pt" h="560pt"/><medium short="450pt" long="620pt"/></pageArea></pageSet><field name="Qty" w="120pt" h="30pt"><ui><numericEdit/></ui><value><integer>2</integer></value></field><field name="Total" w="120pt" h="30pt"><ui><numericEdit/></ui><calculate><script contentType="application/x-javascript">let n=0;for(let i=0;i&lt;3;i++){n+=Qty.rawValue;}this.rawValue=n;</script></calculate></field></subform></template>';
  doc
    .getForm()
    .acroForm.dict.set(
      PDFName.of('XFA'),
      doc.context.obj([
        PDFString.of('template'),
        doc.context.register(doc.context.flateStream(new TextEncoder().encode(template))),
      ]),
    );
  const open = async (bytes) => {
    await page.goto(origin + '/tools/pdf-editor/');
    await page
      .locator('#pages-picker')
      .setInputFiles({ name: 'blank.pdf', mimeType: 'application/pdf', buffer: Buf.from(bytes) });
    await page.locator('#dc-field-0').waitFor({ timeout: 30000 });
  };
  await open(await doc.save({ updateFieldAppearances: false }));
  assert.equal(await page.locator('#dc-field-0').inputValue(), '2');
  await page.locator('#dc-field-0').fill('7');
  await page
    .locator('.dc-form-note')
    .filter({ hasText: 'XFA page layout' })
    .waitFor({ timeout: 25000 });
  assert.equal(await page.locator('[data-answer="1"]').innerText(), '21');
  await page.locator('#dc-save').click();
  await page.locator('#dc-download').waitFor({ timeout: 30000 });
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#dc-download').click({ noWaitAfter: true }),
  ]);
  await open(readFileSync(await dl.path()));
  assert.equal(await page.locator('#dc-field-0').inputValue(), '7');
  console.log('Template-only XFA, layout, bounded loops and save/reopen passed.');
}
