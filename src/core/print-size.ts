import { resizeTarget } from './image';
export function printSize(width: number, height: number, unit: string, dpi: number) {
  const ratio = unit === 'px' ? 1 : unit === 'mm' ? dpi / 25.4 : unit === 'cm' ? dpi / 2.54 : dpi;
  return resizeTarget(
    unit === 'px' ? width : Math.round(width * ratio),
    unit === 'px' ? height : Math.round(height * ratio),
  );
}
// Only write JFIF on newly encoded JPEGs. Do not modify an uploaded file.
async function jfif(file: Blob) {
  const d = new DataView(await file.slice(0, 20).arrayBuffer());
  if (
    d.byteLength < 20 ||
    d.getUint32(0) !== 0xffd8ffe0 ||
    d.getUint16(4) < 16 ||
    d.getUint32(6) !== 0x4a464946 ||
    d.getUint8(10) !== 0
  )
    return;
  return d;
}
export async function density(file: Blob) {
  const d = await jfif(file);
  if (!d || d.getUint16(14) !== d.getUint16(16)) return;
  const n = d.getUint16(14);
  return d.getUint8(13) === 1 ? n : d.getUint8(13) === 2 ? Math.round(n * 2.54) : undefined;
}
export async function setDensity(blob: Blob, dpi: number) {
  if (!Number.isInteger(dpi) || dpi < 1 || dpi > 1200 || blob.type !== 'image/jpeg')
    throw new Error('Invalid print resolution');
  const jf = await jfif(blob);
  const header =
    jf ??
    new DataView(
      new Uint8Array([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0])
        .buffer,
    );
  header.setUint8(13, 1);
  header.setUint16(14, dpi);
  header.setUint16(16, dpi);
  return new Blob([header.buffer as ArrayBuffer, blob.slice(jf ? 20 : 2)], { type: blob.type });
}
