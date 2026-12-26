import type { ScriptLine } from '../core/pdf-script';
const fallbacks =
  'S247devanagari,S247bengali,S247gurmukhi,S247gujarati,S247tamil,S247telugu,S247kannada,S247malayalam,S247oriya,S247arabic,S247hebrew,S247thai,sans-serif';
// Keep the same font order for measurement, preview, and the embedded appearance.
export function textFont(name: string | undefined, px: number) {
  const font = name ?? 'Helvetica';
  if (font.startsWith('PDFX')) return px + 'px/1.25 ' + font + ',' + fallbacks;
  const family = font.startsWith('Times')
    ? '"Times New Roman",serif'
    : font.startsWith('Courier')
      ? '"Courier New",monospace'
      : 'Arial,sans-serif';
  return (
    (/Italic|Oblique/.test(font) ? 'italic ' : '') +
    (font.includes('Bold') ? 'bold ' : '') +
    px +
    'px/1.25 ' +
    family.replace(/,.*$/, '') +
    ',' +
    fallbacks
  );
}
export function direction(text: string) {
  const first = text.match(/\p{L}/u)?.[0] ?? '';
  return /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/u.test(first) ? 'rtl' : 'ltr';
}
export function validLine(text: string) {
  return text.length <= 250 && !/[\p{Cc}\p{Cs}\u2028\u2029]/u.test(text);
}
export function needsScript(text: string) {
  return /[^ -~]/.test(text);
}
// PDF readers infer logical order from glyphs laid out from left to right.
// Use the browser's actual bidi layout so embedded numbers keep their order.
function visualOrder(text: string) {
  if (!/[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/u.test(text)) return text;
  const box = document.createElement('span');
  box.dir = direction(text);
  box.style.cssText =
    'position:fixed;visibility:hidden;white-space:pre;left:0;top:0;unicode-bidi:isolate;';
  box.style.font = textFont('Helvetica', 32);
  const node = document.createTextNode(text);
  box.append(node);
  document.body.append(box);
  try {
    const range = document.createRange();
    let offset = 0;
    return Array.from(text, (char) => {
      range.setStart(node, offset);
      offset += char.length;
      range.setEnd(node, offset);
      return { char, x: range.getBoundingClientRect().left };
    })
      .sort((a, b) => a.x - b.x)
      .map((p) => p.char)
      .join('');
  } finally {
    box.remove();
  }
}
export function scriptLine(text: string, font = 'Helvetica'): ScriptLine {
  if (!validLine(text) || !text.trim())
    throw new Error('Use a shorter line with printable characters.');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const family = font === 'original' ? 'Helvetica' : font;
  const set = (em: number) => {
    ctx.font = textFont(family, em);
    ctx.direction = direction(text);
    ctx.textAlign = 'left';
    return ctx.measureText(text);
  };
  // Bound temporary canvas allocations even for 250 wide CJK characters.
  const probe = set(128);
  const em = Math.max(12, Math.min(192, Math.floor((128 * 7800) / Math.max(1, probe.width))));
  const m = set(em);
  const left = Math.ceil(m.actualBoundingBoxLeft) + 2;
  const top = Math.ceil(m.actualBoundingBoxAscent) + 2;
  const bottom = Math.ceil(m.actualBoundingBoxDescent) + 2;
  const width = left + Math.ceil(m.actualBoundingBoxRight) + 2,
    height = top + bottom;
  if (!(m.width > 0 && width > 0 && height > 0 && width <= 8192 && height <= 1024))
    throw new Error('Use a shorter line of text.');
  canvas.width = width;
  canvas.height = height;
  set(em);
  ctx.fillText(text, left, top);
  const pixels = ctx.getImageData(0, 0, width, height).data;
  const stride = Math.ceil(width / 8),
    mask = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (pixels[4 * (y * width + x) + 3]! >= 112) {
        const pos = y * stride + (x >> 3);
        mask[pos] = mask[pos]! | (128 >> (x & 7));
      }
    }
  canvas.width = canvas.height = 0;
  if (!mask.some(Boolean)) throw new Error('Choose a font that shows this text.');
  return {
    text: visualOrder(text),
    family,
    mask,
    em,
    left,
    bottom,
    width,
    height,
    advance: m.width,
  };
}
