import type { PageObject } from './pdf-objects';

export type Alignment = 'left' | 'right' | 'center' | 'auto';
export type ParagraphFlow = { offsets: number[]; leading: number; join: number[] };

// Preserve deliberate returns and blank lines. Never split a grapheme (including
// Indic vowel signs, conjuncts, emoji sequences or combining accents).
export function wrapParagraph(
  value: string,
  width: number,
  measure: (s: string) => number,
  alignment: Alignment = 'auto',
  limit = 50,
) {
  if (!(width > 0 && Number.isFinite(width))) throw new Error('Enter a positive column width.');
  const words = new Intl.Segmenter(undefined, { granularity: 'word' });
  const letters = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  const lines: string[] = [],
    offsets: number[] = [];
  const fits = (s: string) => s.length <= 250 && measure(s) <= width + 0.001;
  for (const source of value.replace(/\r\n?/g, '\n').split('\n')) {
    const first = source.match(/\p{L}/u)?.[0] ?? '';
    const align =
      alignment === 'auto'
        ? /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/u.test(first)
          ? 'right'
          : 'left'
        : alignment;
    const push = (line: string) => {
      const clean = line.trimEnd();
      lines.push(clean);
      if (lines.length > limit)
        throw new Error(
          'The paragraph exceeds ' + limit + ' lines. Widen it or split it into smaller sections.',
        );
      const spare = Math.max(0, width - measure(clean));
      offsets.push(align === 'right' ? spare : align === 'center' ? spare / 2 : 0);
    };
    let line = '',
      space = '';
    for (const { segment } of words.segment(source)) {
      if (!segment.trim()) {
        space = line ? segment : '';
        continue;
      }
      if (line && !fits(line + space + segment)) {
        push(line);
        line = '';
        space = '';
      }
      if (fits(segment)) line += space + segment;
      else {
        for (const { segment: part } of letters.segment(segment)) {
          if (!fits(part))
            throw new Error(
              'This column is too narrow. Increase its width or reduce the type size.',
            );
          if (!fits(line + part)) {
            push(line);
            line = '';
          }
          line += part;
        }
      }
      space = '';
    }
    push(line);
  }
  return { lines, offsets };
}

// Offer joining only contiguous, similarly styled lines in the same column.
// The editor explicitly shows the candidate lines before any removal.
export function followingLines(
  first: PageObject,
  items: PageObject[],
  width: number,
  height: number,
) {
  if (first.kind !== 'text' || !first.baseline || !first.text.trim() || first.size < 1) return [];
  const result: PageObject[] = [];
  const next = items
    .filter(
      (o) =>
        o.index > first.index &&
        o.kind === 'text' &&
        o.baseline &&
        o.text.trim() &&
        Math.abs(o.baseline.x - first.baseline!.x) * width <= first.size * 0.45 &&
        o.color === first.color &&
        Math.abs(o.size - first.size) <= 0.3 &&
        o.originalFont === first.originalFont,
    )
    .sort((a, b) => a.baseline!.y - b.baseline!.y);
  let y = first.baseline.y,
    count = first.text.length,
    last = first.index;
  for (const o of next) {
    const step = ((o.baseline!.y - y) * height) / first.size;
    if (step < 0.8) continue;
    if (step > 1.85 || count + o.text.length + 1 > 4000 || result.length >= 49 || o.index <= last)
      break;
    if (
      items.some(
        (other) =>
          other !== o &&
          other.kind === 'text' &&
          other.baseline &&
          Math.abs(other.baseline.y - o.baseline!.y) * height < first.size * 0.35 &&
          other.x < first.x + first.w &&
          other.x + other.w > first.x,
      )
    )
      break;
    result.push(o);
    count += o.text.length + 1;
    last = o.index;
    y = o.baseline!.y;
  }
  return result;
}
