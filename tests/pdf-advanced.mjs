import {
  PDFDocument as PD,
  PDFName as N,
  PDFBool as Bool,
  StandardFonts as Type,
  rgb as color,
} from 'pdf-lib';
import { Buffer as B } from 'node:buffer';
import { TextEncoder } from 'node:util';
import console from 'node:console';
import assert from 'node:assert/strict';
export async function advancedChecks(page, origin, fit, accessibility, save = false) {
  const booklet = await PD.create();
  const font = await booklet.embedFont(Type.Helvetica);
  for (const n of [1, 2]) {
    const p = booklet.addPage([590, 700]);
    p.drawRectangle({ x: 18, y: 244, width: 549, height: 364, color: color(0.9, 0.95, 0.99) });
    p.drawText('Report section ' + n, { x: 40, y: 644, size: 21 });
    for (const x of [40, 320])
      for (let i = 0; i < 6; i++) {
        const left = (x === 40 ? 'Left' : 'Right') + ' column ' + n;
        p.drawText(left, { x, y: 540 - i * 22, size: 12, font });
        p.drawText('remains in position', {
          x: x + font.widthOfTextAtSize(left, 12) + 3,
          y: 540 - i * 22,
          size: 12,
          font,
        });
      }
  }
  await page.setViewportSize({ width: 1240, height: 855 });
  await page.goto(origin + '/tools/pdf-editor/');
  await page.locator('#pages-picker').setInputFiles({
    name: 'booklet.pdf',
    mimeType: 'application/pdf',
    buffer: B.from(await booklet.save()),
  });
  await page.locator('#ink-layout').click({ timeout: 45000 });
  const field = (id) => page.locator('#dc-' + id);
  await field('design').click();
  await field('first').fill('2');
  await field('analyze').click();
  await page.waitForFunction(() => !globalThis.document.querySelector('#dc-copy').disabled);
  const body = await field('copy').inputValue();
  assert(
    body.includes('Left column 2 remains') &&
      !body.includes('column 1') &&
      body.lastIndexOf('Left') < body.indexOf('Right'),
    body,
  );
  await field('copy').fill('A new paragraph in the report. '.repeat(9) + 'End.');
  await field('reflow').click();
  await field('download').waitFor({ timeout: 45000 });
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    field('download').click({ noWaitAfter: true }),
  ]);
  const fs = await import('node:fs');
  if (save) fs.writeFileSync('test-results/complex-layout.pdf', fs.readFileSync(await dl.path()));
  await field('flow').click();
  await field('start').fill('1');
  await field('end').fill('2');
  await field('load').click();
  await page.waitForFunction(() =>
    globalThis.document.querySelector('#dc-body').value.includes('End.'),
  );
  const t = await field('body').inputValue();
  assert(t.includes('column 1') && !t.includes('column 2') && t.includes('Report section 2'), t);
  console.log('Multi-object, two-column reflow and page ranges passed.');
  const f = await PD.create();
  f.addPage([480, 650]);
  f.catalog.set(N.of('NeedsRendering'), Bool.True);
  const xml =
    '<xdp:xdp xmlns:xdp="http://ns.adobe.com/xdp/"><template xmlns="http://www.xfa.org/schema/xfa-template/3.3/"><subform name="Invoice" layout="tb"><pageSet><pageArea name="Sheet"><contentArea x="20pt" y="20pt" w="440pt" h="610pt"/><medium short="480pt" long="650pt"/></pageArea></pageSet><subform layout="position" w="430pt" h="250pt"><draw name="Header" x="10pt" y="5pt" w="400pt" h="40pt"><font size="22pt" weight="bold"/><value><text>Invoice summary</text></value></draw>' +
    ['Qty', 'Price', 'Total']
      .map(
        (name, i) =>
          '<field name="' +
          name +
          '" x="10pt" y="' +
          (70 + 50 * i) +
          'pt" w="360pt" h="28pt"><ui><textEdit/></ui><caption reserve="120pt"><value><text>' +
          name +
          '</text></value></caption>' +
          (i === 2
            ? '<calculate><script contentType="application/x-javascript">const subtotal = Number(Qty.rawValue) * Price.rawValue; if (subtotal >= 50) { let net = subtotal * 0.9; this.rawValue = net.toFixed(2); } else { this.rawValue = subtotal.toFixed(2); }</script></calculate>'
            : '') +
          '</field>',
      )
      .join('') +
    '</subform></subform></template><xfa:datasets xmlns:xfa="http://www.xfa.org/schema/xfa-data/1.0/"><xfa:data><Invoice><Qty>2</Qty><Price>15</Price><Total>30</Total></Invoice></xfa:data></xfa:datasets></xdp:xdp>';
  f.getForm().acroForm.dict.set(
    N.of('XFA'),
    f.context.register(f.context.flateStream(new TextEncoder().encode(xml))),
  );
  await page.setViewportSize({ width: 1200, height: 830 });
  await page.goto(origin + '/tools/pdf-editor/');
  await page.locator('#pages-picker').setInputFiles({
    name: 'xfa.pdf',
    mimeType: 'application/pdf',
    buffer: B.from(await f.save({ updateFieldAppearances: false })),
  });
  await page.locator('#dc-field-0').fill('3');
  await page.locator('#dc-preview .dc-answer').first().waitFor();
  await page
    .locator('.dc-form-note')
    .filter({ hasText: 'XFA page layout' })
    .waitFor({ timeout: 30000 });
  const total = page.locator('[data-answer="2"]');
  assert.equal(await total.innerText(), '45.00');
  await fit();
  await accessibility();
  await page.locator('[data-answer="0"]').click();
  assert(await page.locator('#dc-field-0').evaluate((a) => a.ownerDocument.activeElement === a));
  await page.locator('#dc-field-0').fill('4');
  assert.equal(await total.innerText(), '54.00');
  await page.setViewportSize({ width: 375, height: 800 });
  await fit();
  await accessibility();
  await page.locator('#dc-save').click();
  await page.locator('#dc-download').waitFor({ timeout: 30000 });
  await page
    .locator('.dc-form-note')
    .filter({ hasText: 'XFA page layout' })
    .waitFor({ timeout: 30000 });
  assert.equal(await total.innerText(), '54.00');
  if (save) await page.screenshot({ path: 'test-results/xfa-live.png' });
  console.log('XFA page layout, preview, local script branches, mobile and apply passed.');
}
