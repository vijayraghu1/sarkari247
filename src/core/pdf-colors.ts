import binary from '../../native/pixels/color.wasm?url&inline';
import { kernel, type PixelModule } from './pixel-kernel';
const colors = kernel<
  PixelModule & { convert(n: number, weighted: boolean): void; bgra(n: number): void }
>(binary);
const capacity = 131072;

export function convertPixels(
  source: Uint8ClampedArray,
  out: Uint8Array,
  mode: 'ocr' | 'table' | 'bgra',
) {
  const divisor = mode === 'bgra' ? 1 : 4;
  if (source.length % 4 || source.length / divisor !== out.length)
    throw new RangeError('Pixel dimensions');
  const wasm = source.length >= 65536 ? colors() : null;
  if (!wasm) return false;
  const scratch = new Uint8Array(wasm.memory.buffer, wasm.input(), capacity);
  try {
    for (let offset = 0; offset < source.length; offset += capacity) {
      const chunk = source.subarray(offset, offset + capacity);
      scratch.set(chunk);
      // Ignore unused lanes of the final SIMD group.
      const size = Math.ceil(chunk.length / 64) * 64;
      if (mode === 'bgra') wasm.bgra(size);
      else wasm.convert(size, mode === 'ocr');
      out.set(scratch.subarray(0, chunk.length / divisor), offset / divisor);
    }
    return true;
  } finally {
    scratch.fill(0);
  }
}

export function grayscale(source: Uint8ClampedArray, mode: 'ocr' | 'table') {
  const pixels = new Uint8Array(source.length / 4);
  if (!convertPixels(source, pixels, mode)) {
    if (mode === 'ocr') {
      for (let i = 0; i < pixels.length; i++)
        pixels[i] = (77 * source[i * 4]! + 150 * source[i * 4 + 1]! + 29 * source[i * 4 + 2]!) >> 8;
    } else {
      for (let i = 0; i < pixels.length; i++)
        pixels[i] = (source[i * 4]! + source[i * 4 + 1]! + source[i * 4 + 2]!) / 3;
    }
  }
  return pixels;
}
export function copyBgra(source: Uint8ClampedArray, out: Uint8Array) {
  if (convertPixels(source, out, 'bgra')) return;
  for (let i = 0; i < source.length; i += 4) {
    out[i] = source[i + 2]!;
    out[i + 1] = source[i + 1]!;
    out[i + 2] = source[i]!;
    out[i + 3] = source[i + 3]!;
  }
}
