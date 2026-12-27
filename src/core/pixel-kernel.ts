export type PixelModule = { memory: WebAssembly.Memory; input(): number };
// Embedded by Vite inside the relevant tool. No fetch or additional CSP permissions.
export function kernel<T extends PixelModule>(url: string) {
  let instance: T | null | undefined;
  return () => {
    if (instance !== undefined) return instance;
    try {
      const bytes = Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0));
      instance = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports as unknown as T;
    } catch {
      // The browser may not support SIMD or may have disabled WebAssembly.
      instance = null;
    }
    return instance;
  };
}
