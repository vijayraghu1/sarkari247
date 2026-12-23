declare module 'tesseract.js-core/tesseract-core-lstm.wasm.js' {
  interface Api {
    Init(path: string, language: string, mode: number): number;
    SetImage(ptr: number, w: number, h: number, channels: number, stride: number): void;
    SetSourceResolution(dpi: number): void;
    GetTSVText(page: number): string;
    GetUTF8Text(): string;
    MeanTextConf(): number;
    Clear(): void;
    SetPageSegMode(mode: number): void;
  }
  export default function create(options: { TesseractProgress: () => void }): Promise<{
    TessBaseAPI: new () => Api;
    PSM_SPARSE_TEXT: number;
    FS: { writeFile(path: string, data: Uint8Array): void; unlink(path: string): void };
    HEAPU8: Uint8Array;
    _malloc(n: number): number;
    _free(p: number): void;
  }>;
}
declare module '*.gz?url&inline' {
  const url: string;
  export default url;
}
