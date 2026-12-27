import { PDFDocument, PDFName } from 'pdf-lib';
import { readFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { unzipSync } from 'fflate';

export async function studioChecks(page, origin, fit, accessibility) {
  const assets = [];
  const collect = (req) => {
    if (req.url().includes('/pdf-studio/engine-')) assets.push(req.url());
  };
  page.on('request', collect);
  try {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto(origin + '/');
    const shortcut = page.locator('.studio-shortcut');
    assert.equal(await shortcut.getAttribute('href'), '/pdf-studio/#launch');
    assert((await shortcut.boundingBox()).height >= 44);
    await shortcut.click();
    await page.locator('#q-pick').waitFor();
    await fit();
    assert.equal(assets.length, 0);
    await page.locator('#studio-close').click();
    await page.locator('#studio-open').waitFor();
    assert.equal(assets.length, 0);
    await page.goto(origin + '/pdf-studio/');
    await fit();
    await accessibility();
    const upload = page.locator('#studio-picker');
    await upload.setInputFiles({
      name: 'not.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('invalid'),
    });
    await page.locator('#studio-error:not(:empty)').waitFor();
    assert.equal(assets.length, 0);
    await page.setViewportSize({ width: 1240, height: 820 });
    const pdf = await PDFDocument.create();
    pdf.addPage([500, 600]).drawText('Sarkari247 test', { x: 40, y: 380 });
    const buffer = Buffer.from(await pdf.save());
    await upload.setInputFiles({ name: 'demo.pdf', mimeType: 'application/pdf', buffer });
    const preview = page.locator('#q-paper canvas');
    await preview.waitFor();
    const width = (await preview.boundingBox()).width;
    await page.locator('#q-plus').click();
    await page.waitForFunction(
      (w) => globalThis.document.querySelector('#q-paper canvas')?.clientWidth > w,
      width,
    );
    await page.locator('#q-turn').click();
    await page.waitForFunction(() => {
      const c = globalThis.document.querySelector('#q-paper canvas');
      return c && c.width > c.height;
    });
    const [png] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('#q-png').click(),
    ]);
    assert.equal(png.suggestedFilename(), 'demo-page-1.png');
    await page.locator('#studio-read').click();
    await page.locator('#sr-query').fill('Sarkari247');
    await page.locator('#sr-text mark').first().waitFor({ timeout: 30000 });
    await page.locator('#sr-close').click();
    assert.equal(assets.length, 0);
    const part = /\/pdf-studio\/engine-[^/]+\/app-1\.js(?:\?retry=\d+)?$/;
    await page.evaluate(() => globalThis.caches.delete('studio-engine-v1'));
    let attempts = 0;
    await page.context().route(part, (route) => {
      if (++attempts === 1) return route.abort();
      return route.fulfill({
        contentType: 'text/javascript',
        path: 'dist/' + new globalThis.URL(route.request().url()).pathname.slice(1),
      });
    });
    try {
      await page.locator('#quick-edit').click();
      await page.locator('#studio-loading').waitFor();
      assert(await preview.isVisible());
      await page.locator('#studio-more').waitFor({ timeout: 90000 });
      assert.equal(attempts, 2);
    } finally {
      await page.context().unroute(part);
    }
    assert(assets.some((url) => url.endsWith('compiler.js')));
    assert(!assets.some((url) => /recognition|detection|ocr-/.test(url)));
    await fit();
    // The pinned release draws its controls on a WebGL canvas. Draw a stroke in the
    // displayed document, then inspect the actual PDF produced by its Save command.
    await page.waitForTimeout(2200);
    await page.locator('#pdfcraft').focus();
    await page.locator('#studio-read').click();
    await page.locator('#sr-query').fill('Sarkari247');
    await page.locator('#sr-text mark').first().waitFor({ timeout: 30000 });
    await page
      .locator('#sr-text mark')
      .first()
      .evaluate((node) => globalThis.getSelection().selectAllChildren(node));
    await page.locator('#sr-highlight').click();
    await page.locator('#sr-query').fill('');
    assert.equal(await page.locator('#sr-text mark').first().textContent(), 'Sarkari247');
    const [marked] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('#sr-export').click(),
    ]);
    const annotated = await PDFDocument.load(readFileSync(await marked.path()));
    assert.equal(annotated.getPage(0).node.Annots()?.size(), 1);
    await page.locator('#sr-close').click();
    await page.mouse.click(309, 388);
    await page.waitForTimeout(500);
    await page.mouse.move(436, 550);
    await page.mouse.down();
    await page.mouse.move(515, 623, { steps: 9 });
    await page.mouse.up();
    await page.getByText('Unsaved changes', { exact: true }).waitFor({ timeout: 10000 });
    const [dl] = await Promise.all([
      page.waitForEvent('download', { timeout: 18000 }),
      page.keyboard.press('Control+s'),
    ]);
    assert.equal(dl.suggestedFilename(), 'demo.pdf');
    const saved = await PDFDocument.load(readFileSync(await dl.path()));
    assert.equal(saved.getPageCount(), 1);
    assert.equal(saved.getPage(0).node.Annots()?.size(), 1);
    await page.locator('#studio-download').waitFor();
    await page.locator('#studio-read').click();
    await page.locator('#sr-query').fill('Sarkari247');
    await page.locator('#sr-text mark').first().waitFor({ timeout: 30000 });
    await page.locator('#sr-close').click();
    const [report] = await Promise.all([
      page.waitForEvent('download'),
      page.evaluate(() => {
        globalThis.document.getElementById('pdfcraft').dispatchEvent(
          new globalThis.CustomEvent('pdfcraft:save', {
            detail: {
              name: 'report.html',
              bytes: new globalThis.TextEncoder().encode('<!doctype html><title>Report</title>'),
            },
          }),
        );
      }),
    ]);
    assert.equal(report.suggestedFilename(), 'report.html');
    await page.locator('#studio-close').click();
    await page.locator('#studio-open').waitFor({ timeout: 15000 });
    assert(await page.locator('#studio-download').isHidden());
    const loaded = await page.evaluate(async () => {
      const worker = new globalThis.Worker(
        globalThis.document.querySelector('meta[name="pdfcraft-ocr-worker"]').content,
        { type: 'module' },
      );
      try {
        return await new Promise((resolve, reject) => {
          const timer = globalThis.setTimeout(
            () => reject(new Error('OCR worker timed out')),
            45000,
          );
          worker.onerror = (e) => reject(new Error(e.message));
          worker.onmessage = async (e) => {
            if (e.data.type === 'ready') {
              try {
                const { localModel } = await import('/pdf-studio/engine-0.23.2-s7/host.js');
                const get = async (name) =>
                  new Uint8Array(
                    await (await localModel('models/text-' + name + '.onnx')).arrayBuffer(),
                  );
                worker.postMessage({
                  type: 'models',
                  detection: await get('detection'),
                  recognition: await get('recognition'),
                });
              } catch (error) {
                reject(error);
              }
            } else {
              globalThis.clearTimeout(timer);
              resolve(e.data);
            }
          };
        });
      } finally {
        worker.terminate();
      }
    });
    assert.equal(loaded.type, 'loaded');
  } finally {
    page.off('request', collect);
  }
}

export async function nativeStudioChecks(page, origin, audit = false) {
  // Opt in to the upstream test bridge only inside this local, intercepted response.
  const pattern = '**/pdf-studio/engine-*/app.js';
  await page.route(pattern, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: readFileSync(
        'dist/' + new globalThis.URL(route.request().url()).pathname.slice(1),
        'utf8',
      ).replace("const ret = '';", "const ret = '?control';"),
    }),
  );
  await page.setViewportSize({ width: 1240, height: 820 });
  await page.goto(origin + '/pdf-studio/');
  const pdf = await PDFDocument.create();
  for (let i = 0; i < 6; i++)
    pdf
      .addPage([500, 600])
      .drawText(i % 2 ? 'Back sides' : 'Front sides', { x: 40, y: 380, size: 24 });
  await page.locator('#studio-picker').setInputFiles({
    name: 'native.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await pdf.save()),
  });
  await page.locator('#q-paper canvas').waitFor();
  await page.locator('#q-next').click();
  await page.locator('#q-paper canvas[aria-label="Page 2 of 6"]').waitFor();
  await page.locator('#studio-read').click();
  await page.locator('#sr-text').getByText('Back sides').waitFor();
  await page.locator('#sr-query').fill('Front');
  await page.locator('#sr-find').click();
  assert.match(await page.locator('#sr-info').innerText(), /Page 3 of 6/);
  await page.locator('#sr-close').click();
  await page.locator('#q-prev').click();
  await page.locator('#quick-edit').click();
  await page.locator('#studio-more').waitFor({ timeout: 90000 });
  await page.waitForTimeout(1800);
  const call = async (name, ...args) => {
    const result = page.evaluate(
      ([name, ...args]) => globalThis.pdfcraft[name](...args),
      [name, ...args],
    );
    await page.waitForTimeout(100);
    await page.mouse.move(51, 214);
    await page.mouse.move(52, 215);
    const response = await result;
    return response.result ?? response;
  };
  const state = () => call('docInspect', {});
  const command = (id) => call('execute', id, {});
  await page.unroute(pattern);
  const pause = (ms) => page.waitForTimeout(ms);
  if (audit) {
    const commands = JSON.stringify(await call('commands', {}));
    assert.match(commands, /help\.shortcuts/);
    assert.doesNotMatch(
      commands,
      /pdfcraft|artcraft|discord|help\.(about|github|app_page|website|check_updates)/i,
    );
    assert.doesNotMatch(await page.locator('body').innerText(), /pdfcraft|artcraft|discord/i);
    assert.equal(await page.locator('#pdfcraft').getAttribute('aria-label'), 'PDF Studio editor');
    for (const [kind, ext] of [
      ['text', 'txt'],
      ['docx', 'docx'],
      ['pptx', 'pptx'],
      ['html', 'html'],
      ['rtf', 'rtf'],
    ]) {
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 20000 }),
        (async () => {
          await command('export.' + kind);
          if (kind === 'text') {
            await pause(800);
            await page.mouse.click(857, 529);
          }
        })(),
      ]);
      assert.equal(download.suggestedFilename(), 'native.' + ext);
      const data = readFileSync(await download.path());
      if (ext === 'docx' || ext === 'pptx') {
        const files = unzipSync(data);
        assert(files[ext === 'docx' ? 'word/document.xml' : 'ppt/presentation.xml']);
      } else if (ext === 'rtf') assert(data.toString().startsWith('{\\rtf'));
      else assert.match(data.toString(), /Front sides/);
    }
    await page.locator('#studio-files summary').click();
    assert.equal(await page.locator('#studio-history a').count(), 5);
    await page.locator('#studio-files summary').click();
    await command('page.rotate');
    await pause(400);
    await command('edit.undo');
    await command('edit.redo');
    await command('page.duplicate');
    await pause(500);
    const [saved] = await Promise.all([
      page.waitForEvent('download', { timeout: 18000 }),
      command('file.save'),
    ]);
    const result = await PDFDocument.load(readFileSync(await saved.path()));
    assert.equal(result.getPageCount(), 7);
    assert.equal(result.getPage(0).getRotation().angle, 90);
    const image = await page.evaluate(() => {
      const canvas = globalThis.document.createElement('canvas');
      canvas.width = canvas.height = 80;
      canvas.getContext('2d').fillRect(0, 0, 80, 80);
      return canvas.toDataURL().split(',')[1];
    });
    for (const [id, name, mimeType, buffer] of [
      ['edit.image', 'square.png', 'image/png', Buffer.from(image, 'base64')],
      ['edit.attach', 'notes.txt', 'text/plain', Buffer.from('Sample notes')],
    ]) {
      const [picker] = await Promise.all([
        page.waitForEvent('filechooser', { timeout: 8000 }),
        command(id),
      ]);
      await picker.setFiles({ name, mimeType, buffer });
      await pause(1000);
    }
    const [edited] = await Promise.all([
      page.waitForEvent('download', { timeout: 18000 }),
      command('file.save'),
    ]);
    const updated = await PDFDocument.load(readFileSync(await edited.path()));
    assert(
      updated
        .getPages()
        .some((p) => p.node.Resources()?.lookup(PDFName.of('XObject'))?.keys().length),
    );
    const attachments = updated.catalog
      .lookup(PDFName.of('Names'))
      .lookup(PDFName.of('EmbeddedFiles'));
    assert.equal(attachments.lookup(PDFName.of('Names')).lookup(0).decodeText(), 'notes.txt');
    return;
  }
  const drag = async (x, y, end) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await pause(140);
    await page.mouse.move(end, y, { steps: 22 });
    await pause(200);
    await page.mouse.up();
    await pause(650);
  };
  await page.locator('#pdfcraft').focus();
  await page.keyboard.press('Control+f');
  await pause(550);
  await page.keyboard.type('Front', { delay: 90 });
  await pause(1400);
  const found = (await state()).active;
  assert.equal(found.text_layers, 6);
  assert.equal(found.find_hits, 3);
  assert(await page.locator('#studio-reader').isHidden());
  await page.keyboard.press('Escape');
  await pause(400);
  await page.keyboard.press('Escape');
  await pause(550);
  await page.keyboard.press('Control+Home');
  await pause(500);
  await drag(410, 481, 582);
  assert((await state()).active.text_selected);
  await page.mouse.click(695, 568);
  await pause(450);
  await page.mouse.click(309, 349);
  await pause(1200);
  const rect = (await state()).active.pages_on_screen[0].rect;
  const offset = (await page.locator('#pdfcraft').boundingBox()).y;
  const scale = (rect[2] - rect[0]) / 500;
  await drag(rect[0] + 44 * scale, offset + rect[1] + 212 * scale, rect[0] + 152 * scale);
  await page.getByText('Unsaved changes', { exact: true }).waitFor({ timeout: 5000 });
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 15000 }),
    page.keyboard.press('Control+s'),
  ]);
  const saved = await PDFDocument.load(readFileSync(await dl.path()));
  assert.equal(saved.getPageCount(), 6);
  const annots = saved.getPage(0).node.Annots();
  assert.equal(annots?.size(), 1);
  assert(annots.lookup(0).toString().includes('/Highlight'));
  await page.mouse.click(1117, 168);
  await pause(700);
  assert.equal((await state()).side_panels.side_open, false);
  await page.setViewportSize({ width: 450, height: 650 });
  await pause(850);
  assert.equal((await state()).side_panels.tools_open, false);
  await page.setViewportSize({ width: 1024, height: 576 });
  await pause(700);
  await page.keyboard.press('Control+k');
  await pause(450);
  await page.keyboard.type('speech', { delay: 60 });
  await pause(500);
  await page.keyboard.press('Enter');
  await page.locator('#sr-query').waitFor({ timeout: 12000 });
  await page.locator('#sr-close').click();
  await page.setViewportSize({ width: 1240, height: 820 });
  await pause(800);
  // A missing Hindi glyph in a Latin source used to prevent committing and saving.
  await command('edit.edit_text');
  await pause(900);
  const bounds = (await state()).active.pages_on_screen[0].rect;
  const factor = (bounds[2] - bounds[0]) / 500;
  const top = (await page.locator('#pdfcraft').boundingBox()).y + bounds[1];
  await page.mouse.click(bounds[0] + factor * 104, top + factor * 212);
  await pause(700);
  await page.keyboard.press('End');
  await page.keyboard.insertText(' ढ');
  await pause(500);
  await page.mouse.click(bounds[0] + factor * 330, top + factor * 300);
  await pause(800);
  const [mixed] = await Promise.all([
    page.waitForEvent('download', { timeout: 18000 }),
    page.keyboard.press('Control+s'),
  ]);
  const edited = await PDFDocument.load(readFileSync(await mixed.path()));
  assert.equal(edited.getPageCount(), 6);
  await page.locator('#studio-read').click();
  await page.locator('#sr-query').fill('ढ');
  await page.locator('#sr-text mark').first().waitFor({ timeout: 15000 });
  await page.locator('#sr-close').click();
  await command('ocr.recognize');
  await pause(1300);
  await page.screenshot({ path: 'test-results/recognize-native.png' });
}
export async function quickStudioChecks(page, origin) {
  const seen = [];
  const collect = (req) => seen.push(req.url());
  page.on('request', collect);
  await page.goto(origin + '/pdf-studio/');
  await page.locator('#studio-launch').click();
  await page.locator('#q-pick').waitFor();
  assert(
    !seen.some((v) =>
      /pdf\.worker.*mjs|pdf\.[\w-]+\.js|pdf-studio-(preview|write|marks|reader)|engine-/.test(v),
    ),
  );
  const doc = await PDFDocument.create();
  doc.addPage([500, 600]).drawText('Example');
  doc.addPage([500, 600]);
  await page.locator('#studio-picker').setInputFiles({
    name: 'quick.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await doc.save()),
  });
  await page.locator('#q-paper canvas').waitFor();
  assert(!seen.some((v) => /pdf-studio-(write|marks|reader)|engine-/.test(v)));
  await page.click('[data-mark="text"]');
  await page.locator('#q-label').fill('Hello Studio');
  const size = page.locator('#q-size');
  await size.fill('12');
  const overlay = page.locator('#q-paper canvas+canvas');
  await overlay.click({ position: { x: 60, y: 100 } });
  await page.locator('#q-save:enabled').waitFor();
  assert(await page.locator('#quick-edit').isDisabled());
  await page.click('#q-undo');
  assert(await page.locator('#q-save').isDisabled());
  await page.click('#q-redo');
  const selection = page.locator('.text-selection');
  const initial = (await selection.boundingBox()).width;
  await page.click('#q-grow');
  assert.equal(await size.inputValue(), '13');
  await page.click('#q-shrink');
  assert.equal(await size.inputValue(), '12');
  await size.fill('24');
  assert((await selection.boundingBox()).width > initial * 1.8);
  await page.click('#q-undo');
  assert.equal(await size.inputValue(), '12');
  await page.click('#q-redo');
  assert.equal(await size.inputValue(), '24');
  await page.click('[data-mark="pen"]');
  await page.click('[data-mark="text"]');
  await overlay.click({ position: { x: 65, y: 98 } });
  assert.equal(await size.inputValue(), '24');
  await size.fill('18');
  await page.click('#q-next');
  await page.locator('#q-paper canvas[aria-label="Page 2 of 2"]').waitFor();
  await page.click('[data-mark="highlight"]');
  const box = await overlay.boundingBox();
  await page.mouse.move(box.x + 20, box.y + 50);
  await page.mouse.down();
  await page.mouse.move(box.x + 180, box.y + 85, { steps: 5 });
  await page.mouse.up();
  assert(!seen.some((v) => /pdf-studio-write|engine-/.test(v)));
  for (const [id, count] of [
    ['save', 2],
    ['extract', 1],
  ]) {
    const [dl] = await Promise.all([
      page.waitForEvent('download', { timeout: 12000 }),
      page.click('#q-' + id),
    ]);
    const out = await PDFDocument.load(readFileSync(await dl.path()));
    assert.equal(out.getPageCount(), count);
    if (id === 'save') {
      const streams = out
        .getPage(0)
        .node.Contents()
        .asArray()
        .map((ref) => inflateSync(out.context.lookup(ref).contents).toString())
        .join(' ');
      assert.match(streams, / 18 Tf/);
      assert.equal(streams.match(/48656C6C6F2053747564696F/gi)?.length, 1);
    }
    assert(out.getPage(count - 1).node.Contents());
  }
  assert(await page.locator('#quick-edit').isEnabled());
  assert(!seen.some((v) => /engine-|pdf-studio-reader/.test(v)));

  page.off('request', collect);
}
