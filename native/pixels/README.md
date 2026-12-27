# Browser pixel processing

These three dependency-free Rust modules run locally. Vite embeds them in their respective tools. The production build uses the checked-in binaries and requires no Rust toolchain.

- **detail** compares two RGBA images, including edges. Consecutive strips overlap by one row to preserve vertical contrast. The limit of 1280 pixels per row matches the comparison canvas and bounds each SIMD accumulator.
- **grid** finds horizontal and vertical lines for table layout and OCR preparation. It uses the same thresholds, gap policy and 5000-segment limit per axis as the scalar version. The host sorts vertical results before joining adjacent segments. One instance reserves roughly 12 MB of linear memory when needed.
- **color** converts RGBA strips to OCR luminance, average table intensity, or BGRA for PDFium. It preserves alpha for BGRA and uses integer arithmetic for the two grayscale modes.

The wrappers clear temporary input buffers after use. Small inputs, dimensions outside supported bounds and browsers without WebAssembly SIMD use scalar code. No document bytes are sent to a server.

## Rebuilding

Use Rust 1.101.0 with the wasm32-unknown-unknown target. Run `npm run build:pixels` from the repository root and commit the sources and binaries together. Run `npm run verify` and the browser checks after a change.

## Benchmark

Set the environment variable `PIXEL_BENCH` to 1 and run `npm test -- tests/pixels.test.ts --reporter=verbose`. The comparison reports median milliseconds across nine runs after two warmups, including strip copies. It exercises 1280 by 960 RGBA buffers and a 1600 by 2200 synthetic scan. It does not time decoding, OCR recognition, file export or page loading.
