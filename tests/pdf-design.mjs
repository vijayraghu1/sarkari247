import assert from 'node:assert/strict';
import { TextEncoder } from 'node:util';
import { PDFDocument, PDFName, PDFString, rgb } from 'pdf-lib';
import { Buffer } from 'node:buffer';
import { readFileSync, writeFileSync } from 'node:fs';
import console from 'node:console';

export async function designChecks(page, origin, fit, accessibility, save = false) {
  const el = (id) => page.locator('#dc-' + id);
  const open = async (doc, form = false) => {
    await page.goto(origin + '/tools/pdf-editor/');
    await page.locator('#pages-picker').setInputFiles({
      name: 'design.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from(await doc.save({ updateFieldAppearances: false })),
    });
    if (!form) await page.locator('#ink-layout').click({ timeout: 45000 });
  };
  const download = async () => {
    const [f] = await Promise.all([
      page.waitForEvent('download'),
      el('download').click({ noWaitAfter: true }),
    ]);
    return readFileSync(await f.path());
  };
  {
    const doc = await PDFDocument.create();
    for (const n of [1, 2]) {
      const p = doc.addPage([480, 580]);
      p.drawRectangle({ x: 0, y: 480, width: 480, height: 100, color: rgb(0.12, 0.32, 0.56) });
      p.drawText('Field report ' + n, { x: 35, y: 515, size: 24, color: rgb(1, 1, 1) });
      p.drawText('Footer ' + n, { x: 34, y: 20, size: 10 });
      for (let i = 0; i < 5; i++)
        p.drawText('This original line is part of the report and may be edited.', {
          x: 34,
          y: 404 - i * 24,
          size: 14,
        });
    }
    const sheet = doc.addPage([480, 580]);
    const line = (x, y, x2, y2) =>
      sheet.drawLine({ start: { x, y }, end: { x: x2, y: y2 }, thickness: 1 });
    for (const y of [440, 390, 340, 290]) line(40, y, 440, y);
    for (const x of [40, 300, 440]) line(x, 290, x, 440);
    line(175, 290, 175, 390);
    for (const [x, y, s] of [
      [54, 411, 'Combined heading'],
      [315, 410, 'Cost'],
      [54, 362, 'One'],
      [310, 362, '72'],
      [54, 310, 'Two'],
      [184, 318, 'wrapped'],
      [184, 301, 'value'],
      [310, 310, '95'],
    ])
      sheet.drawText(s, { x, y, size: 13 });
    await page.setViewportSize({ width: 1320, height: 900 });
    await open(doc);
    await el('design').click();
    await el('analyze').click();
    await el('fit')
      .filter({ hasText: '10 body lines on 2 of 3 pages' })
      .waitFor({ timeout: 60000 });
    assert.doesNotMatch(await el('copy').inputValue(), /Footer|Field report|Cost/);
    await el('copy').fill(
      'Revised text now flows from one page to the next. '.repeat(8) + 'End of report.',
    );
    await el('reflow').click();
    await el('download').waitFor({ timeout: 60000 });
    await fit();
    await accessibility();
    if (save) await page.screenshot({ path: 'test-results/preserve.png' });
    const kept = await download();
    if (save) writeFileSync('test-results/preserve.pdf', kept);
    assert.equal((await PDFDocument.load(kept)).getPageCount(), 3);
    await el('flow').click();
    await el('end').fill('2');
    await el('load').click();
    await page.waitForFunction(() =>
      globalThis.document
        .querySelector('#dc-body')
        ?.value.replace(/\s+/g, ' ')
        .includes('End of report.'),
    );
    const text = await el('body').inputValue();
    for (const s of ['Field report 1', 'Field report 2', 'Footer 1', 'Footer 2', 'Revised text'])
      assert(text.includes(s), text);
    assert(!text.includes('original line'));
    await el('table').click();
    await el('start').fill('3');
    await el('end').fill('3');
    await el('load').click();
    await el('note').filter({ hasText: 'Grid lines' }).waitFor({ timeout: 25000 });
    const row = page.locator('#dc-cells tr');
    assert.equal(await row.first().locator('td').first().getAttribute('colspan'), '2');
    assert.deepEqual(
      await row
        .nth(1)
        .locator('input')
        .evaluateAll((ns) => ns.map((n) => n.value)),
      ['One', '', '72'],
    );
    assert.equal(await row.nth(2).locator('input').nth(1).inputValue(), 'wrapped value');
    if (save) await page.screenshot({ path: 'test-results/detected.png' });
    console.log(
      'Original layout reflow, headers, footers, merged table labels, blank cells and wrapped rows passed.',
    );
  }
  {
    const raw = await page.evaluate(() => {
      const c = globalThis.document.createElement('canvas');
      c.width = 1200;
      c.height = 800;
      const ctx = c.getContext('2d');
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, 1200, 800);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#353535';
      ctx.fillStyle = '#000';
      ctx.font = '46px Arial';
      const data = [
        ['City', 'Region', 'Revenue'],
        ['Paris', 'France', '2300'],
        ['London', 'England', '1450'],
        ['Mumbai', 'India', '4400'],
      ];
      data.forEach((r, i) =>
        r.forEach((s, j) => {
          ctx.strokeRect(60 + j * 360, 90 + i * 150, 360, 150);
          ctx.fillText(s, 90 + j * 360, 180 + i * 150);
        }),
      );
      return c.toDataURL().split(',')[1];
    });
    const doc = await PDFDocument.create();
    doc
      .addPage([600, 400])
      .drawImage(await doc.embedPng(Buffer.from(raw, 'base64')), { width: 600, height: 400 });
    await open(doc);
    await page.locator('#dc-table').click();
    await page.locator('#dc-detect').selectOption('eng');
    await page.locator('#dc-load').click();
    await page.waitForFunction(() => !globalThis.document.querySelector('.dc-main').inert, null, {
      timeout: 80000,
    });
    const entries = await page
      .locator('#dc-cells input')
      .evaluateAll((ns) => ns.map((n) => n.value));
    assert.equal(entries.length, 12);
    assert(entries.includes('Mumbai'));
    console.log('Scanned table OCR passed.');
  }
  for (const hybrid of [false, true]) {
    const form = await PDFDocument.create();
    const p = form.addPage([420, 530]);
    const f = form.getForm();
    if (hybrid) {
      const field = f.createTextField('Applicant');
      field.addToPage(p, { x: 45, y: 420, width: 180, height: 28 });
      field.setText('Before');
      f.updateFieldAppearances();
    }
    const xml =
      '<xfa:datasets xmlns:xfa="http://www.xfa.org/schema/xfa-data/1.0/"><xfa:data><form><Applicant>Before</Applicant></form></xfa:data></xfa:datasets>';
    const stream = (s) =>
      form.context.register(form.context.flateStream(new TextEncoder().encode(s)));
    f.acroForm.dict.set(
      PDFName.of('XFA'),
      hybrid
        ? stream('<xdp:xdp xmlns:xdp="http://ns.adobe.com/xdp/">' + xml + '</xdp:xdp>')
        : form.context.obj([
            PDFString.of('template'),
            stream('<template><field name="Applicant"/></template>'),
            PDFString.of('datasets'),
            stream(xml),
          ]),
    );
    await page.setViewportSize({ width: 390, height: 820 });
    await open(form, true);
    await el('xfa').waitFor({ timeout: 30000 });
    assert.equal(await el('field-0').inputValue(), 'Before');
    await el('field-0').fill('मीरा & Ravi');
    await el('save').click();
    await el('download').waitFor({ timeout: 30000 });
    const bytes = await download();
    if (save) writeFileSync('test-results/xfa-' + hybrid + '.pdf', bytes);
    const result = await PDFDocument.load(bytes);
    assert(result.catalog.lookup(PDFName.of('AcroForm')).has(PDFName.of('XFA')));
    await open(result, true);
    await el('xfa').waitFor({ timeout: 30000 });
    assert.equal(await el('field-0').inputValue(), 'मीरा & Ravi');
    await fit();
    await accessibility();
  }
  console.log('Packet and hybrid XFA answer editing, download and reopening passed.');
}
