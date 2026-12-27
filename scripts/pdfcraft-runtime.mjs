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
export async function launch(progress) {
  const bindings = import('./app.js');
  const module = wasm('app', Number('APP_CHUNKS'), progress);
  const { default: init } = await bindings;
  await init({ module_or_path: module });
}
