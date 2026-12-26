// Regenerate the checked-in browser engine after applying vendor/studio/pdfcraft.patch.
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
const binary = await readFile('.cache/pc-out/pdfcraft-web_bg.wasm');
// Strip the optional debugging name section without rewriting code or data.
const parts = [binary.subarray(0, 8)];
for (let cursor = 8; cursor < binary.length;) {
  const start = cursor,
    type = binary[cursor++];
  let size = 0,
    shift = 0;
  do {
    if (shift > 28 || cursor >= binary.length) throw new Error('Invalid section length');
    size += (binary[cursor] & 127) * 2 ** shift;
    shift += 7;
  } while (binary[cursor++] & 128);
  if (cursor + size > binary.length) throw new Error('Truncated section');
  const skip =
    type === 0 &&
    binary[cursor] === 4 &&
    binary.toString('ascii', cursor + 1, cursor + 5) === 'name';
  cursor += size;
  if (!skip) parts.push(binary.subarray(start, cursor));
}
const wasm = Buffer.concat(parts);
const glue = await readFile('.cache/pc-out/pdfcraft-web.js');
if (!globalThis.WebAssembly.validate(wasm)) throw new Error('Invalid WebAssembly');
async function pack(name, data) {
  const bytes = gzipSync(data, { level: 9 });
  await writeFile('vendor/studio/' + name + '.gz', bytes);
  return createHash('sha256').update(bytes).digest('hex');
}
const engine = {
  bytes: wasm.length,
  wasm: await pack('app.wasm', wasm),
  glue: await pack('app.js', glue),
};
await writeFile(
  'vendor/studio/manifest.mjs',
  'export const engine = ' + JSON.stringify(engine, null, 2) + ';\n',
);
