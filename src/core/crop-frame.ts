import type { Size } from './image';
import { bounds, type Crop } from './crop';

type Point = { x: number; y: number };
export type Handle = 'draw' | 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
const clamp = (value: number, max: number) => Math.max(0, Math.min(value, max));
export function moveFrame(area: Size, c: Crop, dx: number, dy: number): Crop {
  return {
    ...c,
    x: clamp(c.x + dx, area.width - c.width),
    y: clamp(c.y + dy, area.height - c.height),
  };
}

// A locked corner scales about the opposite corner. A side grip keeps the
// opposite edge fixed and expands symmetrically on the other axis.
export function dragFrame(
  area: Size,
  c: Crop,
  start: Point,
  p: Point,
  mode: Handle,
  ratio: number,
): Crop {
  const dx = p.x - start.x,
    dy = p.y - start.y;
  if (mode === 'move') return moveFrame(area, c, dx, dy);
  const fresh = mode === 'draw';
  const sx = fresh ? (dx < 0 ? -1 : 1) : mode.includes('w') ? -1 : mode.includes('e') ? 1 : 0;
  const sy = fresh ? (dy < 0 ? -1 : 1) : mode.includes('n') ? -1 : mode.includes('s') ? 1 : 0;
  const x = fresh ? start.x : c.x + ((1 - sx) * c.width) / 2;
  const y = fresh ? start.y : c.y + ((1 - sy) * c.height) / 2;
  const space = (origin: number, side: number, length: number) =>
    side === 0 ? 2 * Math.min(origin, length - origin) : side > 0 ? length - origin : origin;
  const maxW = space(x, sx, area.width),
    maxH = space(y, sy, area.height);
  if (maxW < 1 || maxH < 1) return c;
  let w = fresh ? Math.abs(dx) : c.width + dx * sx;
  let h = fresh ? Math.abs(dy) : c.height + dy * sy;
  if (ratio) {
    const wanted = !sx
      ? h * ratio
      : !sy
        ? w
        : fresh
          ? Math.min(w, h * ratio)
          : Math.abs(dx) >= Math.abs(dy) * ratio
            ? w
            : h * ratio;
    w = Math.min(maxW, maxH * ratio, Math.max(1, ratio, wanted));
    h = w / ratio;
  }
  const width = Math.max(1, Math.round(clamp(w, maxW)));
  const height = Math.max(1, Math.round(clamp(h, maxH)));
  return {
    ...c,
    width,
    height,
    x: Math.round(x - ((1 - sx) * width) / 2),
    y: Math.round(y - ((1 - sy) * height) / 2),
  };
}

export function centeredFrame(source: Size, angle: number, ratio: number, trim = false): Crop {
  const area = bounds(source, angle);
  let h = Math.min(area.height, area.width / ratio);
  if (trim && angle % 90 !== 0) {
    // Inverse-rotate the frame corners. Reserve a pixel for centring and
    // interpolation at the border of the image.
    const r = (angle * Math.PI) / 180,
      c = Math.abs(Math.cos(r)),
      s = Math.abs(Math.sin(r));
    h = Math.min(h, (source.width - 2) / (ratio * c + s), (source.height - 2) / (ratio * s + c));
  }
  const round = trim ? Math.floor : Math.round;
  const width = Math.max(1, round(h * ratio)),
    height = Math.max(1, round(h));
  return {
    x: Math.floor((area.width - width) / 2),
    y: Math.floor((area.height - height) / 2),
    width,
    height,
    angle,
  };
}

export function grip(c: Crop, p: Point, area: Size, px: number, py: number): Handle {
  const near = (v: number, at: number, length: number, pad: number) => {
    const a = Math.abs(v - at),
      b = Math.abs(v - at - length);
    return Math.min(a, b) <= Math.min(pad, length * 0.32) ? (a < b ? -1 : 1) : 0;
  };
  const x = near(p.x, c.x, c.width, px),
    y = near(p.y, c.y, c.height, py);
  const insideX = p.x >= c.x && p.x <= c.x + c.width,
    insideY = p.y >= c.y && p.y <= c.y + c.height;
  if (x && y) return y < 0 ? (x < 0 ? 'nw' : 'ne') : x < 0 ? 'sw' : 'se';
  if (x && insideY) return x < 0 ? 'w' : 'e';
  if (y && insideX) return y < 0 ? 'n' : 's';
  return insideX && insideY && (c.width !== area.width || c.height !== area.height)
    ? 'move'
    : 'draw';
}
