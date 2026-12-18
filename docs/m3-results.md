# M3 Image Compressor pilot

Open `/#compress` or pass an image from the size checker. The worker encodes the displayed still image locally. JPEG output flattens transparency onto white. WebP output requires browser encoder support. The pilot limits input to 12 MB, 12 megapixels and 8,192 pixels per side. A quality search may fail to reach a very small target. The tool withholds the download in that case and preserves displayed dimensions.

## Expanded image inputs

Desktop Chrome and Firefox opened JPEG, PNG and WebP. The additional [fixture tests](../tests/formats.mjs) check dimensions and colour after JPEG compression of HEIC, AVIF, JFIF, BMP, TIFF, PSD, ICO, JPEG XL, JPEG 2000, QOI, TGA, DDS, EXR, HDR, PCX, PPM, simple SVG and animated GIF and WebP. The HEIC sample is a synthetic 32 × 24 red rectangle. SVG with scripting is rejected. Only simple, self-contained SVG up to 1 MB is accepted.

The [input registry](../src/core/inputs.ts) also includes experimental camera RAW and other variants. A listed extension does not guarantee decoding. Frames, layers, extra pages, high bit depth and metadata can be lost. Check the preview. File size checks use the original bytes even if decoding fails.

Specialized formats load a separate ImageMagick WebAssembly worker on demand (7,463,240 bytes gzip). The worker runs once per file, with a 45-second timeout. The build includes license notices, allows WebAssembly compilation and keeps network connections disabled in the static policy. Review device memory and decoder licensing before launch.

## Local verification

Run `npm run verify`, then `npm run test:browser` and `npm run test:browser -- --chrome`. The static build passed 20 unit tests and the distribution checks. Estimated home transfer was 80,652 bytes.

A generated 720 × 480 PNG was compressed with a 20,000-byte ceiling. Both JPEG downloads reopened at 720 × 480. The JPEG was then used as input for WebP at quality up to 65%. Encoded sizes vary by browser.

| Browser | PNG bytes | JPEG download bytes | WebP bytes | WebP evidence                   |
| ------- | --------: | ------------------: | ---------: | ------------------------------- |
| Chrome  |   117,666 |              19,714 |     11,390 | Downloaded and re-imported      |
| Firefox |    55,831 |              19,647 |     11,062 | Linked preview Blob re-imported |

Headless Firefox on Windows timed out waiting for the WebP download event, including in a standalone test. Verify saving manually before release. The WebP result includes instructions for saving the preview or switching to JPEG.

Both desktop browser suites passed. Checks included a one-byte limit, invalidation after settings changes, cancellation, EXIF orientation, a mismatched extension, clearing the workspace and blocking unexpected network requests. Responsive checks used desktop browser viewports. Real phones and Safari remain unverified.

See the [PDF feasibility decision](pdf-feasibility.md). At M3, PDF editing was outside the build. See the later [PDF workspace](pdf-workspace.md).
