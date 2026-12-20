import { resizeTarget, type Size } from './image';
import { ToolError } from './errors';
export type Page = Size & { blob: Blob; turns?: number };
export type Layout = {
  paper: string;
  direction: string;
  margin: number;
  fit: string;
  perPage?: number;
};
const stock = new Map([
  ['a4', [595.276, 841.89] as const],
  ['a5', [419.528, 595.276] as const],
  ['letter', [612, 792] as const],
  ['legal', [612, 1008] as const],
]);
function oriented(image: Size & { turns?: number }) {
  resizeTarget(image.width, image.height);
  const turns = image.turns ?? 0;
  if (![0, 1, 2, 3].includes(turns)) throw new ToolError('invalid');
  return turns % 2 ? { width: image.height, height: image.width } : image;
}

// Cell coordinates use a top-left origin, like the canvas preview.
export function sheets<T extends Size & { turns?: number }>(images: T[], layout: Layout) {
  const paper = stock.get(layout.paper),
    perPage = layout.perPage ?? 1;
  if (
    !images.length ||
    images.length > 20 ||
    !paper ||
    ![1, 2, 4, 6, 9].includes(perPage) ||
    !['auto', 'portrait', 'landscape'].includes(layout.direction) ||
    ![0, 5, 10, 20].includes(layout.margin) ||
    !['contain', 'cover'].includes(layout.fit)
  )
    throw new ToolError('invalid');
  const [short, long] = paper;
  const m = (layout.margin * 72) / 25.4,
    gap = (4 * 72) / 25.4;
  const across = Math.floor(Math.sqrt(perPage)),
    down = perPage / across;
  const result = [];
  for (let start = 0; start < images.length; start += perPage) {
    const group = images.slice(start, start + perPage);
    const sizes = group.map(oriented);
    const balance = sizes.reduce((n, s) => n + Math.sign(s.width - s.height), 0);
    const wide =
      layout.direction === 'landscape' ||
      (layout.direction === 'auto' && (across === down ? balance > 0 : balance < 0));
    const width = wide ? long : short,
      height = wide ? short : long;
    const cols = wide ? down : across,
      rows = wide ? across : down;
    const innerWidth = (width - 2 * m - gap * (cols - 1)) / cols,
      innerHeight = (height - 2 * m - gap * (rows - 1)) / rows;
    const cells = group.map((image, i) => {
      const size = sizes[i]!;
      const left = m + (i % cols) * (innerWidth + gap),
        top = m + Math.floor(i / cols) * (innerHeight + gap);
      const scale = (layout.fit === 'contain' ? Math.min : Math.max)(
        innerWidth / size.width,
        innerHeight / size.height,
      );
      const w = size.width * scale,
        h = size.height * scale;
      return {
        image,
        left,
        top,
        innerWidth,
        innerHeight,
        w,
        h,
        x: left + (innerWidth - w) / 2,
        y: top + (innerHeight - h) / 2,
      };
    });
    result.push({ width, height, cells });
  }
  return result;
}
// Fixed PDF objects and freshly encoded RGB JPEG streams only. No source names,
// paths, metadata or user-provided document fragments are interpolated.
export function photoPDF(images: Page[], layout: Layout) {
  const pages = sheets(images, layout);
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
      pages.map((_, i) => 3 + i * 2 + ' 0 R').join(' ') +
      ']',
  );
  let streamId = 3 + 2 * pages.length;
  pages.forEach((page, i) => {
    const id = 3 + i * 2;
    let resources = '',
      content = '';
    for (const [slot, cell] of page.cells.entries()) {
      const { image, w, h, x, innerWidth, innerHeight } = cell;
      const y = page.height - cell.y - h;
      const name = '/Photo' + slot;
      resources += name + ' ' + streamId++ + ' 0 R ';
      // Rotate the placement, keeping the encoded image bytes unchanged.
      const transform = [
        [w, 0, 0, h, x, y],
        [0, -h, w, 0, x, y + h],
        [-w, 0, 0, -h, x + w, y + h],
        [0, h, -w, 0, x + w, y],
      ][image.turns ?? 0]!;
      content +=
        'q\n' +
        nums(cell.left, page.height - cell.top - innerHeight, innerWidth, innerHeight) +
        ' re W n\n' +
        nums(...transform) +
        ' cm\n' +
        name +
        ' Do\nQ\n';
    }
    object(
      id,
      '/Type /Page /Parent 2 0 R /MediaBox [0 0 ' +
        nums(page.width, page.height) +
        '] /Resources << /XObject << ' +
        resources +
        '>> >> /Contents ' +
        (id + 1) +
        ' 0 R',
    );
    object(id + 1, '', content);
  });
  images.forEach((image, i) => {
    if (image.blob.type !== 'image/jpeg' || !image.blob.size) throw new ToolError('image');
    object(
      3 + pages.length * 2 + i,
      '/Type /XObject /Subtype /Image /Width ' +
        image.width +
        ' /Height ' +
        image.height +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',
      image.blob,
    );
  });
  const start = length,
    count = offsets.length + 1;
  add('xref\n0 ' + count + '\n0000000000 65535 f \n');
  for (const offset of offsets) add(String(offset).padStart(10, '0') + ' 00000 n \n');
  add('trailer\n<< /Size ' + count + ' /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF\n');
  return new Blob(parts, { type: 'application/pdf' });
}
