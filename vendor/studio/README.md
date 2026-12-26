# PDF Studio browser engine

The compressed JS and Wasm here come from [PdfCraft](https://github.com/storytold/pdfcraft/tree/1955e5635f37405e001a086eb00f06762d3296a7) v0.23.2 with the changes in pdfcraft.patch. They are paired outputs. The build checks their hashes and supplies the release notices, OCR worker, models and eframe helper from the verified upstream archive. The page does not enable the automation API. The native browser test opts into it only by replacing the binding in its own intercepted response.

## Rebuild

1. Clone PdfCraft at commit 1955e5635f37405e001a086eb00f06762d3296a7 in .cache/pc. Apply the patch there with `git apply --unidiff-zero ../../vendor/studio/pdfcraft.patch`. The zero-context patch requires that exact base.
2. Check out storytold/craft-fonts at b076417b5880bd4154bd22f00695b1d28c6bea83 beside pc and storytold/craft-i18n at 866aff71dd63d8369eb100b9c432b5af1400c22a. Set CRAFT_FONTS_DIR and CRAFT_I18N_DIR to their absolute paths and both CRAFT_FONTS_REQUIRED and CRAFT_I18N_REQUIRED to 1.
3. Use Rust 1.101.0 with wasm32-unknown-unknown. Set CARGO_PROFILE_RELEASE_LTO=false, CARGO_PROFILE_RELEASE_OPT_LEVEL=2 and CARGO_PROFILE_RELEASE_CODEGEN_UNITS=16. From pc run `cargo build --locked -j 3 --release -p pdfcraft-web --target wasm32-unknown-unknown`.
4. Run wasm-bindgen 0.2.129 with `--target web --no-typescript --out-dir ../pc-out --out-name pdfcraft-web target/wasm32-unknown-unknown/release/pdfcraft-web.wasm`. Check the helper against the upstream release before replacing either artifact.
5. From the site root run `node scripts/pack-studio.mjs`, format the generated manifest and check the versioned path, part count and first-load size. Run site verification and the browser suite before deployment.

The Rust checkout, toolchain and compiler cache are local only. Cloudflare does not compile Rust.
