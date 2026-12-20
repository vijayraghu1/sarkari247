import { protectPdf } from '../core/pdf-protect';
globalThis.onmessage = async ({ data }: MessageEvent<{ source: File; password: string }>) => {
  try {
    const blob = await protectPdf(data.source, data.password);
    globalThis.postMessage({ blob });
  } catch {
    globalThis.postMessage({ error: true });
  }
};
