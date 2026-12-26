import { dimensions, inspectImage } from '../core/image';
import { ToolError } from '../core/errors';
import { inputFormat, checkSignature } from '../core/inputs';

export function decode(file: File, signal: AbortSignal, avif: boolean | 'tiff' = false) {
  return new Promise<Blob>((resolve, reject) => {
    if (signal.aborted) throw new ToolError('cancelled');
    const worker = new Worker(new URL('../workers/decode.worker.ts', import.meta.url), {
      type: 'module',
    });
    const timer = setTimeout(() => stop(new ToolError('timeout')), 150000);
    function cancel() {
      stop(new ToolError('cancelled'));
    }
    function stop(result: Blob | ToolError) {
      clearTimeout(timer);
      worker.terminate();
      signal.removeEventListener('abort', cancel);
      if (result instanceof Blob) resolve(result);
      else reject(result);
    }
    signal.addEventListener('abort', cancel, { once: true });
    worker.onerror = worker.onmessageerror = () => stop(new ToolError('decode'));
    worker.onmessage = ({ data }) =>
      stop(
        data?.blob instanceof Blob
          ? data.blob
          : new ToolError(data?.code === 'pixels' ? 'pixels' : 'decode'),
      );
    worker.postMessage(avif ? { file, avif } : file);
  });
}

async function raster(source: Blob, width: number, height: number) {
  dimensions(width, height);
  const image = new Image(width, height);
  const url = URL.createObjectURL(source);
  try {
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new ToolError('decode');
    context.drawImage(image, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new ToolError('decode')))),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
async function vector(file: File) {
  if (file.size > 1000000) throw new ToolError('vector');
  const text = await file.text();
  if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(text)) throw new ToolError('vector');
  const root = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
  if (root.localName !== 'svg' || root.childElementCount > 3000) throw new ToolError('vector');
  const nodes = [root, ...root.querySelectorAll('*')];
  if (nodes.length > 3000) throw new ToolError('vector');
  for (const node of nodes) {
    if (
      node.namespaceURI !== 'http://www.w3.org/2000/svg' ||
      !/^(svg|g|path|circle|ellipse|rect|polygon|polyline|line|title|desc|defs|linearGradient|radialGradient|stop|text|tspan)$/.test(
        node.localName,
      )
    )
      throw new ToolError('vector');
    for (const attr of node.attributes) {
      if (
        !/^(xmlns|id|viewBox|preserveAspectRatio|width|height|[xy][12]?|c[xy]|r[xy]?|d|points|fill|stroke|stroke-width|stroke-linecap|stroke-linejoin|fill-rule|opacity|fill-opacity|stroke-opacity|transform|offset|stop-color|stop-opacity|gradientUnits|font-size|text-anchor|version)$/.test(
          attr.name,
        ) ||
        /url\s*\(|\\|\/\*/i.test(attr.value)
      )
        throw new ToolError('vector');
    }
  }
  const box = root
    .getAttribute('viewBox')
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  const size = (key: string, index: number) =>
    Math.ceil(Number(root.getAttribute(key)?.replace(/px$/, '') ?? box?.[index]));
  const width = size('width', 2),
    height = size('height', 3);
  dimensions(width, height);
  root.setAttribute('width', String(width));
  root.setAttribute('height', String(height));
  return raster(
    new Blob([new XMLSerializer().serializeToString(root)], { type: 'image/svg+xml' }),
    width,
    height,
  );
}

// The picker derives MIME from the name. Keep the original for size checks and
// build a separate, correctly typed preview only for recognized raster bytes.
async function rasterInput(original: File) {
  const bytes = new Uint8Array(await original.slice(0, 64).arrayBuffer());
  const head = String.fromCharCode(...bytes);
  let ext = '';
  if (head.startsWith('\xff\xd8\xff')) ext = 'jpeg';
  else if (head.startsWith('\x89PNG\r\n\x1a\n')) ext = 'png';
  else if (head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP') ext = 'webp';
  else if (/^GIF8[79]a/.test(head)) ext = 'gif';
  else if (head.startsWith('BM')) ext = 'bmp';
  else if (head.slice(4, 8) === 'ftyp') {
    if (/avif|avis/.test(head)) ext = 'avif';
    else if (/heic|heix|hevc|hevx/.test(head)) ext = 'heic';
  }
  if (!ext) return original;
  let content: Blob = original;
  if (ext === 'jpeg') {
    const tail = new DataView(await original.slice(-2).arrayBuffer());
    if (tail.getUint16(0) !== 0xffd9) {
      // Some scanners append padding or metadata after the JPEG end marker.
      const data = new Uint8Array(await original.arrayBuffer());
      for (let i = data.length - 1; i > 2; i--) {
        if (data[i] === 0xd9 && data[i - 1] === 0xff) {
          content = original.slice(0, i + 1);
          break;
        }
      }
    }
  }
  return new File([content], 'input.' + ext, { type: 'image/' + ext });
}

export async function prepareImage(original: File, signal: AbortSignal, loading: () => void) {
  if (!inputFormat(original.name)) throw new ToolError('image');
  if (original.size > 12000000) throw new ToolError('pixels');
  const file = await rasterInput(original);
  if (signal.aborted) throw new ToolError('cancelled');
  const kind = inputFormat(file.name);
  if (!kind) throw new ToolError('image');
  let animation;
  if (kind === 'JPEG' || kind === 'PNG' || kind === 'WEBP') {
    try {
      return { kind, file, header: await inspectImage(file, file.name), still: false };
    } catch (e) {
      if (kind === 'JPEG' || !(e instanceof ToolError) || e.code !== 'image') throw e;
      const bytes = new Uint8Array(await file.arrayBuffer());
      checkSignature(kind, bytes);
      const view = new DataView(bytes.buffer);
      if (kind === 'WEBP') {
        if (bytes.length < 30 || view.getUint32(12) !== 0x56503858 || !(bytes[20]! & 2)) throw e;
        const side = (at: number) =>
          1 + view.getUint16(at, true) + 256 * 256 * view.getUint8(at + 2);
        animation = dimensions(side(24), side(27));
      } else {
        let offset = 33;
        for (let count = 0; count < 4096 && offset + 12 <= bytes.length; count++) {
          const tag = view.getUint32(offset + 4);
          if (tag === 0x49444154) break;
          if (tag === 0x6163544c) {
            animation = dimensions(view.getUint32(16), view.getUint32(20));
            break;
          }
          offset += view.getUint32(offset) + 12;
        }
        if (!animation) throw e;
      }
    }
  }
  let blob: Blob;
  if (animation) blob = await raster(file, animation.width, animation.height);
  else if (kind === 'SVG') blob = await vector(file);
  else {
    const bytes = new Uint8Array(await file.slice(0, 128).arrayBuffer());
    checkSignature(kind, bytes);
    if (kind === 'GIF' || kind === 'BMP') {
      const d = new DataView(bytes.buffer);
      const small = kind === 'GIF' || d.getUint32(14, true) === 12;
      const pos = kind === 'GIF' ? 6 : 18;
      blob = await raster(
        file,
        small ? d.getUint16(pos, true) : d.getInt32(pos, true),
        small ? d.getUint16(pos + 2, true) : Math.abs(d.getInt32(pos + 4, true)),
      );
    } else {
      loading();
      blob = await decode(file, signal);
    }
  }
  const normalized = new File([blob], 'preview.png', { type: 'image/png' });
  return {
    kind,
    file: normalized,
    header: await inspectImage(normalized, normalized.name, true),
    still: true,
  };
}
