import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync, writeFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import console from 'node:console';

export async function languageChecks(page, origin, fit, accessibility, save = false) {
  const el = (id) => page.locator('#' + id);
  const go = async (buffer, tool = 'pdf-editor') => {
    await page.goto(origin + '/tools/' + tool + '/');
    await el('pages-picker').setInputFiles({
      name: 'report.pdf',
      mimeType: 'application/pdf',
      buffer,
    });
    if (tool === 'pdf-editor') await el('ink-layer').waitFor({ timeout: 45000 });
  };
  const apply = async () => {
    await el('object-apply').click();
    await el('object-info')
      .filter({ hasText: /Preview updated|Could not|original font/ })
      .waitFor({ timeout: 45000 });
    assert.match(await el('object-info').innerText(), /Preview updated/);
  };
  const download = async () => {
    await el('pages-run').click();
    await el('pages-download').waitFor({ timeout: 45000 });
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      el('pages-download').click({ noWaitAfter: true }),
    ]);
    return readFileSync(await dl.path());
  };
  const doc = await PDFDocument.create();
  doc.addPage([540, 660]).drawText('Original', { x: 55, y: 602, size: 22 });
  await page.setViewportSize({ width: 1280, height: 930 });
  await go(Buffer.from(await doc.save()));
  const lines = [
    'विजय रघुवंशी · शिक्षा और विज्ञान',
    'हिन्दी + English 2026',
    'বাংলা தமிழ் తెలుగు',
    'ગુજરાતી ಕನ್ನಡ ਪੰਜਾਬੀ',
    'മലയാളം ଓଡ଼ିଆ',
    'العربية اردو',
    'שלום עולם',
    '日本語 中文 한국어',
    'Français • Español • Русский',
    'ภาษาไทย',
  ];
  for (const [i, line] of lines.entries()) {
    await page.locator('[data-ink="text"]').click();
    await el('ink-layer').click({ position: { x: 85, y: 155 + i * 55 } });
    await el('ink-text').fill(line);
    await el('ink-text').press('Enter');
    assert(await el('ink-selection').isVisible(), line);
    if (i === 0) {
      await el('ink-layer').press('Control+d');
      assert.match(await el('ink-info').innerText(), /2 marks/);
      await el('ink-layer').press('Delete');
      assert.match(await el('ink-info').innerText(), /1 mark/);
    }
    if (i === 1) {
      await el('ink-manage').click();
      await el('ink-decoration').selectOption('underline');
      await el('ink-apply').click();
    }
  }
  if (save) await page.screenshot({ path: 'test-results/language-preview.png' });
  await el('ink-content').click();
  await page.locator('#object-hits button[title="Original"]').dblclick({ timeout: 45000 });
  const heading = 'नमस्ते भारत';
  await el('object-inline').fill(heading);
  await apply();
  assert(
    (await el('object-list').textContent()).includes(heading),
    await el('object-list').textContent(),
  );
  await el('object-done').click();
  const bytes = await download();
  if (save) writeFileSync('test-results/languages.pdf', bytes);
  await go(bytes);
  await el('ink-content').click();
  await el('object-list').waitFor({ timeout: 45000 });
  const objects = await el('object-list').textContent();
  for (const line of lines) assert(objects.includes(line), objects);
  if (save) await page.screenshot({ path: 'test-results/language-reopened.png' });
  await fit();
  await accessibility();
  await el('object-query').fill('विजय');
  assert.equal(await el('object-text').inputValue(), lines[0]);
  lines[0] = 'विद्यार्थी · हिन्दी परीक्षा';
  await el('object-text').fill(lines[0]);
  await apply();
  assert.equal(await el('object-text').inputValue(), lines[0]);
  await page.setViewportSize({ width: 375, height: 850 });
  await el('object-query').fill('हिन्दी');
  await el('object-next').click();
  assert.match(await el('object-count').textContent(), /2 of 2/);
  await el('object-replacement').fill('हिंदी');
  await fit();
  await el('object-replace-all').click();
  await el('object-info')
    .filter({ hasText: /Preview updated|Could not|original font/ })
    .waitFor({ timeout: 45000 });
  assert.match(await el('object-info').innerText(), /Preview updated/);
  lines[0] = lines[0].replace('हिन्दी', 'हिंदी');
  lines[1] = lines[1].replace('हिन्दी', 'हिंदी');
  await el('object-undo').click();
  await el('object-list').filter({ hasText: 'हिन्दी' }).waitFor({ timeout: 45000 });
  await el('object-redo').click();
  await el('object-list').filter({ hasText: 'हिंदी' }).waitFor({ timeout: 45000 });
  await el('object-done').click();
  const revised = await download();
  if (save) writeFileSync('test-results/revised.pdf', revised);
  await go(revised, 'pdf-to-text');
  const result = (await download()).toString('utf8');
  assert(!result.includes('विजय'));
  assert(result.includes(heading));
  assert(!result.includes('Original'));
  for (const line of lines) assert(result.includes(line), result);
  console.log('Multilingual PDF creation, reopening, editing, and text extraction passed.');
}
