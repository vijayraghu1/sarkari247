import init from './ocr.js';
import { wasm } from './runtime.js';
await init({ module_or_path: wasm('ocr', 1) });
