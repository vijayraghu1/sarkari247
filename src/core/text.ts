import { ToolError } from './errors';
import { tools } from './registry';
export const maxText = 100_000;
export const maxBytes = 300_000;
export function checkText(text: unknown): asserts text is string {
  if (typeof text !== 'string' || text.length === 0) throw new ToolError('invalid');
  if (text.length > maxText) throw new ToolError('oversized');
  for (const ch of text)
    if (ch.charCodeAt(0) < 32 && !'\t\n\r'.includes(ch)) throw new ToolError('unreadable');
}
// Change only ASCII spaces, tabs and line endings. Keep joiners and other Unicode intact.
export function clean(text: string) {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/^ | $/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\n+|\n+$/g, '');
}
export type Counts = Readonly<{ words: number; characters: number; points: number }>;
export function counts(text: string): Counts {
  if (!Intl.Segmenter) throw new ToolError('unavailable');
  let words = 0,
    characters = 0,
    points = 0;
  for (const segment of new Intl.Segmenter('en', { granularity: 'word' }).segment(text)) {
    // Some engines disagree about isWordLike on Indic text. Use Unicode letters/numbers.
    if (/[\p{L}\p{N}]/u.test(segment.segment)) words++;
  }
  for (const segment of new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text)) {
    if (segment.segment) characters++;
  }
  for (const character of text) if (character) points++;
  return { words, characters, points };
}
export function processText(value: unknown, recipe: unknown) {
  checkText(value);
  const steps = tools.validate('text', 1, recipe);
  if (steps.at(-1)?.id !== 'T09') throw new ToolError('incompatible');
  const before = counts(value);
  let text = value;
  for (const step of steps) {
    if (step.id === 'T10') text = clean(text);
    else if (step.id !== 'T09') throw new ToolError('unavailable');
  }
  return { text, before, after: text === value ? before : counts(text) };
}
export type TextResult = ReturnType<typeof processText>;
export function validResult(data: unknown, source: string, cleaning: boolean): data is TextResult {
  if (
    !data ||
    typeof data !== 'object' ||
    !('text' in data) ||
    data.text !== (cleaning ? clean(source) : source)
  )
    return false;
  const valid = (n: unknown, length: number) => {
    if (!n || typeof n !== 'object' || !('words' in n) || !('characters' in n) || !('points' in n))
      return false;
    return [n.words, n.characters, n.points].every(
      (v) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= length,
    );
  };
  return (
    'before' in data &&
    'after' in data &&
    valid(data.before, source.length) &&
    valid(data.after, data.text.length)
  );
}
