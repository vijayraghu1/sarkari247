import assert from 'node:assert/strict';
import console from 'node:console';
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';

const files = readdirSync('dist', { recursive: true, withFileTypes: true });
const digest = createHash('sha256');
const totals = { html: 0, css: 0, js: 0, woff2: 0, svg: 0 };
const budgets = { html: 40000, css: 30000, js: 75000, woff2: 60000, svg: 90000 };
const assets = files
  .filter((entry) => entry.isFile())
  .map((entry) =>
    (entry.parentPath + '/' + entry.name).replaceAll('\\', '/').replace(/^dist\//, ''),
  )
  .sort();
for (const required of [
  'index.html',
  '404.html',
  '_headers',
  'mark.svg',
  'theme.js',
  'toolbox.svg',
  'calculator.svg',
  'inter-license.txt',
  'decoder-license.txt',
]) {
  assert(assets.includes(required), 'Missing ' + required);
}
for (const path of assets) {
  // Allow only reviewed local assets. Keep development files and source maps out.
  assert.match(
    path,
    /^(?:index\.html|404\.html|(?:mark|toolbox|calculator)\.svg|theme\.js|(?:inter|decoder)-license\.txt|_headers|_astro\/[\w.-]+\.(?:css|js|woff2))$/,
  );
  const data = readFileSync('dist/' + path);
  digest.update(path).update('\0').update(data);
  if (path.endsWith('.html')) {
    const html = data.toString();
    assert.match(html, /<html lang="en"/);
    assert.match(html, /<meta name="robots" content="noindex, nofollow"/);
    assert.doesNotMatch(html, /<(?:iframe|form|object|embed)\b/i);
    for (const [tag] of html.matchAll(/<script\b[^>]*>/gi))
      assert.match(tag, / src="\/(?:theme\.js|_astro\/[\w.-]+\.js)"/);
    for (const [, url] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      assert(
        url === '/' ||
          [
            '#main',
            '#tools',
            '#workspace',
            '#workflows',
            '#favorites',
            '#text',
            '#compress',
            '#resize',
            '#crop',
            '#convert',
            '#check',
            '#images-pdf',
            '#age',
            '#date-difference',
            '#unit-converter',
          ].includes(url) ||
          (url.startsWith('/') && assets.includes(url.slice(1))),
        'Unexpected reference ' + url,
      );
    }
    if (path === 'index.html') {
      assert.equal((html.match(/data-id="T\d\d"/g) ?? []).length, 18);
      assert.equal((html.match(/data-steps="/g) ?? []).length, 5);
      assert.match(html, /script type="module" src="\/_astro\//);
    }
  }
  if (path.endsWith('.css')) assert.doesNotMatch(data.toString(), /https?:|@import/i);
  if (path.includes('decode.worker-')) {
    assert(data.byteLength < 25000000);
    console.log('On-demand image decoder (gzip)', gzipSync(data).byteLength);
  } else if (!['404.html', 'inter-license.txt', 'decoder-license.txt', '_headers'].includes(path)) {
    totals[path.split('.').at(-1)] += path.endsWith('.woff2')
      ? data.byteLength
      : gzipSync(data).byteLength;
  }
}
const headers = readFileSync('dist/_headers', 'utf8');
assert(headers.includes("default-src 'none'") && headers.includes("frame-ancestors 'none'"));
assert(
  headers.includes("script-src 'self' 'wasm-unsafe-eval';") &&
    !headers.replace("'wasm-unsafe-eval'", '').includes('unsafe-'),
);
assert(headers.includes("worker-src 'self';") && headers.includes("connect-src 'none';"));
assert(assets.some((file) => file.includes('text.worker') && file.endsWith('.js')));
assert(assets.some((file) => file.includes('image.worker') && file.endsWith('.js')));
for (const [type, size] of Object.entries(totals))
  assert(size > 0 && size <= budgets[type], type + ' missing or over budget');
console.log(totals);
const bytes = Object.values(totals).reduce((sum, size) => sum + size, 0);
assert(bytes <= 300000, 'Homepage exceeds 300 KB');
console.log(
  'Static output verified. Estimated home transfer',
  bytes,
  'bytes. SHA-256',
  digest.digest('hex'),
);
