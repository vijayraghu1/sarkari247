import { fit, inspectImage, oriented, options, resizeTarget } from '../core/image';
import { rotateContext, validateCrop } from '../core/crop';
import { ToolError } from '../core/errors';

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
    const { width, height } = data.target
      ? resizeTarget(data.target.width, data.target.height)
      : source;
    const canvas = new OffscreenCanvas(width, height);
    try {
      if (!oriented(header, source.width, source.height)) throw new ToolError('image');
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new ToolError('codec');
      if (opts.format === 'image/jpeg') {
        ctx.fillStyle = opts.conversionBackground ?? '#fff';
        ctx.fillRect(0, 0, width, height);
      }
      ctx.imageSmoothingQuality = 'high';
      if (data.target && 'angle' in data.target) {
        const crop = validateCrop(source, data.target);
        ctx.translate(-crop.x, -crop.y);
        rotateContext(ctx, source, crop.angle);
        ctx.drawImage(source, 0, 0);
      } else ctx.drawImage(source, 0, 0, width, height);
    } finally {
      source.close();
    }
    const encode = (quality: number) =>
      canvas.convertToBlob({ type: opts.format, quality: quality / 100 });
    const best = opts.conversionBackground
      ? { blob: await encode(opts.quality), quality: opts.quality }
      : await fit(opts, encode);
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
