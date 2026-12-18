import { defineConfig } from 'astro/config';
import { readFile, writeFile } from 'node:fs/promises';

export default defineConfig({
  site: 'https://sarkari247.com',
  integrations: [
    {
      name: 'decoder-notices',
      hooks: {
        'astro:build:done': async ({ dir }) => {
          const texts = await Promise.all(
            ['LICENSE', 'NOTICE'].map((name) =>
              readFile('node_modules/@imagemagick/magick-wasm/' + name, 'utf8'),
            ),
          );
          await writeFile(new globalThis.URL('decoder-license.txt', dir), texts.join('\n\n'));
        },
      },
    },
  ],
  output: 'static',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  build: { format: 'directory', inlineStylesheets: 'never' },
  vite: { build: { sourcemap: false } },
});
