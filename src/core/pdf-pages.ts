import type { PrintSettings } from './pdf-layout';
export const maxPdfPages = 300;
export const pdfModes = {
  pdfWord: ['T26', 'PDF to Word', 'pdf-to-word', 'Convert to Word'],
  ocr: ['T25', 'PDF OCR', 'pdf-ocr', 'Recognize text'],
  annotate: ['T24', 'PDF Editor & Annotation', 'pdf-editor', 'Save edited PDF'],
  layout: ['T23', 'PDF Crop, Resize & Margins', 'crop-resize-pdf', 'Apply & preview'],
  merge: ['T05', 'Merge PDF', 'merge-pdf', 'Merge files'],
  split: ['T06', 'Split & Extract PDF', 'split-extract-pdf', 'Extract pages'],
  organize: ['T08', 'PDF Page Organizer', 'pdf-page-organizer', 'Save PDF'],
  compressPdf: ['T19', 'Compress PDF', 'compress-pdf', 'Compress PDF'],
  pdfImages: ['T20', 'PDF to Images', 'pdf-to-images', 'Export images'],
  pdfText: ['T21', 'PDF to Text', 'pdf-to-text', 'Extract text'],
  stamp: ['T22', 'PDF Watermark & Page Numbers', 'pdf-watermark-page-numbers', 'Apply to PDF'],
} as const;
export type PdfMode = keyof typeof pdfModes;
export type Ink = {
  script?: import('./pdf-script').ScriptLine;
  tool: string;
  font?: string;
  decoration?: string;
  color: string;
  size: number;
  text: string;
  turn: number;
  points: { x: number; y: number }[];
};
export type Sheet = { file: number; index: number; turn: number; ink?: Ink[]; revision?: File };

// Keep source indices for the organizer. Resolve revised pages only at read/export time.
export function revisedPages(files: File[], pages: Sheet[]) {
  if (!pages.some((p) => p.revision)) return { files, pages };
  const inputs: File[] = [];
  const refs = pages.map((p) => {
    const source = p.revision ?? files[p.file]!;
    let file = inputs.indexOf(source);
    if (file < 0) file = inputs.push(source) - 1;
    return { ...p, file, index: p.revision ? 0 : p.index };
  });
  return { files: inputs, pages: refs };
}
export function pageNumbers(input: string, count: number) {
  const pages: number[] = [];
  if (!input.trim()) return Array.from({ length: count }, (_, i) => i);
  for (const part of input.split(',')) {
    const match = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(part.trim());
    const a = Number(match?.[1]),
      b = Number(match?.[2] ?? a);
    if (!match || a < 1 || b < a || b > count)
      throw new Error(
        'Choose pages from 1 to ' + count + ' in ascending ranges, for example 1-3, 5.',
      );
    for (let n = a; n <= b; n++) {
      if (pages.includes(n - 1)) throw new Error('Page ' + n + ' appears more than once.');
      pages.push(n - 1);
    }
  }
  return pages;
}
export type ScanWord = { text: string; x: number; y: number; w: number; h: number };
export type PdfJob = {
  extras?: { key: string; label: string; detail: string; index: number; attachment?: File };
  files: File[];
  pages: Sheet[];
  mode: PdfMode | 'wordPdf';
  word?: { pages: string[]; lines: boolean; breaks: boolean };
  separate: boolean;
  partLengths?: number[];
  numbers: boolean;
  mark: string;
  markImage?: Blob;
  positions?: ScanWord[][];
  stampPosition?: string;
  opacity?: number;
  firstPage?: number;
  layout?: PrintSettings;
  images?: { blob: Blob; width: number; height: number }[];
  scanPages?: Map<number, { blob: Blob; width: number; height: number }>;
};
