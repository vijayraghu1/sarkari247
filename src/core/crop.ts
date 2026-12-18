import { type Size, resizeTarget } from './image';
import { ToolError } from './errors';
export type Crop = Size & { x: number; y: number; angle: number };
export function bounds(source: Size, angle: number) {
  if (!Number.isFinite(angle) || Math.abs(angle) > 180) throw new ToolError('invalid');
  const { width, height } = source;
  if (angle % 90 === 0)
    return angle % 180 === 0 ? { width, height } : { width: height, height: width };
  const radians = (Math.abs(angle) * Math.PI) / 180;
  const c = Math.abs(Math.cos(radians)),
    s = Math.sin(radians);
  return { width: Math.ceil(width * c + height * s), height: Math.ceil(width * s + height * c) };
}
export function validateCrop(source: Size, crop: Crop) {
  resizeTarget(crop.width, crop.height);
  const { x, y, angle } = crop;
  const area = bounds(source, angle);
  if (
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    x < 0 ||
    y < 0 ||
    x + crop.width > area.width ||
    y + crop.height > area.height
  )
    throw new ToolError('invalid');
  return crop;
}
export function rotateCrop(source: Size, crop: Crop, right: boolean): Crop {
  const { width, height } = bounds(source, crop.angle);
  const degrees = Math.round((crop.angle + (right ? 90 : -90)) * 10) / 10;
  return {
    angle: degrees > 180 ? degrees - 360 : degrees < -180 ? degrees + 360 : degrees,
    x: right ? height - crop.y - crop.height : crop.y,
    y: right ? crop.x : width - crop.x - crop.width,
    width: crop.height,
    height: crop.width,
  };
}
// Keep the full frame for uncut images. For an existing selection, rotate its
// centre around the source centre and retain the chosen pixel dimensions.
export function adjustAngle(source: Size, crop: Crop, angle: number): Crop {
  const before = bounds(source, crop.angle),
    after = bounds(source, angle);
  if (crop.width === before.width && crop.height === before.height)
    return { ...after, x: 0, y: 0, angle };
  const dx = crop.x + (crop.width - before.width) / 2,
    dy = crop.y + (crop.height - before.height) / 2;
  const radians = ((angle - crop.angle) * Math.PI) / 180,
    c = Math.cos(radians),
    s = Math.sin(radians);
  const width = Math.min(crop.width, after.width),
    height = Math.min(crop.height, after.height);
  const place = (offset: number, space: number) =>
    Math.min(space, Math.max(0, Math.round(space / 2 + offset)));
  return {
    angle,
    width,
    height,
    x: place(dx * c - dy * s, after.width - width),
    y: place(dx * s + dy * c, after.height - height),
  };
}
export function rotateContext(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  source: Size,
  angle: number,
) {
  const area = bounds(source, angle);
  ctx.translate(area.width / 2, area.height / 2);
  ctx.rotate((angle * Math.PI) / 180);
  ctx.translate(-source.width / 2, -source.height / 2);
}
