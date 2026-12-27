import { buildOffline } from './scripts/offline.mjs';
import { buildStudio, devStudio } from './scripts/pdfcraft.mjs';
import { buildModels, devModels } from './scripts/ocr-models.mjs';
import { defineConfig } from 'astro/config';
import { readFile, writeFile } from 'node:fs/promises';

export default defineConfig({
  site: 'https://sarkari247.com',
  integrations: [
    {
      name: 'decoder-notices',
      hooks: {
        'astro:server:setup': ({ server }) => {
          devModels(server);
          devStudio(server);
        },
        'astro:build:done': async ({ dir }) => {
          await Promise.all([buildModels(dir), buildStudio(dir)]);
          // Start the small workspace entry and Vite helper in the same round trip.
          // Leave PDF parsing, editing, OCR and export chunks off the preload list.
          const studioFile = new globalThis.URL('pdf-studio/index.html', dir);
          const studioHtml = await readFile(studioFile, 'utf8');
          const entry = studioHtml.match(/src="(\/_astro\/pdf-studio\.astro[^"]+\.js)"/)?.[1];
          if (entry) {
            const code = await readFile(new globalThis.URL(entry.slice(1), dir), 'utf8');
            const helper = code.match(/preload-helper\.[\w-]+\.js/)?.[0];
            const hints = [entry, ...(helper ? ['/_astro/' + helper] : [])]
              .map((url) => '<link rel="modulepreload" href="' + url + '">')
              .join('');
            await writeFile(studioFile, studioHtml.replace('</head>', hints + '</head>'));
          }
          await buildOffline(dir);
          const texts = await Promise.all(
            ['LICENSE', 'NOTICE'].map((name) =>
              readFile('node_modules/@imagemagick/magick-wasm/' + name, 'utf8'),
            ),
          );
          const notices = await Promise.all(
            [
              'pdf-lib/LICENSE.md',
              ...[
                'roboto',
                'open-sans',
                'lato',
                'montserrat',
                'poppins',
                'merriweather',
                'playfair-display',
                'roboto-mono',
                'dancing-script',
                'noto-serif-devanagari',
                'hind',
                'mukta',
                'kalam',
                'tiro-devanagari-hindi',
              ].map((name) => '@fontsource/' + name + '/LICENSE'),
              'acorn/LICENSE',
              ...[
                'devanagari',
                'bengali',
                'gurmukhi',
                'gujarati',
                'tamil',
                'telugu',
                'kannada',
                'malayalam',
                'oriya',
                'arabic',
                'hebrew',
                'thai',
              ].map((script) => '@fontsource/noto-sans-' + script + '/LICENSE'),
              '@embedpdf/pdfium/LICENSE',
              '@embedpdf/pdfium/LICENSE.pdfium',
              '@libpdf/core/LICENSE.md',
              '@libpdf/core/node_modules/pako/LICENSE',
              '@noble/ciphers/LICENSE',
              '@noble/hashes/LICENSE',
              '@scure/base/LICENSE',
              'pkijs/LICENSE',
              'pkijs/node_modules/@noble/hashes/LICENSE',
              'asn1js/LICENSE',
              'bytestreamjs/LICENSE',
              'lru-cache/LICENSE.md',
              'pvtsutils/LICENSE',
              'pvutils/LICENSE',
              'tesseract.js-core/LICENSE',
              'pdfjs-dist/LICENSE',
              'fflate/LICENSE',
              '@pdf-lib/standard-fonts/LICENSE.md',
              '@pdf-lib/upng/LICENSE',
              'tslib/LICENSE.txt',
              'tslib/CopyrightNotice.txt',
              'pako/LICENSE',
            ].map(async (path) => path + '\n' + (await readFile('node_modules/' + path, 'utf8'))),
          );
          notices.push(
            'Additional OCR language data from https://github.com/tesseract-ocr/tessdata_fast at 87416418657359cb625c412a48b6e1d6d41c29bd. Apache License 2.0 as reproduced above. Models are packaged with gzip compression.',
          );
          await writeFile(new globalThis.URL('pdf-license.txt', dir), notices.join('\n\n'));
          await writeFile(new globalThis.URL('decoder-license.txt', dir), texts.join('\n\n'));
        },
      },
    },
  ],
  output: 'static',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  build: { format: 'directory', inlineStylesheets: 'never' },
  vite: {
    // Keep module scripts external under the site's strict CSP.
    build: {
      sourcemap: false,
      assetsInlineLimit: (file) => (file.endsWith('.js') ? false : undefined),
    },
    worker: {
      plugins: () => [
        {
          name: 'pdfium-inline-only',
          enforce: 'pre',
          transform(code, id) {
            if (!id.replaceAll('\\', '/').endsWith('/@embedpdf/pdfium/dist/index.browser.js'))
              return;
            // The object worker always supplies wasmBinary. Avoid emitting an unused second binary.
            return code.replace("new URL('pdfium.wasm', import.meta.url).href", "'pdfium.wasm'");
          },
        },
      ],
    },
  },
});
