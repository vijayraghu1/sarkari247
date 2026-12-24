import { stream } from './runtime.js';

// Give the engine session-only settings, isolated from the site's saved preferences.
const values = new Map();
export const settings = {
  getItem: (key) => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, value),
  removeItem: (key) => values.delete(key),
};

export async function localModel(path) {
  if (path === 'models/text-detection.onnx') return new globalThis.Response(stream('detection', 1));
  if (path === 'models/text-recognition.onnx')
    return new globalThis.Response(stream('recognition', 2));
  throw new Error('Only packaged OCR models are available.');
}
