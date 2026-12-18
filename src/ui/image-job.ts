import type { Crop } from '../core/crop';
import { ToolError, messages, type Code } from '../core/errors';
import { options, resizeTarget, type Size, type Options, type Encoded } from '../core/image';
import { recipeFor, tools } from '../core/registry';

export function runImage(
  file: File,
  params: Options,
  signal: AbortSignal,
  target?: Size | Crop,
): Promise<Encoded> {
  options(params);
  if (target) resizeTarget(target.width, target.height);
  tools.validate(
    'image',
    1,
    recipeFor([
      params.conversionBackground ? 'T04' : target ? ('angle' in target ? 'T03' : 'T02') : 'T01',
    ]),
  );
  return new Promise((resolve, reject) => {
    if (signal.aborted) throw new ToolError('cancelled');
    if (typeof Worker === 'undefined') throw new ToolError('codec');
    const worker = new Worker(new URL('../workers/image.worker.ts', import.meta.url), {
      type: 'module',
    });
    const timer = setTimeout(() => fail('timeout'), 30000);
    function stop() {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      worker.terminate();
    }
    function fail(code: Code) {
      stop();
      reject(new ToolError(code));
    }
    function cancel() {
      fail('cancelled');
    }
    signal.addEventListener('abort', cancel, { once: true });
    worker.onerror = worker.onmessageerror = () => fail('failed');
    worker.onmessage = ({ data }) => {
      if (data?.ok === false && typeof data.code === 'string' && Object.hasOwn(messages, data.code))
        return fail(data.code);
      if (
        data?.ok !== true ||
        !(data.blob instanceof Blob) ||
        data.blob.type !== params.format ||
        data.blob.size > params.cap ||
        !data.blob.size ||
        !Number.isInteger(data.quality) ||
        data.quality < 10 ||
        data.quality > params.quality
      )
        return fail('failed');
      stop();
      resolve(data);
    };
    try {
      worker.postMessage({ file, options: params, target });
    } catch {
      fail('failed');
    }
  });
}
