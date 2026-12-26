// Baseline little-endian TIFF, one chunky RGBA strip with unassociated alpha.
export function tiff(canvas: HTMLCanvasElement, dpi = 96) {
  const { width: w, height: h } = canvas;
  if (!w || !h || w * h > 12000000) throw new Error('Choose a smaller image.');
  const pixels = canvas.getContext('2d')!.getImageData(0, 0, w, h).data;
  const header = new ArrayBuffer(208),
    d = new DataView(header);
  d.setUint16(0, 0x4949);
  d.setUint16(2, 42, true);
  d.setUint32(4, 8, true);
  const tags = [
    [256, 4, w],
    [257, 4, h],
    [258, 3, 184, 4],
    [259, 3, 1],
    [262, 3, 2],
    [273, 4, 208],
    [277, 3, 4],
    [278, 4, h],
    [279, 4, pixels.length],
    [282, 5, 192],
    [283, 5, 200],
    [284, 3, 1],
    [296, 3, 2],
    [338, 3, 2],
  ] as const;
  d.setUint16(8, tags.length, true);
  tags.forEach(([tag, type, value, count], i) => {
    const offset = 10 + i * 12;
    d.setUint16(offset, tag, true);
    d.setUint16(offset + 2, type, true);
    d.setUint32(offset + 4, count ?? 1, true);
    d.setUint32(offset + 8, value, true);
  });
  for (let i = 184; i < 192; i += 2) d.setUint16(i, 8, true);
  for (const i of [192, 200]) {
    d.setUint32(i, dpi, true);
    d.setUint32(i + 4, 1, true);
  }
  return new Blob([header, pixels], { type: 'image/tiff' });
}
export function photoTiff(image: HTMLImageElement) {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  try {
    canvas.getContext('2d')!.drawImage(image, 0, 0);
    return tiff(canvas);
  } finally {
    canvas.width = canvas.height = 0;
  }
}
// Canvas encoders may already have emitted a 96 DPI pHYs chunk.
export async function pngDensity(blob: Blob, dpi: number) {
  const data = new DataView(await blob.arrayBuffer());
  const chunk = new DataView(new ArrayBuffer(21));
  chunk.setUint32(0, 9);
  chunk.setUint32(4, 0x70485973);
  for (const i of [8, 12]) chunk.setUint32(i, Math.round(dpi / 0.0254));
  chunk.setUint8(16, 1);
  let crc = -1;
  for (let i = 4; i < 17; i++) {
    crc ^= chunk.getUint8(i);
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  chunk.setUint32(17, ~crc);
  for (let i = 33; i + 12 <= data.byteLength; i += 12 + data.getUint32(i)) {
    const tag = data.getUint32(i + 4);
    if (tag === 0x70485973 || tag === 0x49444154)
      return new Blob(
        [
          blob.slice(0, i),
          chunk.buffer,
          blob.slice(tag === 0x49444154 ? i : i + 12 + data.getUint32(i)),
        ],
        { type: 'image/png' },
      );
  }
  throw new Error('Invalid PNG output.');
}
