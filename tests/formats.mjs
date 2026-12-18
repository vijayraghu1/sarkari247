import { ImageMagick, MagickColors, initializeImageMagick } from '@imagemagick/magick-wasm';
import { readFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';
import console from 'node:console';
export async function formats(page) {
  await initializeImageMagick(
    readFileSync('node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm'),
  );
  const cases = new Map([
    // Synthetic two-frame animations. The red frame precedes a blue one.
    [
      'gif',
      Buffer.from(
        'R0lGODlhIAAYAIAAAExpcf8AACH/C05FVFNDQVBFMi4wAwEAAAAh+QQFFAAAACwAAAAAIAAYAAACGoyPqcvtD6OctNqLs968+w+G4kiW5omm6lcAACH5BAUUAAAALAAAAAAgABgAgExpcQAA/wIajI+py+0Po5y02ouz3rz7D4biSJbmiabqVwAAOw==',
        'base64',
      ),
    ],
    [
      'webp',
      Buffer.from(
        'UklGRtwAAABXRUJQVlA4WAoAAAACAAAAHwAAFwAAQU5JTQYAAAD/////AABBTk1GWAAAAAAAAAAAAB8AABcAAMgAAAJWUDggQAAAAHADAJ0BKiAAGAA+bTSWR6QjIiEoCACADYllAMougH4AAEGUEAD+8JtD/8guWF1yNf/yA/5Af8gP/499jCgwAABBTk1GUAAAAAAAAAAAAB8AABcAAMgAAABWUDggOAAAALQCAJ0BKiAAGAA+bTSWR4KAgAAA2JZQB2AACAoKAAD++R3b//5Af/5Af/5Af/yA//4hd7IDAAAA',
        'base64',
      ),
    ],
    ['heic', readFileSync('tests/sample.heic')],
    [
      'svg',
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 24"><rect width="32" height="24" fill="red"/></svg>',
      ),
    ],
  ]);
  for (const f of 'JPEG BMP AVIF TIFF PSD ICO JXL JP2 QOI TGA DDS EXR HDR PCX PPM'.split(' ')) {
    ImageMagick.read(MagickColors.Red, 32, 24, (image) =>
      image.write(f, (b) => cases.set(f === 'JPEG' ? 'jfif' : f.toLowerCase(), Buffer.from(b))),
    );
  }
  const load = (ext, buffer) =>
    page
      .locator('#picker')
      .setInputFiles({ name: 'sample.' + ext, mimeType: 'image/' + ext, buffer });
  const error = page.locator('#result[data-error=true]');
  for (const [ext, buffer] of cases) {
    await load(ext, buffer);
    await page.locator('#photo:visible').or(error).first().waitFor({ timeout: 48000 });
    assert(!(await error.isVisible()), ext + ' ' + (await page.locator('#result').innerText()));
    await page.locator('#compress-button').click();
    await page.locator('#image-download:visible').or(error).first().waitFor();
    assert(
      await page.locator('#image-download').isVisible(),
      ext + ' ' + (await page.locator('#result').innerText()),
    );
    const pixel = await page.locator('#compressed-photo').evaluate((img) => {
      const canvas = globalThis.document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return [img.naturalWidth, img.naturalHeight, ...ctx.getImageData(10, 10, 1, 1).data];
    });
    assert(
      pixel[0] === 32 && pixel[1] === 24 && pixel[2] > 150 && pixel[3] < 80 && pixel[4] < 80,
      ext + ' ' + pixel,
    );
    console.log(ext, '→ JPEG OK');
  }
  await load(
    'svg',
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><script>alert(1)</script></svg>',
    ),
  );
  await error.waitFor();
  assert(await page.locator('#image-download').isHidden());
  await page.locator('#clear').click();
}
