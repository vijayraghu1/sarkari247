import { PDFDocument, PDFName, rgb } from 'pdf-lib';
import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { unzipSync } from 'fflate';
import console from 'node:console';
export async function editingChecks(page, origin, fit, accessibility) {
  const el = (id) => page.locator('#pages-' + id);
  const file = async (name, widths, attachment = false) => {
    const doc = await PDFDocument.create();
    for (const w of widths) {
      const p = doc.addPage([w, 200]);
      p.drawRectangle({
        width: w,
        height: 200,
        color: rgb(w === 301 ? 1 : 0, 0, w === 301 ? 0 : 1),
      });
      p.drawText('Test ' + w, { x: 30, y: 120, size: 24, color: rgb(1, 1, 1) });
    }
    if (attachment) await doc.attach(new Uint8Array([65]), 'extra.txt');
    return { name, mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
  };
  const mode = (id) => el('mode').selectOption(id);
  const click = (name) => page.getByRole('button', { name, exact: true }).click();
  const done = async () => {
    await el('cancel').waitFor({ state: 'hidden', timeout: 20000 });
    assert(
      !(await el('status').getAttribute('class'))?.includes('bad'),
      await el('status').innerText(),
    );
  };
  async function download() {
    await el('run').click();
    await done();
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      el('download').click({ noWaitAfter: true }),
    ]);
    return readFileSync(await dl.path());
  }
  async function widths(bytes) {
    return (await PDFDocument.load(bytes))
      .getPages()
      .map((p) => [p.getWidth(), p.getRotation().angle]);
  }
  await page.goto(origin + '/tools/merge-pdf/');
  await el('picker').setInputFiles([
    {
      name: 'protected.pdf',
      mimeType: 'application/pdf',
      buffer: readFileSync('tests/pdf-pilot/locked.pdf'),
    },
  ]);
  await page.locator('#pages-status.bad').waitFor();
  assert(await el('run').isDisabled());
  assert.match(await el('status').innerText(), /protected.pdf/);
  await el('picker').setInputFiles([await file('one.pdf', [301, 302])]);
  await done();
  await el('picker').setInputFiles([
    await file('two.pdf', [303, 304, 305], true),
    { name: 'broken.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a PDF') },
  ]);
  await page.locator('#pages-status.bad').waitFor();
  assert.match(await el('status').innerText(), /broken.pdf/);
  assert.match(await el('files').innerText(), /attachments omitted/);
  assert.equal(await el('grid').locator('li').count(), 5);
  const merged = await download();
  assert.equal((await PDFDocument.load(merged)).catalog.get(PDFName.of('Names')), undefined);
  assert.deepEqual(
    await widths(merged),
    [301, 302, 303, 304, 305].map((w) => [w, 0]),
  );
  await mode('organize');
  await click('Move page 3 earlier');
  await click('Move page 2 earlier');
  await click('Rotate page 2');
  await click('Remove page 3');
  assert.deepEqual(await widths(await download()), [
    [303, 0],
    [301, 90],
    [304, 0],
    [305, 0],
  ]);
  await el('undo').click();
  await click('Duplicate page 1');
  assert.equal((await widths(await download())).length, 6);
  await el('undo').click();
  await el('reverse').click();
  await el('undo').click();
  await el('grid').locator('img').nth(4).waitFor();
  await el('preview').click();
  assert.equal(await el('grid').locator('img').count(), 0);
  await el('preview').click();
  await el('grid').locator('img').nth(4).waitFor();
  assert.equal(await el('grid').locator('img').count(), 5);
  for (const width of [1366, 320]) {
    await page.setViewportSize({ width, height: 860 });
    await fit();
    await page.screenshot({ path: 'test-results/organizer-' + width + '.png', fullPage: true });
  }
  await accessibility();
  await mode('annotate');
  const ink = (id) => page.locator('#ink-' + id);
  await ink('page').selectOption('2');
  await ink('layer').waitFor();
  await fit();
  await accessibility();
  await ink('layer').click({ position: { x: 28, y: 60 } });
  await ink('text').fill('Approved');
  await ink('text').press('Enter');
  assert(await el('run').isEnabled());
  await ink('undo').click();
  assert.match(await ink('info').innerText(), /0 marks/);
  assert(await el('run').isEnabled()); // Multiple files and a rotated page still need saving.
  await ink('redo').click();
  await ink('manage').click();
  await ink('edit').fill('Reviewed');
  await ink('apply').click();
  await ink('manage').click();
  assert.equal(await ink('edit').inputValue(), 'Reviewed');
  await ink('delete').click();
  assert.match(await ink('info').innerText(), /0 marks/);
  assert(await el('run').isEnabled());
  await ink('undo').click();
  await ink('undo').click();
  for (const [i, tool] of ['highlight', 'box', 'ellipse', 'pen', 'sign'].entries()) {
    await page.locator('[data-ink="' + tool + '"]').click();
    await ink('layer').scrollIntoViewIfNeeded();
    const rect = await ink('layer').boundingBox();
    await page.mouse.move(rect.x + 22, rect.y + 90 + i * 28);
    await page.mouse.down();
    await page.mouse.move(rect.x + 120, rect.y + 110 + i * 28, { steps: 6 });
    await page.mouse.up();
  }
  assert.match(await ink('info').innerText(), /6 marks/);
  await ink('page').selectOption('1');
  await ink('layer').waitFor();
  assert.match(await ink('info').innerText(), /0 marks/);
  await ink('page').selectOption('2');
  await ink('layer').waitFor();
  assert.match(await ink('info').innerText(), /6 marks/);
  await page.screenshot({ path: 'test-results/ink-mobile.png' });
  await ink('toggle').click();
  await click('View page 1');
  await ink('layer').waitFor();
  await ink('forward').click();
  await ink('layer').waitFor();
  assert.match(await ink('info').innerText(), /6 marks/);
  await page.setViewportSize({ width: 1366, height: 860 });
  await ink('thumbs').locator('img').first().waitFor();
  await ink('zoom').selectOption('fit');
  await fit();
  await accessibility();
  await page.screenshot({ path: 'test-results/ink.png' });
  await ink('more').click();
  await page.locator('[data-ink="hand"]').click();
  await ink('less').click();
  await page.setViewportSize({ width: 320, height: 860 });
  const annotated = await download();
  assert.deepEqual((await widths(annotated))[1], [301, 90]);
  await mode('layout');
  await el('range').fill('2');
  await el('paper').selectOption('a4');
  await el('margin').fill('10');
  await el('left').fill('5');
  const adjusted = await download();
  const printDoc = await PDFDocument.load(adjusted);
  assert.equal(printDoc.getPageCount(), 5);
  assert.equal(printDoc.getPage(0).getWidth(), 303);
  assert(Math.abs(printDoc.getPage(1).getWidth() - 841.89) < 0.01);
  assert.match(await el('caption').innerText(), /Page 2 .*210 × 297/);
  assert(await el('comparison').isVisible());
  await el('after').evaluate(async (img) => {
    await img.decode();
  });
  const pixels = await el('after').evaluate((img) => {
    const c = globalThis.document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    return [2, Math.floor(c.width / 2)].map((x) => [
      ...ctx.getImageData(x, Math.floor(c.height / 2), 1, 1).data,
    ]);
  });
  assert.deepEqual(pixels[0], [255, 255, 255, 255]);
  // JPEG preview compression can shift a solid red channel by a few levels.
  const [red, green, blue, alpha] = pixels[1];
  assert(red >= 250 && green <= 5 && blue <= 5 && alpha === 255);
  await fit();
  await accessibility();
  await page.setViewportSize({ width: 1366, height: 900 });
  await fit();
  await el('comparison').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/pdf-layout.png' });
  await page.setViewportSize({ width: 320, height: 860 });
  await el('margin').fill('200');
  assert(await el('download').isHidden());
  assert(await el('comparison').isHidden());
  await el('run').click();
  await page.locator('#pages-status.bad').waitFor();
  assert.match(await el('status').innerText(), /page 2/);
  await el('reset-layout').click();
  assert.equal(await el('margin').inputValue(), '0');
  await mode('split');
  await el('range').fill('0');
  assert(await el('run').isDisabled());
  assert.equal(await el('range').getAttribute('aria-invalid'), 'true');
  assert(await el('download').isHidden());
  await el('range').fill('2-3, 5');
  assert.deepEqual(await widths(await download()), [
    [301, 90],
    [302, 0],
    [305, 0],
  ]);
  await el('separate').check();
  const zip = unzipSync(await download());
  assert.equal(Object.keys(zip).length, 3);
  assert.deepEqual(await widths(zip['page-002.pdf']), [[302, 0]]);
  await mode('stamp');
  await el('mark').fill('DRAFT');
  const stamped = await download();
  assert.equal((await widths(stamped)).length, 5);
  await el('mark').fill('परीक्षण');
  await el('start').fill('5');
  assert.equal((await widths(await download())).length, 5);
  await el('comparison').waitFor();
  await mode('pdfText');
  assert.match((await download()).toString(), /Test 303[\s\S]*Test 301/);
  await mode('pdfImages');
  await el('range').fill('2');
  await el('type').selectOption('png');
  const png = await download();
  assert.equal(png.toString('ascii', 1, 4), 'PNG');
  assert(png.readUInt32BE(16) < png.readUInt32BE(20));
  await el('range').fill('1,2');
  await el('type').selectOption('jpeg');
  assert.equal(unzipSync(await download())['page-001.jpg'][0], 255);
  await mode('compressPdf');
  const compressed = await download();
  assert.deepEqual((await widths(compressed))[1], [301, 90]);
  assert.match(await el('status').innerText(), /Kept/);
  await el('clear').click();
  assert(await el('download').isHidden());
  assert.equal(await el('grid').locator('li').count(), 0);
  await mode('pdfText');
  await el('picker').setInputFiles([
    { name: 'adjusted.pdf', mimeType: 'application/pdf', buffer: adjusted },
  ]);
  await done();
  assert.match((await download()).toString(), /Test 301/);
  await el('clear').click();
  await el('picker').setInputFiles([
    { name: 'marks.pdf', mimeType: 'application/pdf', buffer: annotated },
  ]);
  await done();
  await el('range').fill('2');
  assert.match((await download()).toString(), /Approved/);
  await el('clear').click();
  await el('picker').setInputFiles([
    { name: 'stamped.pdf', mimeType: 'application/pdf', buffer: stamped },
  ]);
  await done();
  assert.match((await download()).toString(), /DRAFT/);
  await el('next').click();
  assert.match(await page.locator('#draft').inputValue(), /DRAFT/);
  await page.goto(origin + '/tools/pdf-page-organizer/');
  await el('clear').click();
  console.log(
    'Verified merge, split ZIP, undo, rotation, previews, text, stamps, PNG, JPG, scan PDF and protected input.',
  );
}
