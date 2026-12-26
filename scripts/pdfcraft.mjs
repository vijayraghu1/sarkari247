import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';
import { URL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { setTimeout as delay } from 'node:timers/promises';
import { unzipSync } from 'fflate';

export const studioPath = 'pdf-studio/engine-0.23.2/';
const archive = 'pdfcraft-web-0.23.2.zip';
const sha = 'b5e754838b000e4ad1633cfe9f73b268a3a1dc905ffcfbfdbadd530c9358dedb';
const source = 'https://github.com/storytold/pdfcraft/releases/download/v0.23.2/' + archive;
const cache = new URL('../.cache/', import.meta.url);
const checked = (b) =>
  b?.length === 49477450 && createHash('sha256').update(b).digest('hex') === sha;

async function release() {
  const file = new URL(archive, cache);
  const saved = await readFile(file).catch(() => null);
  if (checked(saved)) return saved;
  await mkdir(cache, { recursive: true });
  for (let i = 1; ; i++) {
    try {
      const res = await globalThis.fetch(source, {
        signal: globalThis.AbortSignal.timeout(300000),
      });
      if (!res.ok) throw new Error('PdfCraft release HTTP ' + res.status);
      const data = Buffer.from(await res.arrayBuffer());
      if (!checked(data)) throw new Error('Unexpected PdfCraft release digest');
      await writeFile(file, data);
      return data;
    } catch (error) {
      if (i >= 3) throw error;
      await delay(1500 * i);
    }
  }
}

const runtimeFiles = ['runtime', 'host', 'worker'];
const main = 'pdfcraft-web-4f567adfec4b02d7';
const worker = 'pdfcraft-ocr-worker-d9a7ea5f70977e3a';
const snippet = 'snippets/eframe-d31a8450ea12dfc1/inline0.js';
const chunkSize = 8 * 1024 * 1024;
export const studioParts = {
  app: 116594438,
  ocr: 3394214,
  detection: 2499479,
  recognition: 9713177,
};
export const studioFiles = [
  'licenses.txt',
  'app.js',
  'ocr.js',
  snippet,
  ...runtimeFiles.map((k) => k + '.js'),
  ...Object.entries(studioParts).flatMap(([key, length]) =>
    Array.from({ length: Math.ceil(length / chunkSize) }, (_, i) => key + '-' + i + '.js'),
  ),
];

// Keep the downloaded HTML, host configuration and unlisted paths out of the site.
// Only the two known bindings and one eframe helper ship with the verified binaries.
export async function buildStudio(dir) {
  const target = new URL(studioPath, dir);
  const pack = unzipSync(await release());
  const get = (name) => Buffer.from(pack['pdfcraft-web-0.23.2/' + name]);
  const emit = async (name, bytes) => {
    if (!studioFiles.includes(name)) throw new Error(name);
    const url = new URL(name, target);
    await mkdir(new URL('.', url), { recursive: true });
    await writeFile(url, bytes);
  };
  const licenses = Object.keys(pack)
    .map((n) => n.slice('pdfcraft-web-0.23.2/'.length))
    .filter(
      (n) =>
        !n.endsWith('/') && /^(NOTICE$|LICENSE-|ATTRIBUTION|licenses\/|models\/.*\.txt$)/.test(n),
    )
    .map((n) => n + '\n' + get(n).toString());
  await emit(
    'licenses.txt',
    [
      'PdfCraft 0.23.2 by ArtCraft and contributors',
      source,
      'Sarkari247 adapted the JavaScript bindings for on-demand loading, in-memory settings and local OCR. The WebAssembly modules and OCR models are unchanged.',
      ...licenses,
    ].join('\n\n'),
  );
  await emit(snippet, get(snippet));
  await emit('ocr.js', get(worker + '.js'));
  const glue = get(main + '.js')
    .toString()
    .replaceAll('arg0.print();', 'printSheets(arg0);')
    .replaceAll('arg0.fetch(', 'localModel(')
    .replaceAll('arg0.localStorage', 'settings')
    .replaceAll('const ret = arg1.search;', "const ret = '';");
  if (/\.fetch\(|\.localStorage|arg1\.search;/.test(glue))
    throw new Error('Review PdfCraft browser bindings');
  await emit('app.js', "import {localModel,settings,printSheets} from './host.js';\n" + glue);
  for (const name of runtimeFiles) {
    await emit(
      name + '.js',
      await readFile(new URL('./pdfcraft-' + name + '.mjs', import.meta.url)),
    );
  }
  for (const [key, file] of Object.entries({
    app: main + '_bg.wasm',
    ocr: worker + '_bg.wasm',
    detection: 'models/text-detection.onnx',
    recognition: 'models/text-recognition.onnx',
  })) {
    const data = get(file);
    if (data.length !== studioParts[key]) throw new Error(file);
    for (let start = 0; start < data.length; start += chunkSize) {
      const gzip = gzipSync(data.subarray(start, start + chunkSize));
      await emit(
        key + '-' + start / chunkSize + '.js',
        'export default "' + gzip.toString('base64') + '";\n',
      );
    }
  }
}

export function devStudio(server) {
  let pending;
  const dir = new URL('dev/', cache);
  server.middlewares.use('/' + studioPath, async (req, res, next) => {
    const path = req.url.split('?')[0].slice(1);
    if (!studioFiles.includes(path)) return next();
    try {
      pending ??= buildStudio(dir);
      await pending;
      res.setHeader('Content-Type', path.endsWith('.js') ? 'application/javascript' : 'text/plain');
      res.end(await readFile(new URL(studioPath + path, dir)));
    } catch (error) {
      pending = undefined;
      next(error);
    }
  });
}
