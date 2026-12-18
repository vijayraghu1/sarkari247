// This test loads only synthetic documents and does not register any PDF functionality in the site.
import assert from 'node:assert/strict';
import console from 'node:console';
import { readFileSync } from 'node:fs';
import { URL, fileURLToPath } from 'node:url';
import { argv } from 'node:process';
import { chromium, firefox } from 'playwright';
const origin = 'https://pdf-pilot.invalid';
const browser = argv.includes('--firefox')
  ? await firefox.launch()
  : await chromium.launch({ channel: 'chrome' });
const paths = new Map([
  ['/pdf.mjs', 'pdfjs-dist/build/pdf.min.mjs'],
  ['/worker.mjs', 'pdfjs-dist/build/pdf.worker.min.mjs'],
  ['/writer.mjs', 'pdf-lib/dist/pdf-lib.esm.min.js'],
]);
const blocked = [];
const headers = {
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; worker-src 'self'; connect-src 'none'; object-src 'none'",
};
try {
  const page = await browser.newPage();
  await page.context().route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin && url.pathname === '/')
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><title>Local PDF pilot</title>',
        headers,
      });
    const path = paths.get(url.pathname);
    if (url.origin !== origin || !path) {
      blocked.push(url.pathname);
      return route.abort();
    }
    return route.fulfill({
      headers,
      contentType: 'text/javascript',
      path: fileURLToPath(new URL('node_modules/' + path, import.meta.url)),
    });
  });
  await page.goto(origin);
  const report = await page.evaluate(
    async (locked) => {
      const pdf = await import('/pdf.mjs');
      const lib = await import('/writer.mjs');
      pdf.GlobalWorkerOptions.workerSrc = '/worker.mjs';
      const config = (data) => ({
        data: data.slice(),
        stopAtErrors: true,
        disableWorkerRendering: true,
        enableXfa: false,
        useWasm: false,
        disableFontFace: true,
        maxImageSize: 4_000_000,
      });
      const { PDFDocument, PDFName, rgb } = lib;
      const source = await PDFDocument.create();
      for (const color of [rgb(1, 0, 0), rgb(0, 0, 1)]) {
        source.addPage([96, 64]).drawRectangle({ x: 0, y: 0, width: 96, height: 64, color });
      }
      async function copy(bytes, indices) {
        const original = await PDFDocument.load(bytes);
        const out = await PDFDocument.create();
        for (const page of await out.copyPages(original, indices)) out.addPage(page);
        return out.save();
      }
      const bytes = await source.save();
      const reversed = await copy(bytes, [1, 0]);
      const task = pdf.getDocument(config(reversed));
      const doc = await task.promise;
      const pixels = [];
      for (let i = 1; i <= doc.numPages; i++) {
        const p = await doc.getPage(i);
        const canvas = globalThis.document.createElement('canvas');
        canvas.width = 96;
        canvas.height = 64;
        await p.render({
          canvas,
          viewport: p.getViewport({ scale: 1 }),
          annotationMode: pdf.AnnotationMode.DISABLE,
        }).promise;
        pixels.push([...canvas.getContext('2d').getImageData(45, 30, 1, 1).data]);
      }
      await task.destroy();
      // An inert URI annotation, with no script or navigation. Inspect the copied page as data only.
      const link = source.context.obj({
        Type: 'Annot',
        Subtype: 'Link',
        Rect: [1, 1, 10, 10],
        A: { S: 'URI', URI: lib.PDFString.of('https://example.invalid/fixture') },
      });
      source
        .getPage(0)
        .node.set(PDFName.of('Annots'), source.context.obj([source.context.register(link)]));
      const linked = await copy(await source.save(), [0]);
      const links = pdf.getDocument(config(linked));
      const annotations = await (await (await links.promise).getPage(1)).getAnnotations();
      const retained = annotations.some((a) => a.url === 'https://example.invalid/fixture');
      await links.destroy();
      const extra = await PDFDocument.create();
      const formPage = extra.addPage([96, 64]);
      extra
        .getForm()
        .createTextField('sample')
        .addToPage(formPage, { x: 0, y: 0, width: 40, height: 20 });
      await extra.attach(new Uint8Array([65]), 'sample.txt', { mimeType: 'text/plain' });
      const extras = pdf.getDocument(config(await extra.save()));
      const extraDoc = await extras.promise;
      const fields = await extraDoc.getFieldObjects();
      const attachments = await extraDoc.getAttachments();
      const form = !!fields,
        attachment = !!attachments;
      await extras.destroy();
      const failures = [];
      for (const data of [new Uint8Array([1, 2, 3, 4]), new Uint8Array(locked)]) {
        const request = pdf.getDocument(config(data));
        let reader = 'accepted',
          writer = 'accepted';
        try {
          await request.promise;
        } catch (error) {
          reader = error.name;
        } finally {
          await request.destroy();
        }
        try {
          await PDFDocument.load(data);
        } catch {
          writer = 'rejected';
        }
        failures.push({ reader, writer });
      }
      return { pixels, retained, form, attachment, failures };
    },
    Array.from(readFileSync(new URL('locked.pdf', import.meta.url))),
  );
  console.log(JSON.stringify(report));
  assert.deepEqual(report.pixels, [
    [0, 0, 255, 255],
    [255, 0, 0, 255],
  ]);
  assert(report.form && report.attachment);
  assert.deepEqual(report.failures, [
    { reader: 'InvalidPDFException', writer: 'rejected' },
    { reader: 'PasswordException', writer: 'rejected' },
  ]);
  assert.deepEqual(blocked, []);
  console.log('Restricted static rendering works. PDF editing release remains on hold.');
} finally {
  await browser.close();
}
