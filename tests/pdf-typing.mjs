import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync, writeFileSync } from 'node:fs';
import { PDFDocument, StandardFonts } from 'pdf-lib';

export async function typingChecks(page, origin, fit, accessibility, save = false) {
  const el = (id) => page.locator('#' + id);
  const open = async (buffer) => {
    await page.goto(origin + '/tools/pdf-editor/');
    await el('pages-picker').setInputFiles({
      name: 'type.pdf',
      mimeType: 'application/pdf',
      buffer,
    });
    await el('ink-layer').waitFor({ timeout: 45000 });
  };
  const choose = async (word) => {
    await page.locator('#object-hits button[title="' + word + '"]').click({ timeout: 45000 });
    assert.equal(await el('object-font').inputValue(), 'original');
    return el('object-font').locator('option:checked').textContent();
  };
  const doc = await PDFDocument.create();
  doc.addPage([480, 600]).drawText('Old title', {
    x: 64,
    y: 510,
    size: 28,
    font: await doc.embedFont(StandardFonts.TimesRomanBoldItalic),
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(Buffer.from(await doc.save()));
  const layer = el('ink-layer'),
    text = el('ink-text');
  const add = async () => {
    await page.locator('[data-ink="text"]').click();
    await layer.click({ position: { x: 110, y: 220 } });
    assert(await text.evaluate((n) => n === n.ownerDocument.activeElement));
  };
  await add();
  await text.fill('x'.repeat(120));
  assert.equal(await text.getAttribute('aria-invalid'), 'true');
  await text.press('Enter');
  assert(await text.isVisible());
  await text.fill('Discard');
  await text.press('Escape');
  assert(await el('pages-run').isDisabled());
  await add();
  await page.keyboard.type('Sample');
  if (save) await page.screenshot({ path: 'test-results/caret.png' });
  await text.press('Enter');
  assert(await el('ink-selection').isVisible());
  await el('ink-font').selectOption('Courier-Bold');
  await el('ink-pt').fill('20');
  await el('ink-pt').press('Enter');
  const rect = await el('ink-selection').boundingBox();
  await page.mouse.dblclick(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await text.fill('Typed here');
  await text.press('Enter');
  await fit();
  await accessibility();
  await el('ink-content').click();
  assert.match(await choose('Old title'), /Times-BoldItalic/);
  await el('object-text').fill('New title');
  await el('object-size').fill('32');
  await el('object-apply').click();
  await el('object-info')
    .filter({ hasText: /Preview updated|original font|Could not/ })
    .waitFor({ timeout: 45000 });
  assert.match(await el('object-info').innerText(), /Preview updated/);
  assert.match(await choose('New title'), /Times-BoldItalic/);
  await el('object-done').click();
  await el('pages-run').click();
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    el('pages-download').click({ noWaitAfter: true }),
  ]);
  const bytes = readFileSync(await dl.path());
  if (save) writeFileSync('test-results/typed.pdf', bytes);
  await open(bytes);
  await el('ink-content').click();
  assert.match(await choose('New title'), /Times-BoldItalic/);
  assert.equal(Number(await el('object-size').inputValue()), 32);
  assert.match(await choose('Typed here'), /Courier-Bold/);
  assert.equal(Number(await el('object-size').inputValue()), 20);
  await el('object-cancel').click();
  if (page.context().browser()?.browserType().name() === 'chromium') {
    // Chromium embeds just the characters used on the page.
    const sample = await page.context().newPage();
    await sample.setContent('<div style="font:32px Georgia">Bright</div>');
    const subset = await sample.pdf();
    await sample.close();
    await open(subset);
    await el('ink-content').click();
    const source = await choose('Bright');
    await el('object-text').fill('right');
    await el('object-apply').click();
    await el('object-info').filter({ hasText: 'Preview updated' }).waitFor({ timeout: 45000 });
    assert.equal(await choose('right'), source);
    await el('object-text').fill('BrightZ');
    await el('object-apply').click();
    await el('object-info').filter({ hasText: 'Choose another font' }).waitFor({ timeout: 45000 });
    assert.match(await el('object-list').textContent(), /right/);
    assert.equal(await el('object-text').inputValue(), 'BrightZ');
    await el('object-font').selectOption('Helvetica');
    await el('object-apply').click();
    await el('object-info').filter({ hasText: 'Preview updated' }).waitFor({ timeout: 45000 });
    assert.match(await choose('BrightZ'), /Helvetica/);
    await el('object-cancel').click();
  }
}
