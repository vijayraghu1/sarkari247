import { PDFDocument } from 'pdf-lib';
import { readFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';

export async function studioChecks(page, origin, fit, accessibility) {
  const assets = [];
  const collect = (req) => {
    if (req.url().includes('/pdf-studio/engine-')) assets.push(req.url());
  };
  page.on('request', collect);
  try {
    await page.setViewportSize({ width: 360, height: 780 });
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
    await page.locator('#studio-more').waitFor({ timeout: 90000 });
    assert(assets.some((url) => url.endsWith('app-13.js')));
    assert(!assets.some((url) => /recognition|detection|ocr-/.test(url)));
    await fit();
    // The pinned release draws its controls on a WebGL canvas. Draw a stroke in the
    // displayed document, then inspect the actual PDF produced by its Save command.
    await page.waitForTimeout(2200);
    await page.locator('#pdfcraft').focus();
    await page.keyboard.press('Control+f');
    await page.locator('#sr-query').fill('Sarkari247');
    await page.locator('#sr-text mark').first().waitFor({ timeout: 30000 });
    await page
      .locator('#sr-text mark')
      .first()
      .evaluate((node) => globalThis.getSelection().selectAllChildren(node));
    await page.locator('#sr-highlight').click();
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
                const { localModel } = await import('/pdf-studio/engine-0.23.2/host.js');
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
