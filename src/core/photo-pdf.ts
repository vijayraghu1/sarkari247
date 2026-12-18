import { resizeTarget, type Size } from './image';
import { ToolError } from './errors';
export type Page = Size & { blob: Blob };
export type Layout = { paper: string; direction: string; margin: number; fit: string };
export function placement(image: Size, layout: Layout) {
  resizeTarget(image.width, image.height);
  if (
    !['a4', 'letter'].includes(layout.paper) ||
    !['auto', 'portrait', 'landscape'].includes(layout.direction) ||
    ![0, 5, 10, 20].includes(layout.margin) ||
    !['contain', 'cover'].includes(layout.fit)
  )
    throw new ToolError('invalid');
  const wide =
    layout.direction === 'landscape' || (layout.direction === 'auto' && image.width > image.height);
  const short = layout.paper === 'a4' ? 595.276 : 612,
    long = layout.paper === 'a4' ? 841.89 : 792;
  const width = wide ? long : short,
    height = wide ? short : long,
    m = (layout.margin * 72) / 25.4;
  const innerWidth = width - 2 * m,
    innerHeight = height - 2 * m;
  const scale = (layout.fit === 'contain' ? Math.min : Math.max)(
    innerWidth / image.width,
    innerHeight / image.height,
  );
  const w = image.width * scale,
    h = image.height * scale;
  return {
    width,
    height,
    m,
    innerWidth,
    innerHeight,
    w,
    h,
    x: (width - w) / 2,
    y: (height - h) / 2,
  };
}
// Fixed PDF objects and freshly encoded RGB JPEG streams only. No source names,
// paths, metadata or user-provided document fragments are interpolated.
export function photoPDF(pages: Page[], layout: Layout) {
  if (!pages.length || pages.length > 20) throw new ToolError('invalid');
  const parts: BlobPart[] = [],
    offsets: number[] = [];
  let length = 0;
  function add(part: string | Blob) {
    parts.push(part);
    length += typeof part === 'string' ? part.length : part.size;
  }
  function object(id: number, body: string, stream?: Blob | string) {
    offsets.push(length);
    add(id + ' 0 obj\n<< ' + body);
    if (stream !== undefined) {
      add(
        ' /Length ' + (typeof stream === 'string' ? stream.length : stream.size) + ' >>\nstream\n',
      );
      add(stream);
      add('\nendstream');
    } else add(' >>');
    add('\nendobj\n');
  }
  const nums = (...values: number[]) => values.map((n) => n.toFixed(4)).join(' ');
  add('%PDF-1.4\n');
  add(new Blob([new Uint8Array([37, 226, 227, 207, 211, 10])]));
  object(1, '/Type /Catalog /Pages 2 0 R');
  object(
    2,
    '/Type /Pages /Count ' +
      pages.length +
      ' /Kids [' +
      pages.map((_, i) => 3 + i * 3 + ' 0 R').join(' ') +
      ']',
  );
  pages.forEach((image, i) => {
    if (image.blob.type !== 'image/jpeg' || !image.blob.size) throw new ToolError('image');
    const p = placement(image, layout),
      id = 3 + i * 3;
    object(
      id,
      '/Type /Page /Parent 2 0 R /MediaBox [0 0 ' +
        nums(p.width, p.height) +
        '] /Resources << /XObject << /Photo ' +
        (id + 1) +
        ' 0 R >> >> /Contents ' +
        (id + 2) +
        ' 0 R',
    );
    object(
      id + 1,
      '/Type /XObject /Subtype /Image /Width ' +
        image.width +
        ' /Height ' +
        image.height +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',
      image.blob,
    );
    object(
      id + 2,
      '',
      'q\n' +
        nums(p.m, p.m, p.innerWidth, p.innerHeight) +
        ' re W n\n' +
        nums(p.w, 0, 0, p.h, p.x, p.y) +
        ' cm\n/Photo Do\nQ',
    );
  });
  const start = length,
    count = offsets.length + 1;
  add('xref\n0 ' + count + '\n0000000000 65535 f \n');
  for (const offset of offsets) add(String(offset).padStart(10, '0') + ' 00000 n \n');
  add('trailer\n<< /Size ' + count + ' /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF\n');
  return new Blob(parts, { type: 'application/pdf' });
}
