import { ToolError } from './errors';
import { fit, proportional, type Encoded, type Options, type Size } from './image';

// Compare decoded pixels at a common viewing size. The extra difference between
// neighbouring pixels penalises blurred strokes as well as false block edges.
export function detailError(a: Uint8ClampedArray, b: Uint8ClampedArray, width: number) {
  const stride = width * 4;
  if (!a.length || a.length !== b.length || a.length % stride !== 0) throw new ToolError('failed');
  let error = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i]! - b[i]!;
    error += d * d;
    if (i % stride >= 4) error += 0.5 * (d - (a[i - 4]! - b[i - 4]!)) ** 2;
    if (i >= stride) error += 0.5 * (d - (a[i - stride]! - b[i - stride]!)) ** 2;
  }
  return error;
}

// A larger raster at a lower encoder setting can preserve more lettering.
// For smooth gradients a smaller raster with a higher setting may win instead.
export async function refineCopy(
  source: Size,
  opts: Options,
  first: Encoded,
  encode: (size: Size, quality: number) => Promise<Blob>,
  measure: (blob: Blob) => Promise<number>,
) {
  let best = first;
  let error = await measure(first.blob);
  const edge = Math.max(source.width, source.height);
  const base = Math.max(first.width, first.height);
  for (let pass = 0; pass < 2 && error > 0; pass++) {
    const factor = pass === 0 ? 1.25 : best === first ? 0.8 : 1.55;
    const n = Math.min(edge - 1, Math.round(base * factor));
    if (n < 64 || n === base || n === Math.max(best.width, best.height)) continue;
    const size = {
      width: proportional(source.width, edge, n),
      height: proportional(source.height, edge, n),
    };
    if (size.width * size.height > 2_000_000) continue;
    try {
      const candidate = await fit(opts, (q) => encode(size, q));
      const score = await measure(candidate.blob);
      if (score < error) {
        error = score;
        best = { ...size, ...candidate };
      }
    } catch (e) {
      if (!(e instanceof ToolError && e.code === 'target')) throw e;
    }
  }
  return best;
}
