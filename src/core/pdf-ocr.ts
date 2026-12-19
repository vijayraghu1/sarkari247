import {
  PDFString,
  PDFHexString,
  beginText,
  endText,
  setTextRenderingMode,
  setFontAndSize,
  setTextMatrix,
  showText,
  pushGraphicsState,
  popGraphicsState,
  concatTransformationMatrix,
  type PDFPage,
  type PDFDocument,
} from 'pdf-lib';
import type { ScanWord } from './pdf-pages';

// Use a Unicode map for the invisible search layer. The original scan supplies
// the visible glyphs, including joined Devanagari characters.
export function searchLayer(doc: PDFDocument, words: ScanWord[][]) {
  const codes = new Map<string, string>();
  const hex = (i: number) => i.toString(16).padStart(4, '0');
  for (const page of words)
    for (const word of page)
      for (const c of word.text) if (!codes.has(c)) codes.set(c, hex(codes.size + 1));
  if (codes.size > 65534) throw new Error('Select fewer pages.');
  const mappings = Array.from(
    codes,
    ([char, id]) =>
      '<' +
      id +
      '> <' +
      char
        .split('')
        .map((c) => hex(c.charCodeAt(0)))
        .join('') +
      '>',
  );
  let cmap =
    '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /S247Unicode def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n';
  for (let i = 0; i < mappings.length; i += 100) {
    const part = mappings.slice(i, i + 100);
    cmap += part.length + ' beginbfchar\n' + part.join('\n') + '\nendbfchar\n';
  }
  cmap += 'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend';
  const ctx = doc.context;
  const descriptor = ctx.register(
    ctx.obj({
      Type: 'FontDescriptor',
      FontName: 'Courier',
      Flags: 33,
      FontBBox: [0, -200, 600, 800],
      ItalicAngle: 0,
      Ascent: 800,
      Descent: -200,
      CapHeight: 700,
      StemV: 80,
    }),
  );
  const descendant = ctx.register(
    ctx.obj({
      Type: 'Font',
      Subtype: 'CIDFontType2',
      BaseFont: 'Courier',
      CIDSystemInfo: {
        Registry: PDFString.of('Adobe'),
        Ordering: PDFString.of('Identity'),
        Supplement: 0,
      },
      FontDescriptor: descriptor,
      DW: 600,
      CIDToGIDMap: 'Identity',
    }),
  );
  const font = ctx.register(
    ctx.obj({
      Type: 'Font',
      Subtype: 'Type0',
      BaseFont: 'Courier',
      Encoding: 'Identity-H',
      DescendantFonts: [descendant],
      ToUnicode: ctx.register(ctx.flateStream(cmap)),
    }),
  );
  return (page: PDFPage, index: number) => {
    const key = page.node.newFontDictionary('Search', font);
    const { x, y, width: w, height: h } = page.getCropBox(),
      angle = ((page.getRotation().angle % 360) + 360) % 360;
    const width = angle % 180 ? h : w,
      height = angle % 180 ? w : h;
    const matrix: [number, number, number, number, number, number] =
      angle === 90
        ? [0, 1, -1, 0, x + w, y]
        : angle === 180
          ? [-1, 0, 0, -1, x + w, y + h]
          : angle === 270
            ? [0, -1, 1, 0, x, y + h]
            : [1, 0, 0, 1, x, y];
    page.pushOperators(
      pushGraphicsState(),
      concatTransformationMatrix(...matrix),
      beginText(),
      setFontAndSize(key, 1),
      setTextRenderingMode(3),
    );
    for (const word of words[index] ?? []) {
      const chars = Array.from(word.text);
      page.pushOperators(
        setTextMatrix(
          (word.w * width) / (chars.length * 0.6),
          0,
          0,
          word.h * height,
          word.x * width,
          (1 - word.y - word.h * 0.9) * height,
        ),
        showText(PDFHexString.of(chars.map((c) => codes.get(c)).join(''))),
      );
    }
    page.pushOperators(endText(), popGraphicsState());
  };
}
