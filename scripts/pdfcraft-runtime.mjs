// Compile as chunks arrive. Don't keep the entire uncompressed engine in a JS buffer.
export function stream(name, count, progress = () => {}) {
  let index = 0;
  return new globalThis.ReadableStream({
    async pull(controller) {
      const { default: base64 } = await import('./' + name + '-' + index + '.js');
      const bytes = Uint8Array.fromBase64
        ? Uint8Array.fromBase64(base64)
        : Uint8Array.from(globalThis.atob(base64), (c) => c.charCodeAt(0));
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
  const { default: init } = await import('./app.js');
  await init({ module_or_path: wasm('app', Number('APP_CHUNKS'), progress) });
}
