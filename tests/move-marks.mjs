import { PDFDocument } from 'pdf-lib';
import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import console from 'node:console';

export async function moveChecks(page, origin, fit, accessibility, touch = false) {
  const doc = await PDFDocument.create();
  doc.addPage([400, 500]);
  doc.addPage([400, 500]);
  await page.setViewportSize({ width: 320, height: 860 });
  await page.goto(origin + '/tools/pdf-editor/');
  await page.locator('#pages-picker').setInputFiles({
    name: 'notes.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await doc.save()),
  });
  const el = (id) => page.locator('#ink-' + id);
  const tool = (name) => page.locator('[data-ink="' + name + '"]').click();
  const layer = el('layer');
  await layer.waitFor({ timeout: 45000 });
  const rect = async () => layer.boundingBox();
  const box = async () => el('selection').boundingBox();
  const near = (n, want) => assert(Math.abs(n - want) < 2, n + ' vs ' + want);
  async function drag(x, y, dx, dy, cancel = false) {
    const r = await rect();
    await page.mouse.move(r.x + x, r.y + y);
    await page.mouse.down();
    await page.mouse.move(r.x + x + dx, r.y + y + dy, { steps: 5 });
    if (cancel) await page.keyboard.press('Escape');
    await page.mouse.up();
  }
  await tool('text');
  await layer.click({ position: { x: 32, y: 40 } });
  await el('text').fill('Approved');
  await el('text').press('Enter');
  for (const [i, name] of ['highlight', 'box', 'ellipse', 'pen', 'sign'].entries()) {
    await tool(name);
    await drag(24, 80 + i * 45, 75, 22);
  }
  await tool('select');
  await fit();
  const start = await rect();
  for (let i = 0; i < 5; i++) {
    await drag(60, 91 + i * 45, 95, 4);
    assert.match(await el('info').innerText(), new RegExp('Mark ' + (i + 2) + ' selected'));
    near((await box()).x - start.x, 119);
    await el('manage').click();
    assert.equal(await el('list').inputValue(), String(i + 1));
    await el('done').click();
  }
  await drag(36, 37, 80, 0);
  near((await box()).x - start.x, 112);
  await el('undo').click();
  await layer.click({ position: { x: 36, y: 37 } });
  near((await box()).x - start.x, 32);
  await el('redo').click();
  await layer.click({ position: { x: 116, y: 37 } });
  near((await box()).x - start.x, 112);
  await layer.press('Shift+ArrowRight');
  near((await box()).x - start.x, 122);
  await layer.press('Escape');
  assert(await el('selection').isHidden());
  await layer.press('Enter');
  near((await box()).x - start.x, 122);
  await drag(126, 37, 45, 80, true);
  await el('manage').click();
  await el('select').click();
  near((await box()).x - start.x, 122);
  await page.screenshot({ path: 'test-results/move-mobile.png' });
  if (touch) {
    const session = await page.context().newCDPSession(page);
    for (const [type, dx] of [
      ['touchStart', 0],
      ['touchMove', 10],
      ['touchMove', 30],
      ['touchEnd', 30],
    ]) {
      await session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x: start.x + 126 + dx, y: start.y + 37 }],
      });
    }
    await session.detach();
    near((await box()).x - start.x, 152);
    await el('undo').click();
  }
  await el('page').selectOption('2');
  await layer.waitFor();
  assert(await el('selection').isHidden());
  await el('page').selectOption('1');
  await layer.waitFor();
  await el('undo').click();
  await layer.press('Enter');
  near((await box()).x - start.x, 112);
  await el('redo').click();
  await layer.press('Enter');
  near((await box()).x - start.x, 122);
  await layer.press('Escape');
  await page.setViewportSize({ width: 1366, height: 900 });
  await el('zoom').selectOption('100');
  await layer.focus();
  await layer.press('Enter');
  const r = await rect();
  near((await box()).x - r.x, (122 * r.width) / start.width);
  await drag((126 * r.width) / start.width, (37 * r.height) / start.height, 20, 35);
  await fit();
  await accessibility();
  await page.screenshot({ path: 'test-results/move-desktop.png' });
  await page.locator('#pages-run').click();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#pages-download').click(),
  ]);
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = getDocument({
    data: new Uint8Array(readFileSync(await file.path())),
    useSystemFonts: true,
  });
  try {
    const pdf = await task.promise;
    const items = (await (await pdf.getPage(1)).getTextContent()).items;
    assert.equal(items.length, 1);
    assert.equal(items[0].str, 'Approved');
    near(items[0].transform[4], 400 * (122 / start.width + 20 / r.width));
    near(items[0].transform[5], 500 * (1 - 40 / start.height - 35 / r.height));
  } finally {
    await task.destroy();
  }
  await el('layer').press('ArrowUp');
  assert(await page.locator('#pages-download').isHidden());
  console.log(
    'Six mark types, drag, undo/redo, cancel, keyboard, pages, zoom and saved coordinates passed.',
  );
}
