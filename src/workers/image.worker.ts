import { setDensity } from '../core/print-size';
import { fit, inspectImage, oriented, options, resizeTarget, type Size } from '../core/image';
import { rotateContext, validateCrop } from '../core/crop';
import { ToolError } from '../core/errors';
import { fitSmaller } from '../core/image-fit';
import { detailError, refineCopy } from '../core/image-detail';

function compareTo(source: ImageBitmap, jpeg: boolean) {
  const scale = Math.min(1, 1280 / Math.max(source.width, source.height));
  const w = Math.max(1, Math.round(source.width * scale));
  const h = Math.max(1, Math.round(source.height * scale));
  const ctx = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new ToolError('codec');
  ctx.imageSmoothingQuality = 'high';
  const pixels = (image: ImageBitmap) => {
    if (jpeg) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, w, h);
    } else ctx.clearRect(0, 0, w, h);
    ctx.drawImage(image, 0, 0, w, h);
    return ctx.getImageData(0, 0, w, h).data;
  };
  const reference = pixels(source);
  return async (blob: Blob) => {
    const decoded = await createImageBitmap(blob);
    try {
      return detailError(reference, pixels(decoded), w);
    } finally {
      decoded.close();
    }
  };
}

globalThis.onmessage = async ({ data }: MessageEvent) => {
  try {
    if (!(data?.file instanceof File)) throw new ToolError('image');
    const file: File = data.file,
      opts: unknown = data.options;
    options(opts);
    if (
      typeof OffscreenCanvas === 'undefined' ||
      typeof createImageBitmap !== 'function' ||
      !OffscreenCanvas.prototype.convertToBlob
    )
      throw new ToolError('codec');
    const header = await inspectImage(file, file.name, true);
    const source = await createImageBitmap(file, { imageOrientation: 'from-image' });
    let { width, height } = data.target
      ? resizeTarget(data.target.width, data.target.height)
      : source;
    const canvas = data.smaller ? new OffscreenCanvas(1, 1) : new OffscreenCanvas(width, height);
    const encode = async (quality: number) => {
      const blob = await canvas.convertToBlob({ type: opts.format, quality: quality / 100 });
      return opts.format === 'image/jpeg' && data.target?.dpi
        ? setDensity(blob, data.target.dpi)
        : blob;
    };
    let smaller;
    try {
      if (!oriented(header, source.width, source.height)) throw new ToolError('image');
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new ToolError('codec');
      const draw = (w: number, h: number) => {
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;
        if (opts.format === 'image/jpeg') {
          ctx.fillStyle = opts.conversionBackground ?? '#fff';
          ctx.fillRect(0, 0, w, h);
        }
        ctx.imageSmoothingQuality = 'high';
        if (data.target?.selection) {
          const selection = validateCrop(source, data.target.selection);
          const scale = (data.target.fit === 'cover' ? Math.max : Math.min)(
            width / selection.width,
            height / selection.height,
          );
          ctx.translate(
            (width - selection.width * scale) / 2,
            (height - selection.height * scale) / 2,
          );
          ctx.scale(scale, scale);
          ctx.beginPath();
          ctx.rect(0, 0, selection.width, selection.height);
          ctx.clip();
          ctx.translate(-selection.x, -selection.y);
          rotateContext(ctx, source, selection.angle);
          ctx.drawImage(source, 0, 0);
        } else if (data.target && 'angle' in data.target) {
          const crop = validateCrop(source, data.target);
          ctx.translate(-crop.x, -crop.y);
          rotateContext(ctx, source, crop.angle);
          ctx.drawImage(source, 0, 0);
        } else if (data.target?.fit === 'contain' || data.target?.fit === 'cover') {
          const factor = (data.target.fit === 'contain' ? Math.min : Math.max)(
            width / source.width,
            height / source.height,
          );
          const scaledWidth = source.width * factor,
            scaledHeight = source.height * factor;
          ctx.drawImage(
            source,
            (width - scaledWidth) / 2,
            (height - scaledHeight) / 2,
            scaledWidth,
            scaledHeight,
          );
        } else ctx.drawImage(source, 0, 0, w, h);
      };
      if (data.smaller === true) {
        if (data.target) throw new ToolError('invalid');
        const render = ({ width: w, height: h }: Size, q: number) => {
          if (canvas.width !== w || canvas.height !== h) draw(w, h);
          return encode(q);
        };
        smaller = await fitSmaller(source, opts, render);
        if (smaller.width * smaller.height <= 2_000_000) {
          try {
            smaller = await refineCopy(
              source,
              opts,
              smaller,
              render,
              compareTo(source, opts.format === 'image/jpeg'),
            );
          } catch {
            // Pixel inspection can be blocked. Keep the already fitting copy.
          }
        }
        ({ width, height } = smaller);
      } else draw(width, height);
    } finally {
      source.close();
    }
    const best =
      smaller ??
      (opts.conversionBackground
        ? { blob: await encode(opts.quality), quality: opts.quality }
        : await fit(opts, encode));
    if (best.blob.type !== opts.format || !best.blob.size) throw new ToolError('codec');
    canvas.width = canvas.height = 1;
    const reopened = await createImageBitmap(best.blob);
    try {
      if (reopened.width !== width || reopened.height !== height || best.blob.size > opts.cap)
        throw new ToolError('failed');
    } finally {
      reopened.close();
    }
    globalThis.postMessage({ ok: true, ...best, width, height });
  } catch (error) {
    globalThis.postMessage({ ok: false, code: error instanceof ToolError ? error.code : 'failed' });
  }
};
