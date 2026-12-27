import { convertPixels, grayscale, copyBgra } from '../src/core/pdf-colors';
import { it, expect } from 'vitest';
import { acceleratedDetail, scalarDetail, detailError } from '../src/core/image-detail';
import { acceleratedRules, scalarRules } from '../src/core/pdf-tables';
import { kernel } from '../src/core/pixel-kernel';

function noise(n: number, seed = 34) {
  const data = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = seed >>> 24;
  }
  return data;
}

it('keeps the exact detail score at strip seams, odd widths and extreme contrast', () => {
  for (const width of [1, 2, 3, 117, 511, 1024, 1279, 1280]) {
    const length = width * 4 * 137;
    const a = new Uint8ClampedArray(noise(length).buffer),
      b = new Uint8ClampedArray(noise(length, 78).buffer);
    expect(acceleratedDetail(a, b, width)).toBe(scalarDetail(a, b, width));
    for (let i = 0; i < length; i++) {
      a[i] = ((Math.floor(i / 4) + Math.floor(i / (width * 4))) % 2) * 255;
      b[i] = 255 - a[i]!;
    }
    expect(acceleratedDetail(a, b, width)).toBe(scalarDetail(a, b, width));
    expect(detailError(a, b, width)).toBe(scalarDetail(a, b, width));
  }
});
it('finds identical rules across intersections, gaps and SIMD edges', () => {
  for (const w of [5, 16, 19, 20, 21, 33, 65, 255, 512, 773]) {
    const h = 384;
    const bytes = noise(w * h);
    for (let i = 0; i < bytes.length; i++) bytes[i] = (bytes[i]! % 20) + 235;
    for (let x = 2; x < w - 2; x += 25)
      for (let y = 7; y < h - 7; y++) if (y % 42 > 1) bytes[y * w + x] = 0;
    for (let y = 5; y < h; y += 43)
      for (let x = 0; x < w; x++) if (x % 53 > 3) bytes[y * w + x] = 0;
    for (const data of [bytes, noise(w * h), new Uint8Array(w * h)])
      expect(acceleratedRules(data, w, h)).toEqual([
        scalarRules(data, w, h, false),
        scalarRules(data, w, h, true),
      ]);
  }
});
it('bounds input and allows fallback', () => {
  expect(kernel('data:application/wasm;base64,AA==')()).toBeNull();
  expect(acceleratedRules(new Uint8Array(33), 31, 3)).toBeUndefined();
  expect(
    acceleratedDetail(new Uint8ClampedArray(12), new Uint8ClampedArray(12), 1600),
  ).toBeUndefined();
});

if (process.env.PIXEL_BENCH === '1')
  it('times actual wrappers including input copies', () => {
    function median(label: string, fn: () => unknown) {
      fn();
      fn();
      const times = [];
      for (let i = 0; i < 9; i++) {
        const t = performance.now();
        fn();
        times.push(performance.now() - t);
      }
      console.log(label, times.sort((a, b) => a - b)[4]!.toFixed(2), 'ms');
    }
    const a = new Uint8ClampedArray(noise(1280 * 960 * 4).buffer),
      b = new Uint8ClampedArray(noise(a.length, 123).buffer);
    const out = new Uint8Array(a.length);
    median('BGRA JS', () => swap(a, out));
    median('BGRA Wasm', () => convertPixels(a, out, 'bgra'));
    for (const mode of ['ocr', 'table'] as const) {
      median(mode + ' gray JS', () => oldGray(a, mode === 'ocr'));
      median(mode + ' gray Wasm', () => grayscale(a, mode));
    }
    median('detail JS', () => scalarDetail(a, b, 1280));
    median('detail Wasm', () => acceleratedDetail(a, b, 1280));
    const w = 1600,
      h = 2200;
    const scan = noise(w * h);
    for (let i = 0; i < scan.length; i++)
      scan[i] = (i % w) % 240 === 7 || Math.floor(i / w) % 90 === 10 || scan[i]! < 8 ? 10 : 250;
    for (const [label, gray] of [
      ['scan', scan],
      ['noise', noise(w * h)],
    ] as const) {
      median(label + ' JS', () => [scalarRules(gray, w, h, false), scalarRules(gray, w, h, true)]);
      median(label + ' Wasm', () => acceleratedRules(gray, w, h));
    }
  }, 20000);

function oldGray(s: Uint8ClampedArray, ocr: boolean) {
  const p = new Uint8Array(s.length / 4);
  if (ocr)
    for (let i = 0; i < p.length; i++)
      p[i] = (77 * s[i * 4]! + 150 * s[i * 4 + 1]! + 29 * s[i * 4 + 2]!) >> 8;
  else for (let i = 0; i < p.length; i++) p[i] = (s[i * 4]! + s[i * 4 + 1]! + s[i * 4 + 2]!) / 3;
  return p;
}
function swap(s: Uint8ClampedArray, out: Uint8Array) {
  for (let i = 0; i < s.length; i += 4) {
    const red = s[i]!;
    s[i] = s[i + 2]!;
    s[i + 2] = red;
  }
  out.set(s);
}
it('preserves OCR luminance, table gray levels, PDFium colors and alpha including the final pixels', () => {
  const s = new Uint8ClampedArray(noise(131072 * 2 + 44).buffer);
  const out = new Uint8Array(s.length);
  expect(convertPixels(s, out, 'bgra')).toBe(true);
  const ref = new Uint8Array(out.length);
  swap(s.slice(), ref);
  expect(out.every((x, i) => x === ref[i])).toBe(true);
  copyBgra(s.subarray(0, 44), out.subarray(0, 44));
  expect(out.slice(0, 44)).toEqual(ref.slice(0, 44));
  for (const mode of ['ocr', 'table'] as const) {
    const expected = oldGray(s, mode === 'ocr');
    expect(grayscale(s, mode).every((x, i) => x === expected[i])).toBe(true);
  }
});
