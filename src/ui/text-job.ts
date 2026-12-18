import { ToolError, messages, type Code } from '../core/errors';
import { recipeFor, tools } from '../core/registry';
import { checkText, type TextResult, validResult } from '../core/text';

export function runText(
  source: string,
  cleaning: boolean,
  signal: AbortSignal,
): Promise<TextResult> {
  checkText(source);
  const steps = recipeFor(cleaning ? ['T10', 'T09'] : ['T09']);
  tools.validate('text', 1, steps);
  return new Promise((resolve, reject) => {
    if (signal.aborted) throw new ToolError('cancelled');
    const worker = new Worker(new URL('../workers/text.worker.ts', import.meta.url), {
      type: 'module',
    });
    const timer = setTimeout(() => fail('timeout'), 15000);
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
    worker.onmessageerror = worker.onerror = () => fail('failed');
    worker.onmessage = ({ data }) => {
      if (data?.ok === false && typeof data.code === 'string' && Object.hasOwn(messages, data.code))
        return fail(data.code);
      if (data?.ok !== true || !validResult(data.result, source, cleaning)) return fail('failed');
      stop();
      resolve(data.result);
    };
    try {
      worker.postMessage({ source, steps });
    } catch {
      fail('failed');
    }
  });
}
