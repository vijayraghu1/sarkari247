import { ToolError } from './errors';

export type Format = 'image/jpeg' | 'image/webp' | 'image/png';
export type Options = Readonly<{
  cap: number;
  quality: number;
  format: Format;
  conversionBackground?: string;
}>;
export type Encoded = { blob: Blob; quality: number; width: number; height: number };
export const maxPixels = 12_000_000;
export type Size = { width: number; height: number };
export function resizeTarget(width: number, height: number): Size {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1)
    throw new ToolError('invalid');
  return dimensions(width, height);
}
export function proportional(value: number, from: number, to: number) {
  return Math.max(1, Math.round((value * to) / from));
}
export function options(value: unknown): asserts value is Options {
  if (
    !value ||
    typeof value !== 'object' ||
    Object.keys(value).length !== ('conversionBackground' in value ? 4 : 3) ||
    ('conversionBackground' in value &&
      (typeof value.conversionBackground !== 'string' ||
        !/^#[0-9a-f]{6}$/i.test(value.conversionBackground))) ||
    !('cap' in value) ||
    typeof value.cap !== 'number' ||
    !Number.isSafeInteger(value.cap) ||
    value.cap < 1 ||
    value.cap > 1e12 ||
    !('quality' in value) ||
    typeof value.quality !== 'number' ||
    !Number.isInteger(value.quality) ||
    value.quality < 10 ||
    value.quality > 100 ||
    !('format' in value) ||
    (!['image/jpeg', 'image/webp'].includes(String(value.format)) &&
      !(value.format === 'image/png' && 'conversionBackground' in value)) ||
    typeof value.format !== 'string'
  )
    throw new ToolError('invalid');
}
function requireImage(ok: boolean): asserts ok {
  if (!ok) throw new ToolError('image');
}
export function dimensions(width: number, height: number) {
  requireImage(width > 0 && height > 0);
  if (width > 8192 || height > 8192 || width * height > maxPixels) throw new ToolError('pixels');
  return { width, height };
}
function png(d: DataView) {
  requireImage(
    d.getUint32(0) === 0x89504e47 &&
      d.getUint32(4) === 0x0d0a1a0a &&
      d.getUint32(8) === 13 &&
      d.getUint32(12) === 0x49484452,
  );
  const size = dimensions(d.getUint32(16), d.getUint32(20));
  let offset = 33,
    content = false;
  for (let i = 0; i < 4096 && offset + 12 <= d.byteLength; i++) {
    const length = d.getUint32(offset),
      type = d.getUint32(offset + 4);
    offset += length + 12;
    requireImage(type !== 0x49484452 && type !== 0x6163544c && type !== 0x6663544c);
    if (type === 0x49444154) content = true;
    if (type === 0x49454e44) {
      requireImage(content && length === 0 && offset === d.byteLength);
      return size;
    }
  }
  throw new ToolError('image');
}
function jpeg(d: DataView) {
  requireImage(d.getUint16(0) === 0xffd8 && d.getUint16(d.byteLength - 2) === 0xffd9);
  let offset = 2;
  for (let i = 0; i < 1024 && offset + 4 < d.byteLength; i++) {
    requireImage(d.getUint8(offset++) === 255);
    while (offset < d.byteLength && d.getUint8(offset) === 255) offset++;
    requireImage(offset + 3 <= d.byteLength);
    const marker = d.getUint8(offset++),
      length = d.getUint16(offset);
    requireImage(length >= 2 && offset + length <= d.byteLength && marker !== 0xda);
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      requireImage(length >= 8);
      return dimensions(d.getUint16(offset + 5), d.getUint16(offset + 3));
    }
    offset += length;
  }
  throw new ToolError('image');
}
function webp(d: DataView) {
  requireImage(
    d.getUint32(0) === 0x52494646 &&
      d.getUint32(4, true) + 8 === d.byteLength &&
      d.getUint32(8) === 0x57454250,
  );
  let declared, actual;
  let offset = 12;
  for (let i = 0; i < 1024 && offset + 8 <= d.byteLength; i++) {
    const code = d.getUint32(offset),
      length = d.getUint32(offset + 4, true);
    offset += 8;
    requireImage(offset + length <= d.byteLength && code !== 0x414e494d && code !== 0x414e4d46);
    if (code === 0x56503858) {
      requireImage(length === 10 && offset === 20 && !(d.getUint8(offset) & 2));
      const u24 = (at: number) => d.getUint16(at, true) + (d.getUint8(at + 2) << 16);
      declared = dimensions(u24(offset + 4) + 1, u24(offset + 7) + 1);
    }
    if (code === 0x56503820) {
      requireImage(
        !actual &&
          length >= 10 &&
          d.getUint16(offset + 3) === 0x9d01 &&
          d.getUint8(offset + 5) === 42,
      );
      actual = dimensions(
        d.getUint16(offset + 6, true) & 16383,
        d.getUint16(offset + 8, true) & 16383,
      );
    }
    if (code === 0x5650384c) {
      requireImage(!actual && length >= 5 && d.getUint8(offset) === 47);
      const bits = d.getUint32(offset + 1, true);
      actual = dimensions((bits & 16383) + 1, ((bits >>> 14) & 16383) + 1);
    }
    offset += length + (length % 2);
  }
  requireImage(offset === d.byteLength && !!actual);
  if (declared) requireImage(declared.width === actual.width && declared.height === actual.height);
  return actual;
}
export async function inspectImage(file: Blob, name: string, internal = false) {
  if (file.size > (internal ? 50_000_000 : 12_000_000)) throw new ToolError('pixels');
  requireImage(file.size >= 26);
  const type = /\.(?:jpe?g|jpe|jfif|jif|jfi|pjpeg)$/i.test(name)
    ? 'image/jpeg'
    : /\.png$/i.test(name)
      ? 'image/png'
      : /\.webp$/i.test(name)
        ? 'image/webp'
        : '';
  requireImage(
    type !== '' &&
      (!file.type ||
        type === file.type ||
        file.type === 'application/octet-stream' ||
        (type === 'image/jpeg' && ['image/jpg', 'image/pjpeg', 'image/jfif'].includes(file.type)) ||
        (type === 'image/png' && file.type === 'image/x-png')),
  );
  const view = new DataView(await file.arrayBuffer());
  const size = type === 'image/png' ? png(view) : type === 'image/jpeg' ? jpeg(view) : webp(view);
  return { ...size, type };
}
export function oriented(size: { width: number; height: number }, width: number, height: number) {
  return (
    (size.width === width && size.height === height) ||
    (size.height === width && size.width === height)
  );
}
// Probe the requested ceiling, then search for a fitting quality. The measured blob decides.
export async function fit(opts: Options, encode: (q: number) => Promise<Blob>) {
  options(opts);
  let low = 10,
    high = opts.quality;
  let best: { blob: Blob; quality: number } | undefined;
  let q = high;
  while (low <= high) {
    const blob = await encode(q);
    if (blob.type !== opts.format || !blob.size) throw new ToolError('codec');
    if (blob.size <= opts.cap) {
      best = { blob, quality: q };
      low = q + 1;
    } else high = q - 1;
    q = Math.floor((low + high) / 2);
  }
  if (!best) throw new ToolError('target');
  return best;
}
