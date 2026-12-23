import create from 'tesseract.js-core/tesseract-core-lstm.wasm.js';
import { gunzipSync } from 'fflate';
type Engine = Awaited<ReturnType<typeof create>>;
let engine: Engine, api: InstanceType<Engine['TessBaseAPI']>;
type Job =
  | { models: { name: string; data: string }[]; table?: boolean }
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
      if (data.table) api.SetPageSegMode(engine.PSM_SPARSE_TEXT);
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
      const words = [];
      for (const line of api.GetTSVText(0).split('\n')) {
        const row = line.split('\t');
        if (row[0] !== '5' || !row[11]?.trim()) continue;
        const x = Number(row[6]) / width,
          y = Number(row[7]) / height,
          w = Number(row[8]) / width,
          h = Number(row[9]) / height;
        if (x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1.001 && y + h <= 1.001)
          words.push({ x, y, w, h, text: row[11].trim() });
      }
      globalThis.postMessage({ text, words, score: api.MeanTextConf() });
    } finally {
      api.Clear();
      engine._free(ptr);
    }
  } catch {
    globalThis.postMessage({ error: true });
  }
};
