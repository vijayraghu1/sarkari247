import create from 'tesseract.js-core/tesseract-core-lstm.wasm.js';
import { gunzipSync } from 'fflate';
type Engine = Awaited<ReturnType<typeof create>>;
let engine: Engine, api: InstanceType<Engine['TessBaseAPI']>;
type Job =
  | { models: { name: string; data: string }[] }
  | { pixels: Uint8Array; width: number; height: number };
globalThis.onmessage = async ({ data }: MessageEvent<Job>) => {
  try {
    if ('models' in data) {
      engine = await create({ TesseractProgress: () => {} });
      api = new engine.TessBaseAPI();
      const languages = data.models.map((m) => m.name);
      for (const model of data.models) {
        const raw = atob(model.data.slice(model.data.indexOf(',') + 1));
        const zipped = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) zipped[i] = raw.charCodeAt(i);
        engine.FS.writeFile('/' + model.name + '.traineddata', gunzipSync(zipped));
      }
      if (api.Init('/', languages.join('+'), 1) !== 0) throw new Error();
      for (const name of languages) engine.FS.unlink('/' + name + '.traineddata');
      globalThis.postMessage({ ready: true });
      return;
    }
    const { pixels, width, height } = data;
    const ptr = engine._malloc(pixels.length);
    if (!ptr) throw new Error();
    try {
      engine.HEAPU8.set(pixels, ptr);
      api.SetImage(ptr, width, height, 1, width);
      api.SetSourceResolution(250);
      const text = api.GetUTF8Text().trim();
      globalThis.postMessage({ text, score: api.MeanTextConf() });
    } finally {
      api.Clear();
      engine._free(ptr);
    }
  } catch {
    globalThis.postMessage({ error: true });
  }
};
