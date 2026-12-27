import assert from 'node:assert/strict';
import console from 'node:console';
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import models from '../src/content/ocr-models.json' with { type: 'json' };
import { modelPath, localPreview } from './ocr-models.mjs';
import { studioPath, studioParts, studioFiles } from './pdfcraft.mjs';
import { gunzipSync } from 'node:zlib';
import { Buffer } from 'node:buffer';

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
  'sitemap-index.xml',
  'sitemap.xml',
  'indexnow.txt',
  'robots.txt',
  'social.png',
  'tools/index.html',
  '404.html',
  '_headers',
  '_redirects',
  'mark.svg',
  'app.webmanifest',
  'offline.js',
  'offline-documents.js',
  'theme.js',
  'toolbox.svg',
  'calculator.svg',
  'inter-license.txt',
  'decoder-license.txt',
  'pdf-license.txt',
]) {
  assert(assets.includes(required), 'Missing ' + required);
}
const base = 'https://sarkari247.com';
// Keep the deployment static and within the Workers Free asset limits.
const config = readFileSync('wrangler.jsonc', 'utf8');
assert(
  !/"(?:main|run_worker_first|binding|services|d1_databases|kv_namespaces|r2_buckets)"\s*:/.test(
    config,
  ),
);
assert.match(config, /"directory"\s*:\s*"\.\/dist"/);
assert(assets.length <= 20000, 'Too many files for the static deployment');
const sitemapIndex = readFileSync('dist/sitemap-index.xml', 'utf8');
assert(sitemapIndex.includes('<sitemap><loc>' + base + '/sitemap.xml</loc></sitemap>'));
const sitemap = readFileSync('dist/sitemap.xml', 'utf8');
const urls = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), (m) => m[1]);
const canonicalPages = assets
  .filter((p) => p.endsWith('index.html'))
  .map((p) => base + '/' + p.slice(0, -10));
assert.deepEqual(urls.sort(), canonicalPages.sort());
const robots = readFileSync('dist/robots.txt', 'utf8');
assert(robots.includes('Sitemap: ' + base + '/sitemap.xml') && !/Disallow:/i.test(robots));
const grouped = [];
const tools = urls.filter((url) => url.startsWith(base + '/tools/') && url !== base + '/tools/');
for (const line of readFileSync('dist/_redirects', 'utf8').trim().split(/\r?\n/)) {
  const [from, to, status] = line.split(/\s+/);
  assert(
    from.startsWith('/p/') && !from.includes('*') && urls.includes(base + to) && status === '301',
    line,
  );
}
const titles = new Set(),
  descriptions = new Set(),
  links = new Set();
const packs = new Map(models.map((m) => [modelPath(m), m]));
const studioAssets = studioFiles.map((name) => studioPath + name).sort();
assert.deepEqual(
  assets.filter((p) => p.startsWith(studioPath)),
  studioAssets,
);
for (const [name, expected] of Object.entries(studioParts)) {
  let bytes = 0;
  const blocks = [];
  for (let i = 0; studioFiles.includes(name + '-' + i + '.js'); i++) {
    const data = readFileSync('dist/' + studioPath + name + '-' + i + '.js', 'ascii');
    assert(data.startsWith('export default "') && data.endsWith('";\n'));
    const payload = data.slice(16, -3);
    assert(!/[^a-zA-Z0-9+/=]/.test(payload));
    if (name === 'app') {
      const block = Buffer.from(payload, 'base64');
      assert(block.length <= 256 * 1024);
      blocks.push(block);
      continue;
    }
    const part = gunzipSync(Buffer.from(payload, 'base64'), { maxOutputLength: 8 * 1024 * 1024 });
    if (i === 0 && ['app', 'ocr'].includes(name)) assert.equal(part.readUInt32BE(), 0x0061736d);
    bytes += part.length;
  }
  if (name === 'app') {
    const packed = Buffer.concat(blocks);
    assert(packed.equals(readFileSync('vendor/studio/app.wasm.gz')));
    const wasm = gunzipSync(packed, { maxOutputLength: expected });
    assert.equal(wasm.readUInt32BE(), 0x0061736d);
    bytes = wasm.length;
  }
  assert.equal(bytes, expected);
}
assert.equal(packs.size, 117);
if (localPreview) {
  const count = assets.filter((name) => packs.has(name)).length;
  assert(count > 0);
  console.log('Local preview with ' + count + ' cached extra OCR packs');
} else for (const name of packs.keys()) assert(assets.includes(name), 'Missing OCR asset ' + name);
for (const path of assets) {
  if (studioAssets.includes(path)) {
    const file = readFileSync('dist/' + path);
    assert(file.length < 25 * 1024 * 1024);
    digest.update(path).update(file);
    continue;
  }
  if (packs.has(path)) {
    const model = packs.get(path);
    const js = readFileSync('dist/' + path, 'ascii');
    const prefix = 'export default "data:application/gzip;base64,';
    assert(js.length < 25 * 1024 * 1024 && js.startsWith(prefix) && js.endsWith('";\n'));
    const payload = js.slice(prefix.length, -3);
    assert(!/[^a-zA-Z0-9+/=]/.test(payload));
    const data = gunzipSync(Buffer.from(payload, 'base64'), { maxOutputLength: model.bytes });
    assert.equal(
      createHash('sha1')
        .update('blob ' + model.bytes + '\0')
        .update(data)
        .digest('hex'),
      model.hash,
    );
    digest.update(path).update(js);
    continue;
  }
  if (path === 'indexnow.txt') {
    const proof = readFileSync('dist/' + path, 'utf8');
    assert.match(proof, /^[a-f0-9]{32}\r?\n?$/);
    digest.update(path).update('\0').update(proof);
    continue;
  }
  // Allow only reviewed local assets. Keep development files and source maps out.
  assert.match(
    path,
    /^(?:(?:(?:pdf-studio|about|categories\/(?:pdf|images|calculators|text)|accessibility|privacy|terms|(?:workflows|tools)(?:\/[a-z0-9-]+)?)\/)?index\.html|robots\.txt|sitemap(?:-index)?\.xml|social\.png|404\.html|(?:mark|toolbox|calculator)\.svg|app\.webmanifest|offline(?:-documents)?\.js|theme\.js|(?:inter|decoder|pdf)-license\.txt|_headers|_redirects|_astro\/[\w.-]+\.(?:css|js|mjs|woff2))$/,
  );
  const data = readFileSync('dist/' + path);
  assert(data.length <= 25 * 1024 * 1024, 'Static asset too large ' + path);
  digest.update(path).update('\0').update(data);
  if (path.startsWith('_astro/offline-')) {
    assert(data.length < 801000 && data.toString().startsWith('assets["/_astro/'));
    continue;
  }
  if (path === 'offline-documents.js') {
    assert(data.length < 900000);
    const parts = assets.filter((p) => p.startsWith('_astro/offline-'));
    assert(
      parts.length > 0 &&
        parts.reduce((n, p) => n + readFileSync('dist/' + p).length, 0) + data.length < 19000000,
    );
    for (const part of parts) assert(data.includes(part));
    for (const part of [
      'ocr.worker',
      'eng.traineddata',
      'hin.traineddata',
      'pdf.worker.min',
      'pdf-render',
      'pdf-ink',
      'pdf-objects.worker',
      'pdf-scan',
      'pdf-cleaner.worker',
      'pdf-protect.worker',
    ])
      assert(data.includes(part));
    assert(!data.includes('decode.worker-'));
    continue;
  }
  if (path === 'offline.js') {
    assert(data.length < 900000 && !data.toString().includes('localStorage'));
    continue;
  }
  if (path === 'app.webmanifest') {
    assert.equal(JSON.parse(data.toString()).start_url, '/');
    continue;
  }
  if (path.endsWith('.html')) {
    const html = data.toString();
    if (path !== 'pdf-studio/index.html') assert(!html.includes(studioPath));
    assert(!html.includes('/_astro/resize-preview.'), 'Resizer controls must not be preloaded');
    assert(!html.includes('/_astro/format-preview.'), 'Format controls must not be preloaded');
    assert(!html.includes('/_astro/photo-sheets.'), 'Photo layout must not be preloaded');
    assert(!html.includes('/_astro/merge-plan.'), 'Merge controls must not be preloaded');
    assert(!html.includes('/_astro/split-output.'), 'Split controls must not be preloaded');
    assert(!html.includes('/_astro/image-sample.'), 'Sample generator must not be preloaded');
    assert(!html.includes('/_astro/page-gallery.'), 'Image gallery must not be preloaded');
    assert(!html.includes('/_astro/pdf-objects.'), 'Native editor must not be preloaded');
    assert(!html.includes('/_astro/pdf-font.'), 'PDF font shaping must load on demand');
    assert(
      !html.includes('/_astro/pdf-languages.') &&
        !html.includes('/_astro/pdf-compose.') &&
        !html.includes('/_astro/pdf-flow.'),
      'Document layout and font packs must load on demand',
    );
    assert(!html.includes('/_astro/ocr.'), 'OCR controls must not be preloaded');
    assert(!html.includes('/_astro/pdf-scan.'), 'OCR editor must not be preloaded');
    assert(!html.includes('/_astro/pdf-cleaner.'), 'PDF cleaner must not be preloaded');
    assert(!html.includes('/_astro/check-files.'), 'Document checks must not be preloaded');
    assert(!html.includes('/_astro/crop.'), 'Crop editor must not be preloaded');
    assert.match(html, /<html lang="en"/);
    assert.equal((html.match(/<footer\b/g) ?? []).length, 1, path);
    assert.match(
      html,
      /<footer\b[^>]*>[\s\S]*?<strong>Vijay Raghuwanshi<\/strong>[\s\S]*?<\/footer>/,
      path,
    );
    assert.doesNotMatch(html, /mailto:/i, path);
    assert.doesNotMatch(html, /[a-zA-Z]<a |<\/a>[a-zA-Z]/, path);
    assert.equal((html.match(/<h1[ >]/g) ?? []).length, 1, path);
    if (path === '404.html') {
      assert(html.includes('content="noindex, follow"'));
      assert(!html.includes('rel="canonical"'));
    } else {
      const url = base + '/' + path.slice(0, -10);
      assert.equal((html.match(/rel="canonical"/g) ?? []).length, 1);
      assert(
        html.includes('rel="canonical" href="' + url + '"') &&
          html.includes('property="og:url" content="' + url + '"'),
      );
      assert(!/noindex|nofollow|localhost|127\.0\.0\.1/i.test(html), path);
      const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
      const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1];
      assert(title && !titles.has(title) && description && !descriptions.has(description), path);
      titles.add(title);
      descriptions.add(description);
      const schema = JSON.parse(
        html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)?.[1] ?? 'null',
      );
      assert.equal(schema.url, url);
      assert.equal(schema.isAccessibleForFree, true);
      assert.equal(schema.publisher.name, 'Vijay Raghuwanshi');
      for (const related of schema.relatedLink ?? []) {
        assert(
          urls.includes(related) && html.includes('href="' + related.slice(base.length) + '"'),
          related,
        );
      }
      assert.match(html, /rel="preload" [^>]*as="font"/);
      assert(html.includes('property="og:title" content="' + title + '"'), path);
      assert(html.includes('name="twitter:description" content="' + description + '"'), path);
      if (path === 'index.html') assert.equal(schema['@type'], 'WebSite');
      else {
        assert.equal(schema.breadcrumb['@type'], 'BreadcrumbList');
        const crumbs = schema.breadcrumb.itemListElement;
        assert.equal(crumbs.at(-1).item, url);
        for (const [i, entry] of crumbs.entries()) {
          assert.equal(entry.position, i + 1);
          assert(urls.includes(entry.item));
        }
      }
      if (path.startsWith('categories/') || path === 'tools/index.html') {
        assert.equal(schema['@type'], 'CollectionPage');
        const list = schema.mainEntity.itemListElement.map((item) => item.url);
        assert.equal(list.length, schema.mainEntity.numberOfItems);
        for (const href of list)
          assert(html.includes('href="' + href.slice(base.length) + '"'), href);
        if (path.startsWith('categories/')) grouped.push(...list);
        else assert.deepEqual(list.sort(), tools);
      }
      if (tools.includes(url)) {
        assert.match(html, /id="guide-input">[^<]+<\/dd>/);
        assert.match(html, /id="guide-output">[^<]+<\/dd>/);
        assert.equal(schema.hasPart.step.length, 3);
        assert.match(html, /id="guide-route" href="\/workflows\/[a-z-]+\//);
        assert.match(html, /id="guide-question">[^<]+<\/h2>/);
        assert.match(html, /id="guide-answer">[^<]+<\/p>/);
      }
      if (/^tools\/[^/]+\//.test(path))
        assert(
          html.includes('id="guide-heading">How to use ') && html.includes('id="guide-example">'),
        );
    }
    assert.doesNotMatch(html, /<(?:iframe|form|object|embed)\b/i);
    for (const [tag] of html.matchAll(/<script\b[^>]*>/gi))
      if (tag !== '<script type="application/ld+json">')
        assert.match(tag, / src="\/(?:theme\.js|_astro\/[\w.-]+\.js)"/);
    for (const [, url] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      const destination = url === '/pdf-studio/#launch' ? '/pdf-studio/' : url;
      if (destination.startsWith('/')) links.add(base + destination);
      assert(
        (['#glint', '#flap'].includes(url) && html.includes('<path id="' + url.slice(1) + '"')) ||
          canonicalPages.includes(base + destination) ||
          (url.startsWith(base + '/') && canonicalPages.includes(url)) ||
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
            '#json',
            '#percentage',
            '#unit-converter',
          ].includes(url) ||
          (url.startsWith('/') && assets.includes(url.slice(1))),
        'Unexpected reference ' + url,
      );
    }
    const shortcuts = html.match(/<nav class="tool-shortcuts"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
    assert(shortcuts, 'Missing tool navigation in ' + path);
    const featured = [...shortcuts.matchAll(/<a href="(\/tools\/[a-z-]+\/)">([^<]+)<\/a>/g)];
    assert.equal(new Set(featured.map((link) => link[1])).size, 6, path);
    for (const [, href, label] of featured) {
      assert(urls.includes(base + href), 'Missing featured URL ' + href);
      assert.equal(label.trim(), label);
      if (path === 'index.html') {
        const grid = html.split('id="cards"')[1].split('</section>')[0];
        assert(
          grid
            .split('<article ')
            .some(
              (card) =>
                !card.split('>')[0].includes('hidden') && card.includes('href="' + href + '"'),
            ),
          'Featured tool is hidden ' + href,
        );
      }
    }
    if (path === 'index.html') {
      assert.equal((html.match(/data-id="T\d\d"/g) ?? []).length, tools.length);
      assert.equal((html.match(/data-steps="/g) ?? []).length, 5);
      assert.match(html, /script type="module" src="\/_astro\//);
    }
  }
  if (path.endsWith('.css')) assert.doesNotMatch(data.toString(), /https?:|@import/i);
  if (/\/(?:ocr\.worker-|eng\.traineddata\.|hin\.traineddata\.)/.test(path)) {
    assert(data.length < 6000000);
    console.log('OCR on demand', path, gzipSync(data).length);
  } else if (
    /\/(?:pdf\.worker|pdf-render|pdf-ink|pdf-zoom|pdf-scan|pdf-docx|pdf-protect\.worker|pdf\.worker\.min)[.-]/.test(
      path,
    )
  ) {
    assert(data.length < 3000000);
    console.log('PDF on demand', path, data.length);
  } else if (/^_astro\/pdf\.[\w-]+\.js$/.test(path)) {
    // Shared PDF.js parser, only imported by the on-demand viewer and reader.
    assert(!readFileSync('dist/pdf-studio/index.html', 'utf8').includes('/' + path));
    assert(gzipSync(data).length < 150000);
  } else if (/^_astro\/pdf-studio(?:-reader|-preview|-marks|-write)?\.[\w.-]+\.js$/.test(path)) {
    assert(gzipSync(data).length < 6000);
  } else if (/^_astro\/pdf-field-js\.[\w-]+\.js$/.test(path)) {
    assert(gzipSync(data).length < 60000, 'On-demand XFA script parser exceeds 60 KB');
  } else if (/^_astro\/pdf-languages\.[\w-]+\.js$/.test(path)) {
    assert(gzipSync(data).length < 370000, 'On-demand document fonts exceed 370 KB');
  } else if (/^_astro\/pdf-font\.[\w-]+\.js$/.test(path)) {
    assert(gzipSync(data).length < 2000, 'On-demand PDF text shaping exceeds 2 KB');
  } else if (/^_astro\/pdf-(tables|preserve|xfa|xfa-view)\.[\w-]+\.js$/.test(path)) {
    assert(gzipSync(data).length < 7000, 'On-demand document module exceeds 7 KB');
  } else if (/^_astro\/pdf-flow\.[\w-]+\.js$/.test(path)) {
    assert(gzipSync(data).length < 3000, 'On-demand flow engine exceeds 3 KB');
  } else if (/^_astro\/pdf-compose\.[\w-]+\.js$/.test(path)) {
    assert(gzipSync(data).length < 14000, 'Document layout controls exceed 14 KB');
  } else if (/^_astro\/pdf-paragraph\.[\w-]+\.js$/.test(path)) {
    assert(gzipSync(data).length < 5000, 'Paragraph controls exceed 5 KB');
  } else if (/^_astro\/pdf-cleaner\.worker[.-]/.test(path)) {
    assert(data.length < 1000000, 'Cleaner worker exceeds 1 MB');
  } else if (/^_astro\/pdf-cleaner\.[\w-]+\.js$/.test(path)) {
    assert(gzipSync(data).length < 5000, 'Cleaner controls exceed 5 KB');
  } else if (/^_astro\/ocr\.[\w-]+\.js$/.test(path)) {
    assert(gzipSync(data).length < 3000, 'On-demand OCR controls exceed 3 KB');
  } else if (/^_astro\/pdf-objects\.worker[.-]/.test(path)) {
    assert(data.length < 8500000, 'PDF object editor exceeds 8.5 MB');
    console.log('On-demand object editor (gzip)', gzipSync(data).length);
  } else if (/^_astro\/pdf-objects\.[\w-]+\.js$/.test(path)) {
    assert(gzipSync(data).length < 6000, 'On-demand page controls exceed 6 KB');
  } else if (/^_astro\/check-files\.[\w-]+\.js$/.test(path)) {
    const bytes = gzipSync(data).length;
    assert(bytes <= 4000, 'On-demand document checks exceed 4 KB');
    console.log('On-demand document checks (gzip)', bytes);
  } else if (/^_astro\/page-gallery\.[\w-]+\.js$/.test(path)) {
    const bytes = gzipSync(data).length;
    assert(bytes <= 3000, 'On-demand image gallery exceeds 3 KB');
    console.log('On-demand image gallery (gzip)', bytes);
  } else if (/^_astro\/compress-document\.[\w-]+\.js$/.test(path)) {
    const bytes = gzipSync(data).length;
    assert(bytes <= 4000, 'On-demand compression controls exceed 4 KB');
    console.log('On-demand compression controls (gzip)', bytes);
  } else if (/^_astro\/organizer\.[\w-]+\.js$/.test(path)) {
    const bytes = gzipSync(data).length;
    assert(bytes <= 3500, 'On-demand organizer controls exceed 3.5 KB');
    console.log('On-demand organizer controls (gzip)', bytes);
  } else if (/^_astro\/split-output\.[\w-]+\.js$/.test(path)) {
    const bytes = gzipSync(data).length;
    assert(bytes <= 3000, 'On-demand split controls exceed 3 KB');
    console.log('On-demand split controls (gzip)', bytes);
  } else if (/^_astro\/merge-plan\.[\w-]+\.js$/.test(path)) {
    const bytes = gzipSync(data).length;
    assert(bytes <= 3000, 'On-demand merge controls exceed 3 KB');
    console.log('On-demand merge controls (gzip)', bytes);
  } else if (/^_astro\/photo-sheets\.[\w-]+\.js$/.test(path)) {
    const bytes = gzipSync(data).length;
    assert(bytes <= 5000, 'On-demand photo sheet editor exceeds 5 KB');
    console.log('On-demand photo sheet editor (gzip)', bytes);
  } else if (/^_astro\/format-preview\.[\w-]+\.js$/.test(path)) {
    const bytes = gzipSync(data).length;
    assert(bytes <= 3000, 'On-demand format controls exceed 3 KB');
    console.log('On-demand format controls (gzip)', bytes);
  } else if (/^_astro\/crop\.[\w-]+\.js$/.test(path)) {
    const bytes = gzipSync(data).length;
    assert(bytes <= 6000, 'On-demand crop controls exceed 6 KB');
    console.log('On-demand crop controls (gzip)', bytes);
  } else if (/^_astro\/resize-preview\.[\w-]+\.js$/.test(path)) {
    const bytes = gzipSync(data).length;
    assert(bytes <= 3000, 'On-demand resizer controls exceed 3 KB');
    console.log('On-demand resizer controls (gzip)', bytes);
  } else if (/^_astro\/image-sample\.[\w-]+\.js$/.test(path)) {
    assert(gzipSync(data).length < 1200, 'On-demand sample generator exceeds 1.2 KB');
  } else if (/^_astro\/image\.worker-[\w-]+\.js$/.test(path)) {
    assert(gzipSync(data).length <= 5200, 'On-demand image worker exceeds 5.2 KB');
  } else if (/^_astro\/pdf-colors\.[\w-]+\.js$/.test(path)) {
    assert(gzipSync(data).length <= 2000, 'On-demand PDF color conversion exceeds 2 KB');
  } else if (path.includes('decode.worker-')) {
    assert(data.byteLength < 25000000);
    console.log('On-demand image decoder (gzip)', gzipSync(data).byteLength);
  } else if (path.endsWith('.html')) {
    totals.html = Math.max(totals.html, gzipSync(data).byteLength);
  } else if (
    ![
      'robots.txt',
      'sitemap-index.xml',
      'sitemap.xml',
      'social.png',
      '404.html',
      'inter-license.txt',
      'decoder-license.txt',
      'pdf-license.txt',
      '_headers',
      '_redirects',
    ].includes(path)
  ) {
    totals[path.split('.').at(-1)] += path.endsWith('.woff2')
      ? data.byteLength
      : gzipSync(data).byteLength;
  }
}
assert.deepEqual(grouped.sort(), tools);
const headers = readFileSync('dist/_headers', 'utf8');
for (const url of urls) assert(links.has(url), 'Unlinked page ' + url);
assert(!/noindex|nofollow/i.test(headers));
assert(
  headers
    .replaceAll('\r', '')
    .includes('/' + studioPath + '*\n  Cache-Control: public, max-age=31536000, immutable'),
);
console.log(
  'Validated canonical URLs, sitemap, internal links and metadata for',
  urls.length,
  'pages',
);
assert(headers.includes("default-src 'none'") && headers.includes("frame-ancestors 'none'"));
assert(
  headers.includes("script-src 'self' 'wasm-unsafe-eval';") &&
    !headers.replace("'wasm-unsafe-eval'", '').includes('unsafe-'),
);
assert(headers.includes("worker-src 'self';") && headers.includes("connect-src 'none';"));
assert(assets.some((file) => file.includes('text.worker') && file.endsWith('.js')));
assert(assets.some((file) => file.includes('image.worker') && file.endsWith('.js')));
assert.equal(assets.filter((file) => /^_astro\/resize-preview\.[\w-]+\.js$/.test(file)).length, 1);
assert.equal(assets.filter((file) => /^_astro\/format-preview\.[\w-]+\.js$/.test(file)).length, 1);
assert.equal(assets.filter((file) => /^_astro\/photo-sheets\.[\w-]+\.js$/.test(file)).length, 1);
assert.equal(assets.filter((file) => /^_astro\/merge-plan\.[\w-]+\.js$/.test(file)).length, 1);
assert.equal(assets.filter((file) => /^_astro\/split-output\.[\w-]+\.js$/.test(file)).length, 1);
assert.equal(assets.filter((file) => /^_astro\/page-gallery\.[\w-]+\.js$/.test(file)).length, 1);
assert.equal(assets.filter((file) => /^_astro\/check-files\.[\w-]+\.js$/.test(file)).length, 1);
assert.equal(assets.filter((file) => /^_astro\/crop\.[\w-]+\.js$/.test(file)).length, 1);
for (const [type, size] of Object.entries(totals))
  assert(size > 0 && size <= budgets[type], type + ' missing or over budget, measured ' + size);
console.log(totals);
const bytes = Object.values(totals).reduce((sum, size) => sum + size, 0);
assert(bytes <= 300000, 'Homepage exceeds 300 KB');
console.log(
  'Static output verified. Estimated transfer budget with largest page',
  bytes,
  'bytes. SHA-256',
  digest.digest('hex'),
);
