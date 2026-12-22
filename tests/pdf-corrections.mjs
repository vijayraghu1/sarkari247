import { PDFDocument } from 'pdf-lib';
import assert from 'node:assert/strict';
import console from 'node:console';
import { readFileSync, writeFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';

export async function correctionChecks(page, origin, fit, accessibility, save = false) {
  const el = (id) => page.locator('#' + id);
  const click = (id) => el(id).click({ timeout: 45000 });
  const rect = () => el('ink-layer').boundingBox();
  const start = async (buffer) => {
    await page.goto(origin + '/tools/pdf-editor/');
    await el('pages-picker').setInputFiles({
      name: 'sample.pdf',
      mimeType: 'application/pdf',
      buffer,
    });
    await el('ink-layer').waitFor({ timeout: 45000 });
  };
  async function download() {
    await click('pages-run');
    await el('pages-download').waitFor({ timeout: 45000 });
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      el('pages-download').click({ noWaitAfter: true }),
    ]);
    return readFileSync(await dl.path());
  }
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.goto(origin + '/tools/pdf-editor/');
  const data = await page.evaluate(() => {
    const c = globalThis.document.createElement('canvas');
    c.width = 1300;
    c.height = 420;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 1300, 420);
    ctx.fillStyle = 'black';
    ctx.font = '88px Arial';
    ctx.fillText('EXAM RESULT 2026', 85, 200);
    return c.toDataURL().split(',')[1];
  });
  const pdf = await PDFDocument.create();
  pdf
    .addPage([650, 210])
    .drawImage(await pdf.embedPng(Buffer.from(data, 'base64')), { width: 650, height: 210 });
  pdf.addPage([400, 500]).drawText('Original page');
  await start(Buffer.from(await pdf.save()));
  await el('ink-layer').click({ position: { x: 85, y: 200 } });
  await el('ink-text').fill('Approved');
  await el('ink-text').press('Enter');
  await page.locator('[data-ink=select]').click();
  await el('ink-layer').click({ position: { x: 95, y: 194 } });
  const box = () => el('ink-selection').boundingBox();
  const grip = page.locator('#ink-selection [data-grip="se"]');
  await grip.waitFor();
  const before = await box(),
    g = await grip.boundingBox();
  await page.mouse.move(g.x + 9, g.y + 9);
  await page.mouse.down();
  await page.mouse.move(g.x + 75, g.y + 18, { steps: 5 });
  await page.mouse.up();
  const after = await box();
  assert(after.width > before.width + 30);
  assert(Math.abs(before.x - after.x) < 2);
  await click('ink-undo');
  await el('ink-layer').press('Enter');
  assert(Math.abs((await box()).width - before.width) < 2);
  await el('ink-layer').press('=');
  assert((await box()).width > before.width);
  const panel = await el('ink-view').boundingBox(),
    bar = await el('ink-content').boundingBox(),
    initial = await rect();
  const prevented = await el('ink-layer').evaluate(
    (n) =>
      !n.dispatchEvent(
        new globalThis.WheelEvent('wheel', {
          ctrlKey: true,
          bubbles: true,
          cancelable: true,
          deltaY: -110,
          clientX: 350,
          clientY: 200,
        }),
      ),
  );
  assert(prevented);
  assert((await rect()).width > initial.width);
  await page.keyboard.press('Control+=');
  assert((await rect()).width > initial.width * 1.3);
  assert.deepEqual(await el('ink-content').boundingBox(), bar);
  assert.deepEqual(await el('ink-view').boundingBox(), panel);
  await fit();
  await el('ink-zoom').selectOption('width');
  await click('ink-ocr');
  await click('scan-run');
  await el('scan-list').filter({ hasText: '2026' }).waitFor({ timeout: 90000 });
  await page.locator('#scan-hits [title="2026"]').click();
  assert.equal(await el('scan-text').inputValue(), '2026');
  await el('scan-text').fill('2027');
  assert(await el('scan-done').isDisabled());
  await click('scan-undo');
  assert.equal(await el('scan-text').inputValue(), '2026');
  await el('scan-text').fill('2027');
  await click('scan-apply');
  await click('scan-undo');
  assert.equal(await el('scan-text').inputValue(), '2026');
  await el('scan-text').fill('2027');
  await click('scan-apply');
  await fit();
  await accessibility();
  if (save) await page.screenshot({ path: 'test-results/scan-panel.png' });
  await click('scan-done');
  await el('scan-editor').waitFor({ state: 'hidden', timeout: 45000 });
  const first = await download();
  if (save) writeFileSync('test-results/ocr-first.pdf', first);
  await page.setViewportSize({ width: 360, height: 820 });
  await start(first);
  await click('ink-ocr');
  await el('scan-list').filter({ hasText: '2027' }).waitFor({ timeout: 45000 });
  await el('scan-find').fill('2027');
  assert.equal(await el('scan-text').inputValue(), '2027');
  await el('scan-text').fill('2028');
  await click('scan-apply');
  await fit();
  await accessibility();
  if (save) await page.screenshot({ path: 'test-results/scan-phone.png' });
  await click('scan-done');
  await el('scan-editor').waitFor({ state: 'hidden', timeout: 45000 });
  const second = await download();
  if (save) writeFileSync('test-results/ocr-second.pdf', second);
  assert.equal((await PDFDocument.load(second)).getPageCount(), 2);
  await page.goto(origin + '/tools/pdf-to-text/');
  await el('pages-picker').setInputFiles({
    name: 'result.pdf',
    mimeType: 'application/pdf',
    buffer: second,
  });
  const text = (await download()).toString('utf8');
  assert.match(text, /2028/);
  assert.doesNotMatch(text, /2026|2027/);
  assert.match(text, /Original page/);
  console.log('Annotation resizing, local zoom and OCR corrections with searchable export passed.');
}
