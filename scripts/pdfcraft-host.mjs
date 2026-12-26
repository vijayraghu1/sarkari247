import { stream } from './runtime.js';

// Give the engine session-only settings, isolated from the site's saved preferences.
// The engine writes inline print styles into an about:blank frame. Our CSP
// blocks inline styles. Install a fixed stylesheet for the raster sheets only.
export function printSheets(frame) {
  if (frame !== globalThis.window) {
    const doc = frame.document;
    const sheet = new frame.CSSStyleSheet();
    sheet.replaceSync(
      `@page {margin:0} html,body{margin:0;padding:0} body>div{position:relative;overflow:hidden;width:100vw;height:99.8vh;break-inside:avoid;break-after:page}body>div:last-of-type{break-after:auto}body>div img{display:block;width:100%;height:100%;object-fit:contain}body>div.turned img{position:absolute;top:50%;left:50%;width:99.8vh;height:100vw;transform:translate(-50%,-50%) rotate(-90deg)}`,
    );
    doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
  }
  frame.print();
}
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
