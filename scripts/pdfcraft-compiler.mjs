import { compile } from './runtime.js';

try {
  const module = await compile((loaded, total, retry) =>
    globalThis.postMessage({ loaded, total, retry }),
  );
  globalThis.postMessage({ module });
} catch {
  globalThis.postMessage({ failed: true });
}
