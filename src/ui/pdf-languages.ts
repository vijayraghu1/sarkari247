import devanagari from '@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff2?inline';
import bengali from '@fontsource/noto-sans-bengali/files/noto-sans-bengali-bengali-400-normal.woff2?inline';
import gurmukhi from '@fontsource/noto-sans-gurmukhi/files/noto-sans-gurmukhi-gurmukhi-400-normal.woff2?inline';
import gujarati from '@fontsource/noto-sans-gujarati/files/noto-sans-gujarati-gujarati-400-normal.woff2?inline';
import tamil from '@fontsource/noto-sans-tamil/files/noto-sans-tamil-tamil-400-normal.woff2?inline';
import telugu from '@fontsource/noto-sans-telugu/files/noto-sans-telugu-telugu-400-normal.woff2?inline';
import kannada from '@fontsource/noto-sans-kannada/files/noto-sans-kannada-kannada-400-normal.woff2?inline';
import malayalam from '@fontsource/noto-sans-malayalam/files/noto-sans-malayalam-malayalam-400-normal.woff2?inline';
import oriya from '@fontsource/noto-sans-oriya/files/noto-sans-oriya-oriya-400-normal.woff2?inline';
import arabic from '@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-400-normal.woff2?inline';
import hebrew from '@fontsource/noto-sans-hebrew/files/noto-sans-hebrew-hebrew-400-normal.woff2?inline';
import thai from '@fontsource/noto-sans-thai/files/noto-sans-thai-thai-400-normal.woff2?inline';
const scripts = {
  devanagari,
  bengali,
  gurmukhi,
  gujarati,
  tamil,
  telugu,
  kannada,
  malayalam,
  oriya,
  arabic,
  hebrew,
  thai,
};
let ready: Promise<void> | undefined;
export function localFonts() {
  // Keep the reader usable with device fallbacks if one font fails to load.
  ready ??= Promise.allSettled(
    Object.entries(scripts).map(async ([script, url]) => {
      // FontFace takes bytes directly. No external font service or file upload.
      const bytes = Uint8Array.from(atob(url.split(',')[1]!), (c) => c.charCodeAt(0));
      const face = await new FontFace('S247' + script, bytes).load();
      document.fonts.add(face);
    }),
  ).then(() => {});
  return ready;
}
export async function watermark(text: string) {
  if (
    Array.from(text).some((c) => {
      const n = c.codePointAt(0)!;
      return !((n >= 32 && n <= 126) || (n >= 0x900 && n <= 0xd7f) || n === 0x200c || n === 0x200d);
    })
  )
    throw new Error(
      'Unsupported watermark characters. Use English or an Indian script such as Devanagari.',
    );
  await localFonts();
  const c = document.createElement('canvas'),
    ctx = c.getContext('2d')!;
  const font =
    '96px Arial, ' +
    Object.keys(scripts)
      .map((key) => 'S247' + key)
      .join(', ') +
    ', sans-serif';
  ctx.font = font;
  const width = Math.ceil(ctx.measureText(text).width) + 32;
  c.width = Math.min(4096, width);
  c.height = 160;
  ctx.font = font;
  ctx.fillStyle = '#293b61';
  ctx.fillText(text, 16, 110, c.width - 32);
  return new Promise<Blob>((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error('Unable to draw watermark.')))),
  );
}
// Preserve joined glyphs in a widget appearance when the default PDF font cannot encode them.
export async function glyphs(field: import('../core/pdf-form').FormField, text: string) {
  await localFonts();
  const canvas = document.createElement('canvas');
  const scale = Math.min(3, 1800 / field.width, 900 / field.height);
  canvas.width = Math.max(1, Math.round(field.width * scale));
  canvas.height = Math.max(1, Math.round(field.height * scale));
  const ctx = canvas.getContext('2d')!;
  if (field.border > 0) {
    const stroke = Math.min(3, field.border * scale);
    ctx.lineWidth = stroke;
    ctx.strokeRect(stroke / 2, stroke / 2, canvas.width - stroke, canvas.height - stroke);
  }
  const w = canvas.width - 10,
    h = canvas.height - 8;
  const lines = text.split(/\r\n?|\n/);
  ctx.font =
    '100px Arial, S247devanagari, S247bengali, S247gujarati, S247tamil, S247telugu, S247arabic, "Nirmala UI", sans-serif';
  const size = Math.min(
    14 * scale,
    h / (lines.length * 1.4),
    (100 * w) / Math.max(1, ...lines.map((s) => ctx.measureText(s).width)),
  );
  if (size < 4 * scale)
    throw new Error('Use shorter text or additional line breaks for this field.');
  ctx.font =
    size +
    'px Arial, S247devanagari, S247bengali, S247gujarati, S247tamil, S247telugu, S247arabic, "Nirmala UI", sans-serif';
  ctx.textBaseline = 'middle';
  lines.forEach((s, i) =>
    ctx.fillText(s, 5, canvas.height / 2 + (i - (lines.length - 1) / 2) * size * 1.4),
  );
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Unable to draw the text.'))),
      'image/png',
    ),
  );
}
