import {
  concatTransformationMatrix,
  pushGraphicsState,
  popGraphicsState,
  rgb,
  LineCapStyle,
  type PDFPage,
  type PDFFont,
  StandardFonts,
} from 'pdf-lib';
import type { Sheet } from './pdf-pages';
import { drawScript } from './pdf-script';

export async function paintInk(page: PDFPage, sheet: Sheet, fonts: Map<string, PDFFont>) {
  const media = page.getMediaBox(),
    crop = page.getCropBox();
  const x = Math.max(media.x, crop.x),
    y = Math.max(media.y, crop.y);
  const w = Math.min(media.x + media.width, crop.x + crop.width) - x;
  const h = Math.min(media.y + media.height, crop.y + crop.height) - y;
  if (!(w > 0 && h > 0)) throw new Error('Unsupported page bounds.');
  // Work in the orientation in which each mark was made, even after reordering and rotation.
  for (const mark of sheet.ink ?? []) {
    const angle = (((page.getRotation().angle - sheet.turn + mark.turn) % 360) + 360) % 360;
    const width = angle % 180 ? h : w,
      height = angle % 180 ? w : h;
    const matrix: [number, number, number, number, number, number] =
      angle === 90
        ? [0, 1, -1, 0, x + w, y]
        : angle === 180
          ? [-1, 0, 0, -1, x + w, y + h]
          : angle === 270
            ? [0, -1, 1, 0, x, y + h]
            : [1, 0, 0, 1, x, y];
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...matrix));
    const points = mark.points.map((p) => ({ x: p.x * width, y: (1 - p.y) * height }));
    const a = points[0]!,
      b = points.at(-1)!;
    const c = parseInt(mark.color.slice(1), 16);
    const color = rgb((c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255);
    const size = (mark.size * Math.max(w, h)) / 1000;
    const box = {
      x: Math.min(a.x, b.x),
      y: Math.min(a.y, b.y),
      width: Math.abs(a.x - b.x),
      height: Math.abs(a.y - b.y),
    };
    switch (mark.tool) {
      case 'text': {
        const decorate = (length: number) => {
          if (mark.decoration === 'underline' || mark.decoration === 'strike')
            page.drawRectangle({
              x: a.x,
              y: a.y + size * (mark.decoration === 'underline' ? -0.195 : 0.255),
              width: length,
              height: size * 0.055,
              color,
            });
        };
        const frame = (width: number) => {
          if (mark.decoration !== 'frame' && mark.decoration !== 'note') return;
          page.drawRectangle({
            x: a.x - size * 0.2,
            y: a.y - size * 0.35,
            width: width + size * 0.4,
            height: size * 1.35,
            ...(mark.decoration === 'note'
              ? { color: rgb(1, 0.96, 0.66) }
              : { borderColor: color, borderWidth: size / 18 }),
          });
        };
        if (mark.script) {
          frame((mark.script.advance * size) / mark.script.em);
          drawScript(page, mark.script, [1, 0, 0, 1, a.x, a.y], size, mark.color);
          decorate((mark.script.advance * size) / mark.script.em);
          break;
        }
        const name = mark.font ?? StandardFonts.Helvetica;
        let font = fonts.get(name);
        if (!font) {
          font = await page.doc.embedFont(name as StandardFonts);
          fonts.set(name, font);
        }
        frame(font.widthOfTextAtSize(mark.text, size));
        page.drawText(mark.text, { ...a, color, font, size });
        decorate(font.widthOfTextAtSize(mark.text, size));
        break;
      }
      case 'redact':
        page.drawRectangle({ ...box, color: rgb(0, 0, 0) });
        break;
      case 'highlight':
      case 'whiteout':
        page.drawRectangle({ ...box, color, opacity: mark.tool === 'whiteout' ? 1 : 0.35 });
        break;
      case 'box':
        page.drawRectangle({ ...box, borderColor: color, borderWidth: size });
        break;
      case 'ellipse':
        page.drawEllipse({
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
          xScale: box.width / 2,
          yScale: box.height / 2,
          borderColor: color,
          borderWidth: size,
        });
        break;
      default:
        for (let i = 1; i < points.length; i++)
          page.drawLine({
            start: points[i - 1]!,
            end: points[i]!,
            color,
            thickness: size,
            lineCap: LineCapStyle.Round,
          });
    }
    page.pushOperators(popGraphicsState());
  }
}
