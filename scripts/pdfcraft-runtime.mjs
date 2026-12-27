function decode(base64) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(base64);
  const raw = globalThis.atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

// Compile as chunks arrive. Don't keep the entire uncompressed engine in a JS buffer.
export function stream(name, count, progress = () => {}) {
  // Fetch a bounded window. Always feed the compiler in binary order, even if
  // later parts finish earlier. Capture rejections until their turn to be read.
  const pending = [];
  let index = 0,
    next = 0;
  const fill = () => {
    while (next < count && pending.length < 4) {
      pending.push(import('./' + name + '-' + next++ + '.js').catch((error) => ({ error })));
    }
  };
  fill();
  return new globalThis.ReadableStream({
    async pull(controller) {
      const part = await pending.shift();
      if ('error' in part) throw part.error;
      fill();
      const bytes = decode(part.default);
      const gzip = new globalThis.Blob([bytes])
        .stream()
        .pipeThrough(new globalThis.DecompressionStream('gzip'));
      const reader = gzip.getReader();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        controller.enqueue(value);
      }
      progress(++index, count);
      if (index === count) controller.close();
    },
  });
}
export function wasm(name, count, progress) {
  return new globalThis.Response(stream(name, count, progress), {
    headers: { 'Content-Type': 'application/wasm' },
  });
}
// Import static modules under the same no-connect policy as the editor.
export async function compile(progress) {
  const count = Number('APP_CHUNKS'),
    total = Number('APP_BYTES');
  let next = 0,
    cursor = 0,
    loaded = 0,
    active = 0,
    stopped = false;
  const parts = new Map();
  // Only static compressed engine bytes enter this cache. Reuse slots across
  // releases, checking each block against the current build before compilation.
  const hashes = 'BLOCK_HASHES'.split(',');
  let cache;
  if (globalThis.crypto?.subtle) {
    try {
      cache = await globalThis.caches.open('studio-engine-v1');
    } catch {
      /* Storage disabled */
    }
  }
  async function verified(i, bytes) {
    if (bytes.length > 256 * 1024) return false;
    const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return (
      Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('') ===
      hashes[i]
    );
  }
  async function download(i) {
    const key = new globalThis.URL('/pdf-studio/cache/block-' + i, import.meta.url).href;
    if (cache) {
      try {
        const response = await cache.match(key);
        if (response) {
          const saved = new Uint8Array(await response.arrayBuffer());
          if (await verified(i, saved)) return saved;
        }
      } catch {
        cache = undefined;
      }
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const suffix = attempt ? '?retry=' + attempt : '';
        // Dynamic imports cannot be cancelled individually. Let the page watchdog
        // terminate a stalled worker instead of racing duplicate requests.
        const part = await import('./app-' + i + '.js' + suffix);
        const bytes = decode(part.default);
        if (cache) {
          if (!(await verified(i, bytes))) throw new Error('Invalid editor file');
          try {
            await cache.put(key, new globalThis.Response(bytes));
          } catch {
            cache = undefined;
          }
        }
        return bytes;
      } catch {
        if (attempt === 2 || stopped) throw new Error('Download interrupted');
        progress(loaded, total, i + 1);
        await new Promise((resolve) => globalThis.setTimeout(resolve, 600 * (attempt + 1)));
      }
    }
  }
  function fill() {
    while (!stopped && active < 3 && next < count && next < cursor + 6) {
      const i = next++;
      active++;
      const result = download(i).then(
        (bytes) => {
          active--;
          loaded += bytes.length;
          if (!stopped) progress(loaded, total);
          fill();
          return { bytes };
        },
        (error) => {
          stopped = true;
          return { error };
        },
      );
      parts.set(i, result);
    }
  }
  const compressed = new globalThis.ReadableStream({
    async pull(controller) {
      fill();
      const part = await parts.get(cursor);
      if (!part || part.error) throw new Error('Download interrupted');
      parts.delete(cursor++);
      controller.enqueue(part.bytes);
      if (cursor === count) controller.close();
    },
    cancel() {
      stopped = true;
    },
  });
  const response = new globalThis.Response(
    compressed.pipeThrough(new globalThis.DecompressionStream('gzip')),
    { headers: { 'Content-Type': 'application/wasm' } },
  );
  return globalThis.WebAssembly.compileStreaming(response);
}

// Release the compiler worker and its base64 module strings before opening a document.
export function prepare(progress, signal) {
  return new Promise((resolve, reject) => {
    const worker = new globalThis.Worker(new globalThis.URL('./compiler.js', import.meta.url), {
      type: 'module',
    });
    function stop() {
      worker.terminate();
      signal.removeEventListener('abort', abort);
    }
    function abort() {
      stop();
      reject(new Error('Download interrupted'));
    }
    if (signal.aborted) return abort();
    signal.addEventListener('abort', abort);
    worker.onerror = abort;
    worker.onmessageerror = abort;
    worker.onmessage = ({ data }) => {
      if (data.module) {
        stop();
        resolve(data.module);
      } else if (data.failed) abort();
      else progress(data.loaded, data.total, data.retry);
    };
  });
}
