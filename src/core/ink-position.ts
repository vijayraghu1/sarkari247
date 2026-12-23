import type { Ink } from './pdf-pages';

type Point = Ink['points'][number];
type Page = { width: number; height: number; turn: number };
type Metrics = Pick<
  TextMetrics,
  | 'width'
  | 'actualBoundingBoxAscent'
  | 'actualBoundingBoxDescent'
  | 'actualBoundingBoxLeft'
  | 'actualBoundingBoxRight'
>;

// Coordinates are fractions of the page as it was oriented when the mark was drawn.
function rotate({ x, y }: Point, degrees: number): Point {
  switch ((degrees + 360) % 360) {
    case 90:
      return { x: 1 - y, y: x };
    case 180:
      return { x: 1 - x, y: 1 - y };
    case 270:
      return { x: y, y: 1 - x };
    default:
      return { x, y };
  }
}

export function position(mark: Ink, page: Page, measure: (text: string, size: number) => Metrics) {
  const turn = page.turn - mark.turn;
  const w = turn % 180 ? page.height : page.width;
  const h = turn % 180 ? page.width : page.height;
  const size = (mark.size * Math.max(w, h)) / 1000;
  const first = mark.points[0]!;
  let left = first.x,
    right = first.x,
    top = first.y,
    bottom = first.y;
  if (mark.tool === 'text') {
    const m = measure(mark.text, size);
    left -= Math.max(0, m.actualBoundingBoxLeft) / w;
    right += Math.max(m.width, m.actualBoundingBoxRight) / w;
    top -= Math.max(size * 0.8, m.actualBoundingBoxAscent) / h;
    bottom += Math.max(0, m.actualBoundingBoxDescent) / h;
  } else {
    const radius = ['highlight', 'whiteout', 'redact'].includes(mark.tool) ? 0 : size / 2;
    for (const p of mark.points) {
      left = Math.min(left, p.x - radius / w);
      right = Math.max(right, p.x + radius / w);
      top = Math.min(top, p.y - radius / h);
      bottom = Math.max(bottom, p.y + radius / h);
    }
  }
  const a = rotate({ x: left, y: top }, turn),
    b = rotate({ x: right, y: bottom }, turn);
  const bounds = {
    left: Math.min(a.x, b.x),
    top: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
  function hit(screen: Point, tolerance: number) {
    const p = rotate(screen, -turn);
    const x = p.x * w,
      y = p.y * h;
    if (
      x < left * w - tolerance ||
      x > right * w + tolerance ||
      y < top * h - tolerance ||
      y > bottom * h + tolerance
    )
      return false;
    if (mark.tool === 'ellipse') {
      return (
        Math.hypot(
          (2 * x - (right + left) * w) / ((right - left) * w + 2 * tolerance),
          (2 * y - (top + bottom) * h) / ((bottom - top) * h + 2 * tolerance),
        ) <= 1
      );
    }
    if (!['pen', 'sign', 'line', 'arrow'].includes(mark.tool)) return true;
    // Check distance to the stroke so empty space inside a drawing stays selectable.
    return mark.points.some((end, i) => {
      const start = mark.points[i - 1] ?? end;
      const dx = (end.x - start.x) * w,
        dy = (end.y - start.y) * h;
      const px = x - start.x * w,
        py = y - start.y * h;
      const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(px - t * dx, py - t * dy) <= tolerance + size / 2;
    });
  }
  function shift(from: Point, to: Point): Ink {
    const start = rotate(from, -turn),
      end = rotate(to, -turn);
    // A stroke already touching an edge must not jump on the other axis.
    const dx = Math.max(Math.min(0, -left), Math.min(Math.max(0, 1 - right), end.x - start.x));
    const dy = Math.max(Math.min(0, -top), Math.min(Math.max(0, 1 - bottom), end.y - start.y));
    if (!dx && !dy) return mark;
    return { ...mark, points: mark.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) };
  }
  // Scale in the visible page coordinate system, then store points in their original orientation.
  function resize(anchor: Point, factor: number, vertical = factor): Ink {
    if (!Number.isFinite(factor) || !Number.isFinite(vertical)) return mark;
    const available = (start: number, span: number, fixed: number) =>
      Math.max(
        1,
        Math.min(
          fixed > start ? fixed / (fixed - start) : Infinity,
          fixed < start + span ? (1 - fixed) / (start + span - fixed) : Infinity,
        ),
      );
    const maxX = available(bounds.left, bounds.width, anchor.x);
    const maxY = available(bounds.top, bounds.height, anchor.y);
    const free =
      ['box', 'ellipse', 'highlight', 'whiteout', 'redact'].includes(mark.tool) &&
      factor !== vertical;
    const min = Math.min(1, 4 / Math.max(bounds.width * page.width, bounds.height * page.height));
    const uniform = Math.max(min, Math.min(maxX, maxY, factor));
    const sx = free ? Math.max(0.04, Math.min(maxX, factor)) : uniform;
    const sy = free ? Math.max(0.04, Math.min(maxY, vertical)) : uniform;
    if (sx === 1 && sy === 1) return mark;
    return {
      ...mark,
      size: mark.size * Math.min(sx, sy),
      points: mark.points.map((p) => {
        const q = rotate(p, turn);
        return rotate(
          { x: anchor.x + (q.x - anchor.x) * sx, y: anchor.y + (q.y - anchor.y) * sy },
          -turn,
        );
      }),
    };
  }
  return { bounds, hit, shift, resize };
}
