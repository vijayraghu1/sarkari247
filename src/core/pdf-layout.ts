import {
  PDFName,
  PDFNumber,
  PDFArray,
  PDFPage,
  pushGraphicsState,
  popGraphicsState,
  concatTransformationMatrix,
  rectangle,
  clip,
  endPath,
} from 'pdf-lib';
export type PrintSettings = {
  paper: string;
  orientation: string;
  width: number;
  height: number;
  top: number;
  right: number;
  bottom: number;
  left: number;
  margin: number;
  selected: number[];
};
const mm = 72 / 25.4;
export function applyLayout(page: PDFPage, s: PrintSettings, index: number) {
  const fail = (message: string): never => {
    throw new Error('This PDF needs different settings on page ' + (index + 1) + '. ' + message);
  };
  const unit = page.node.lookupMaybe(PDFName.of('UserUnit'), PDFNumber)?.asNumber() ?? 1;
  const media = page.getMediaBox(),
    crop = page.getCropBox();
  const angle = ((page.getRotation().angle % 360) + 360) % 360;
  const sideways = angle === 90 || angle === 270;
  // Map the four visual edges back to unrotated PDF coordinates.
  const edges = [s.top, s.right, s.bottom, s.left];
  if (![...edges, s.margin].every((n) => Number.isFinite(n) && n >= 0))
    fail('Use zero or positive millimetres.');
  const edge = (n: number) => (edges[(n + angle / 90) % 4]! * mm) / unit;
  const x = Math.max(media.x, crop.x) + edge(3),
    y = Math.max(media.y, crop.y) + edge(2);
  const w = Math.min(media.x + media.width, crop.x + crop.width) - x - edge(1);
  const h = Math.min(media.y + media.height, crop.y + crop.height) - y - edge(0);
  if (!(w * unit >= 1 && h * unit >= 1)) fail('Reduce the crop so some content remains.');
  const m = s.margin * mm;
  let width = w * unit + 2 * m,
    height = h * unit + 2 * m;
  if (s.paper !== 'fit') {
    const paper: Record<string, number[]> = {
      a3: [297, 420],
      a4: [210, 297],
      a5: [148, 210],
      letter: [215.9, 279.4],
      legal: [215.9, 355.6],
      custom: [s.width, s.height],
    };
    const dims = paper[s.paper];
    if (!dims || !dims.every((n) => Number.isFinite(n) && n >= 1 && n <= 5080))
      fail('Use a paper size between 1 and 5080 mm.');
    width = dims![0]! * mm;
    height = dims![1]! * mm;
    const wide =
      s.orientation === 'auto' ? (sideways ? h > w : w > h) : s.orientation === 'landscape';
    const swap = s.paper === 'custom' ? sideways : wide !== sideways;
    if (swap) [width, height] = [height, width];
  }
  if (!(width <= 14400 && height <= 14400 && width - 2 * m >= 1 && height - 2 * m >= 1))
    fail('Reduce the margins or choose larger paper.');
  const scale = Math.min((width - 2 * m) / w, (height - 2 * m) / h);
  const tx = (width - w * scale) / 2 - x * scale,
    ty = (height - h * scale) / 2 - y * scale;
  const ctx = page.doc.context;
  // Keep the original text and vector streams. Clip before painting into the new margins.
  const parts = page.node.Contents();
  if (parts) {
    const contents =
      parts instanceof PDFArray ? parts.asArray() : [page.node.get(PDFName.of('Contents'))!];
    const start = ctx.register(
      ctx.contentStream([
        pushGraphicsState(),
        concatTransformationMatrix(scale, 0, 0, scale, tx, ty),
        rectangle(x, y, w, h),
        clip(),
        endPath(),
      ]),
    );
    const end = ctx.register(ctx.contentStream([popGraphicsState()]));
    page.node.set(PDFName.of('Contents'), ctx.obj([start, ...contents, end]));
  }
  page.node.delete(PDFName.of('UserUnit'));
  for (const name of ['TrimBox', 'BleedBox', 'ArtBox']) page.node.delete(PDFName.of(name));
  page.setMediaBox(0, 0, width, height);
  page.setCropBox(0, 0, width, height);
}
