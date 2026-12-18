import { processText } from '../core/text';
import { ToolError } from '../core/errors';
globalThis.onmessage = (event: MessageEvent<unknown>) => {
  const input = event.data;
  try {
    if (!input || typeof input !== 'object' || !('source' in input) || !('steps' in input))
      throw new ToolError('invalid');
    globalThis.postMessage({ ok: true, result: processText(input.source, input.steps) });
  } catch (error) {
    globalThis.postMessage({ ok: false, code: error instanceof ToolError ? error.code : 'failed' });
  }
};
