import { ToolError } from './errors';
import { fit, options, proportional, resizeTarget, type Options, type Size } from './image';

// Find a useful resolution at moderate quality first, then spend any spare bytes
// on quality. Every probe is drawn from the original, never from a previous JPEG.
export async function fitSmaller(
  source: Size,
  opts: Options,
  encode: (size: Size, quality: number) => Promise<Blob>,
) {
  options(opts);
  resizeTarget(source.width, source.height);
  if (opts.conversionBackground) throw new ToolError('invalid');
  const edge = Math.max(source.width, source.height);
  const sizeAt = (n: number) => ({
    width: proportional(source.width, edge, n),
    height: proportional(source.height, edge, n),
  });
  const quality = Math.min(opts.quality, 48);
  // Avoid returning a handful of pixels just to satisfy an unrealistic limit.
  const floor = Math.min(64, edge - 1);
  if (!floor) throw new ToolError('target');
  let low = floor - 1,
    high = edge;
  let side = Math.max(floor, Math.floor(edge * 0.8));
  let candidate: Blob | undefined;
  for (let i = 0; i < 8 && high > low + 1; i++) {
    const probe = await encode(sizeAt(side), quality);
    if (!probe.size || probe.type !== opts.format) throw new ToolError('codec');
    if (probe.size <= opts.cap) {
      candidate = probe;
      low = side;
    } else high = side;
    if (candidate) {
      if (high - low <= Math.max(2, low * 0.035)) break;
      side = Math.floor((low + high) / 2);
    } else {
      const ratio = Math.min(0.8, Math.sqrt(opts.cap / probe.size));
      side = Math.max(floor, Math.floor(side * ratio));
    }
  }
  const size = sizeAt(candidate ? low : floor);
  const best = await fit(opts, async (q) =>
    q === quality && candidate ? candidate : encode(size, q),
  );
  return { ...size, ...best };
}
