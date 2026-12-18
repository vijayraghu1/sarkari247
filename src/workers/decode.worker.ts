import {
  ImageMagick,
  initializeImageMagick,
  MagickReadSettings,
  ResourceLimits,
} from '@imagemagick/magick-wasm';
import wasm from '@imagemagick/magick-wasm/magick.wasm?url&inline';
import { checkSignature, inputFormat } from '../core/inputs';
import { dimensions } from '../core/image';
import { ToolError } from '../core/errors';
globalThis.onmessage = async ({ data }: MessageEvent) => {
  try {
    if (!(data instanceof File) || data.size > 12_000_000) throw new ToolError('image');
    const kind = inputFormat(data.name);
    if (!kind || kind === 'JPEG' || kind === 'SVG') throw new ToolError('image');
    const bytes = new Uint8Array(await data.arrayBuffer());
    checkSignature(kind, bytes);
    if (import.meta.env.DEV && !wasm.startsWith('data:')) {
      await initializeImageMagick(new URL(wasm, import.meta.url));
    } else {
      const binary = atob(wasm.slice(wasm.indexOf(',') + 1));
      const moduleBytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) moduleBytes[i] = binary.charCodeAt(i);
      await initializeImageMagick(moduleBytes);
    }
    ResourceLimits.width = ResourceLimits.height = 8192n;
    ResourceLimits.area = 12000000n;
    ResourceLimits.memory = 192000000n;
    ResourceLimits.maxMemoryRequest = 128000000n;
    ResourceLimits.maxProfileSize = 8000000n;
    ResourceLimits.listLength = 64n;
    ResourceLimits.disk = 0n;
    const settings = new MagickReadSettings();
    settings.format = kind;
    settings.frameIndex = 0;
    settings.frameCount = 1;
    const blob = ImageMagick.read(bytes, settings, (image) => {
      dimensions(image.width, image.height);
      image.autoOrient();
      image.strip();
      return image.write(
        'PNG32',
        (output) => new Blob([new Uint8Array(output)], { type: 'image/png' }),
      );
    });
    globalThis.postMessage({ blob });
  } catch (e) {
    globalThis.postMessage({ code: e instanceof ToolError ? e.code : 'decode' });
  }
};
