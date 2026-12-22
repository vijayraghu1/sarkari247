import {
  beginText,
  endText,
  PDFHexString,
  setFontAndSize,
  setTextMatrix,
  showText,
  pushGraphicsState,
  popGraphicsState,
  setFillingRgbColor,
  type PDFPage,
} from 'pdf-lib';

export type ScriptLine = {
  text: string;
  family: string;
  mask: Uint8Array;
  width: number;
  height: number;
  left: number;
  bottom: number;
  advance: number;
  em: number;
};

export type TextMatrix = [number, number, number, number, number, number];

// A Type 3 font keeps an entire shaped line in one editable PDF text object.
// Drawing the run once preserves joins and contextual marks across code points.
// A separate Unicode map lets text readers recover the characters.
export function drawScript(
  page: PDFPage,
  line: ScriptLine,
  matrix: TextMatrix,
  size: number,
  color: string,
) {
  const ctx = page.doc.context;
  const scale = 1000 / line.em;
  const { width, height, mask } = line;
  const chars = Array.from(line.text);
  if (!chars.length || chars.length > 250 || mask.length !== Math.ceil(width / 8) * height)
    throw new Error('Use shorter lines of text.');
  const w = Math.round(width * scale),
    h = Math.round(height * scale),
    x = Math.round(-line.left * scale),
    y = Math.round(-line.bottom * scale);
  const advance = Math.max(1, Math.round((line.advance * scale) / chars.length));
  const img = ctx.register(
    ctx.flateStream(mask, {
      Type: 'XObject',
      Subtype: 'Image',
      ImageMask: true,
      Width: width,
      Height: height,
      BitsPerComponent: 1,
      Decode: [1, 0],
    }),
  );
  const bounds = [x, y, w + x, h + y];
  const glyph = ctx.register(
    ctx.flateStream([advance, 0, ...bounds, 'd1 q', w, 0, 0, h, x, y, 'cm /Run Do Q'].join(' ')),
  );
  const blank = ctx.register(ctx.flateStream([advance, 0, 0, y, advance, h + y, 'd1'].join(' ')));
  const code = (n: number) => n.toString(16).padStart(2, '0');
  const ids = chars.map((_, i) => code(i + 1));
  const mappings = chars.map(
    (char, i) =>
      '<' +
      ids[i] +
      '> <' +
      char
        .split('')
        .map((c) => c.charCodeAt(0).toString(16).padStart(4, '0'))
        .join('') +
      '>',
  );
  let map =
    '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CMapName /S247Unicode def\n/CMapType 2 def\n1 begincodespacerange\n<00> <FF>\nendcodespacerange\n';
  for (let i = 0; i < mappings.length; i += 100) {
    const part = mappings.slice(i, i + 100);
    map += part.length + ' beginbfchar\n' + part.join('\n') + '\nendbfchar\n';
  }
  map += 'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend';
  const name = 'S247-' + line.family;
  const font = ctx.register(
    ctx.obj({
      Type: 'Font',
      Subtype: 'Type3',
      Name: name,
      BaseFont: name,
      FontBBox: bounds,
      FontMatrix: [0.001, 0, 0, 0.001, 0, 0],
      FirstChar: 1,
      LastChar: chars.length,
      Widths: chars.map(() => advance),
      Encoding: { Type: 'Encoding', Differences: [1, ...ids.map((id) => 'g' + id)] },
      CharProcs: Object.fromEntries(ids.map((id, i) => ['g' + id, i ? blank : glyph])),
      Resources: { XObject: { Run: img } },
      ToUnicode: ctx.register(ctx.flateStream(map)),
    }),
  );
  const key = page.node.newFontDictionary('Script', font);
  const n = parseInt(color.slice(1), 16);
  page.pushOperators(
    pushGraphicsState(),
    beginText(),
    setFillingRgbColor((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255),
    setFontAndSize(key, size),
    setTextMatrix(...matrix),
    showText(PDFHexString.of(ids.join(''))),
    endText(),
    popGraphicsState(),
  );
}
