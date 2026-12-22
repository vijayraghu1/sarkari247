import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';
import { gzipSync } from 'node:zlib';
import { URL } from 'node:url';
import { env } from 'node:process';
import { existsSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import models from '../src/content/ocr-models.json' with { type: 'json' };

// Only build hosts contact the upstream project. Verify against the pinned Git tree.
// Ship the bytes as individual same-origin ES modules under the existing offline-first CSP.
const revision = '87416418657359cb625c412a48b6e1d6d41c29bd';
const cache = new URL('../.cache/models/', import.meta.url);
export const localPreview =
  env.S247_LOCAL_PREVIEW === '1' && !env.CI && !env.CF_PAGES && !env.WORKERS_CI;
export const modelPath = (m) => 'ocr-data/' + m.code + '-' + revision.slice(0, 12) + '.js';
function checked(bytes, m) {
  return (
    bytes?.length === m.bytes &&
    createHash('sha1')
      .update('blob ' + m.bytes + '\0')
      .update(bytes)
      .digest('hex') === m.hash
  );
}
export async function modelSource(m) {
  await mkdir(cache, { recursive: true });
  const file = m.code + '.traineddata';
  const path = new URL(file, cache);
  let data = await readFile(path).catch(() => null);
  if (!checked(data, m)) {
    for (let i = 0; i < 4; i++) {
      try {
        const response = await globalThis.fetch(
          'https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/' + revision + '/' + file,
          { signal: globalThis.AbortSignal.timeout(600000) },
        );
        if (!response.ok) throw new Error(file + ' HTTP ' + response.status);
        data = Buffer.from(await response.arrayBuffer());
        if (!checked(data, m)) throw new Error('Invalid language model ' + file);
        await writeFile(path, data);
        break;
      } catch (error) {
        if (i === 3) throw error;
        await delay(1000 * 2 ** i);
      }
    }
  }
  return (
    'export default "data:application/gzip;base64,' +
    gzipSync(data, { level: 1 }).toString('base64') +
    '";\n'
  );
}
export async function buildModels(dir, pack = models) {
  await mkdir(new URL('ocr-data/', dir), { recursive: true });
  if (localPreview) {
    pack = pack.filter((m) => existsSync(new URL(m.code + '.traineddata', cache)));
  }
  const queue = [...pack].sort((a, b) => b.bytes - a.bytes);
  await Promise.all(
    Array.from({ length: 10 }, async () => {
      while (queue.length) {
        const m = queue.shift();
        await writeFile(new URL(modelPath(m), dir), await modelSource(m));
      }
    }),
  );
}
export function devModels(server) {
  server.middlewares.use(async (req, res, next) => {
    const model = models.find((m) => '/' + modelPath(m) === req.url);
    if (!model) return next();
    try {
      const body = await modelSource(model);
      res.setHeader('Content-Type', 'text/javascript');
      res.end(body);
    } catch (error) {
      next(error);
    }
  });
}
