import assert from 'node:assert/strict';
import { TextEncoder } from 'node:util';
import { PDFDocument, PDFName, PDFString, rgb, decodePDFRawStream } from 'pdf-lib';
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
    for (const y of [440, 390, 340, 290, 240]) line(40, y, 440, y);
    line(175, 265, 440, 265);
    for (const x of [40, 300, 440]) line(x, 240, x, 440);
    line(175, 240, 175, 390);
    for (const [x, y, s] of [
      [54, 411, 'Combined heading'],
      [315, 410, 'Cost'],
      [54, 362, 'One'],
      [310, 362, '72'],
      [54, 310, 'Two'],
      [184, 318, 'wrapped'],
      [184, 301, 'value'],
      [310, 310, '95'],
      [54, 260, 'Group'],
      [184, 273, 'Pen'],
      [310, 273, '2'],
      [184, 248, 'Ink'],
      [310, 248, '7'],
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
    assert.equal(await row.nth(3).locator('td').first().getAttribute('rowspan'), '2');
    await row.nth(3).locator('input').first().click();
    await el('split').click();
    assert.equal(await row.nth(4).locator('td').count(), 3);
    await el('deeper').click();
    assert.equal(await row.nth(4).locator('td').count(), 2);
    await el('apply').click();
    await el('download').waitFor();
    const tableBytes = await download();
    if (save) writeFileSync('test-results/merged-grid.pdf', tableBytes);
    assert.equal((await PDFDocument.load(tableBytes)).getPageCount(), 4);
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
  {
    const doc = await PDFDocument.create();
    const p = doc.addPage([450, 550]);
    p.drawRectangle({ x: 0, y: 460, width: 450, height: 90, color: rgb(0.11, 0.23, 0.45) });
    p.drawText('Monthly report', { x: 35, y: 490, size: 20, color: rgb(1, 1, 1) });
    p.drawText('Page 1 of 2', { x: 40, y: 18, size: 11 });
    for (let j = 0; j < 5; j++)
      p.drawText('The original report begins with the following details.', {
        x: 40,
        y: 390 - j * 22,
        size: 13,
      });
    const appendix = doc.addPage([450, 550]);
    appendix.drawText('APPENDIX', { x: 30, y: 260, size: 16 });
    appendix.drawText('Page 2 of 2', { x: 40, y: 18, size: 11 });
    await page.setViewportSize({ width: 1240, height: 850 });
    await open(doc);
    await el('design').click();
    await el('analyze').click();
    await el('copy').fill(
      'New information before the end of the monthly report. '.repeat(12) + 'FINAL',
    );
    await el('reflow').click();
    await el('download').waitFor({ timeout: 45000 });
    const kept = await download(),
      n = (await PDFDocument.load(kept)).getPageCount();
    if (save) writeFileSync('test-results/continuation.pdf', kept);
    assert(n > 3);
    await el('flow').click();
    await el('end').fill(String(n));
    await el('load').click();
    await page.waitForFunction(() =>
      globalThis.document.querySelector('#dc-body')?.value.includes('APPENDIX'),
    );
    const text = await el('body').inputValue();
    assert.equal(text.match(/Monthly report/g)?.length, n - 1);
    assert(
      text.includes('Page ' + (n - 1) + ' of ' + n) &&
        text.includes('Page ' + n + ' of ' + n) &&
        text.includes('FINAL') &&
        text.indexOf('FINAL') < text.indexOf('APPENDIX') &&
        !text.includes('original report'),
      text,
    );
    console.log('Continuation page design, numbering and appendix order passed.');
  }
  {
    const form = await PDFDocument.create();
    form.addPage([420, 560]);
    const template =
      '<template xmlns="http://www.xfa.org/schema/xfa-template/3.3/"><subform name="Invoice">' +
      '<field name="Qty"><validate><script>$ gt 0</script></validate><event activity="exit"><script contentType="application/x-javascript">Note.presence = Qty.rawValue > 2 ? "visible" : "hidden";</script></event></field>' +
      '<field name="Price"/><field name="Subtotal" access="readOnly"><calculate><script>Round(Qty * Price, 2)</script></calculate></field>' +
      '<field name="Total"><calculate><script contentType="application/x-javascript">this.rawValue = Math.round(Subtotal.rawValue * 1.2);</script></calculate></field><field name="Note"/></subform></template>';
    const xml =
      '<xdp:xdp xmlns:xdp="http://ns.adobe.com/xdp/">' +
      template +
      '<xfa:datasets xmlns:xfa="http://www.xfa.org/schema/xfa-data/1.0/"><xfa:data><Invoice><Qty>1</Qty><Price>12.5</Price><Subtotal/><Total/><Note/></Invoice></xfa:data></xfa:datasets></xdp:xdp>';
    form
      .getForm()
      .acroForm.dict.set(
        PDFName.of('XFA'),
        form.context.register(form.context.flateStream(new TextEncoder().encode(xml))),
      );
    await page.setViewportSize({ width: 390, height: 820 });
    await open(form, true);
    await el('calculations').waitFor({ timeout: 30000 });
    assert(await el('field-3').isDisabled());
    assert.equal(await el('field-3').inputValue(), '15');
    assert(await el('field-4').isHidden());
    await el('field-0').fill('0');
    assert(await el('save').isDisabled());
    await el('field-0').fill('3');
    assert(await el('field-4').isVisible());
    assert.equal(await el('field-3').inputValue(), '45');
    await el('field-4').fill('Verified');
    await el('save').click();
    await el('download').waitFor({ timeout: 30000 });
    const bytes = await download();
    if (save) writeFileSync('test-results/calculated.pdf', bytes);
    const result = await PDFDocument.load(bytes);
    const stream = result.catalog.lookup(PDFName.of('AcroForm')).lookup(PDFName.of('XFA'));
    const saved = Buffer.from(decodePDFRawStream(stream).decode()).toString();
    assert(saved.includes('<Total>45</Total>') && saved.includes('<Subtotal>37.5</Subtotal>'));
    await open(result, true);
    await el('calculations').waitFor({ timeout: 30000 });
    await fit();
    await accessibility();
    assert.equal(await el('field-4').inputValue(), 'Verified');
    await el('field-0').fill('4');
    assert.equal(await el('field-3').inputValue(), '60');
    console.log('XFA formulas, validation, visibility, download and recalculation passed.');
    const repeated = await PDFDocument.create();
    repeated.addPage([420, 560]);
    const streamOf = (s) =>
      repeated.context.register(repeated.context.flateStream(new TextEncoder().encode(s)));
    const tpl =
      '<template><subform name="Form"><subform name="Line"><occur min="1" max="3"/><field name="Units"/><field name="Rate"/><field name="Amount"><calculate><script>Units * Rate</script></calculate></field></subform><field name="Grand"><calculate><script>Sum(Line[*].Amount)</script></calculate></field></subform></template>';
    const data =
      '<datasets><data><Form><Line><Units>2</Units><Rate>5</Rate></Line><Line><Units>3</Units><Rate>7</Rate></Line></Form></data></datasets>';
    repeated
      .getForm()
      .acroForm.dict.set(
        PDFName.of('XFA'),
        repeated.context.obj([
          PDFString.of('template'),
          streamOf(tpl),
          PDFString.of('datasets'),
          streamOf(data),
        ]),
      );
    await open(repeated, true);
    await el('calculations').waitFor({ timeout: 30000 });
    assert.equal(await el('field-6').inputValue(), '31');
    await el('field-4').fill('8');
    assert.equal(await el('field-6').inputValue(), '34');
    await el('save').click();
    await el('download').waitFor({ timeout: 30000 });
    await open(await PDFDocument.load(await download()), true);
    await el('calculations').waitFor({ timeout: 30000 });
    assert.equal(await el('field-6').inputValue(), '34');
    console.log('Repeated XFA rows and missing calculated nodes passed.');
    await el('groups').getByText('Add row').click();
    await el('field-9').waitFor();
    assert(await el('groups').getByText('Add row').isDisabled());
    assert(await el('download').isHidden());
    await el('field-6').fill('2');
    await el('field-7').fill('9');
    assert.equal(await el('field-9').inputValue(), '52');
    await el('save').click();
    await el('download').waitFor({ timeout: 30000 });
    await open(await PDFDocument.load(await download()), true);
    await el('field-9').waitFor();
    assert.equal(await el('field-9').inputValue(), '52');
    page.once('dialog', (d) => d.accept());
    await el('groups').getByText('Remove last row').click();
    await el('field-9').waitFor({ state: 'detached' });
    assert.equal(await el('field-6').inputValue(), '34');
    console.log('Adding and removing repeatable subforms passed.');
  }
}
