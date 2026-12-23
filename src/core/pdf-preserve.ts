import type { ScriptLine } from './pdf-script';

export type Slot = {
  page: number;
  id: number;
  x: number;
  y: number;
  size: number;
  width: number;
  family: string;
  color: string;
  text: string;
  replacement?: string;
  script?: ScriptLine;
};
export type StoryJob = { story: File; slots?: Slot[] };
export type StoryResult = { slots: Slot[]; output?: File };

export function selectBody(
  page: Slot[],
  width: number,
  height: number,
  art: { left: number; bottom: number; right: number; top: number }[],
) {
  // Use aligned, similarly styled runs. Isolated headings, stamps, captions and page numbers stay fixed.
  const candidates = page.filter(
    (l) =>
      l.x >= 0 &&
      l.y > height * 0.075 &&
      l.y < height * 0.925 &&
      l.width > 2 &&
      l.size >= 6 &&
      l.size <= 32 &&
      l.text.trim() &&
      l.text.length <= 250,
  );
  if (candidates.length > 1000 || art.length > 2000) return [];
  const sorted = candidates.sort((a, b) => b.y - a.y);
  const groups: Slot[][] = [];
  for (const line of sorted) {
    let group = groups.find((g) => {
      const prev = g.at(-1)!;
      const distance = (prev.y - line.y) / line.size;
      return (
        distance > 0.82 &&
        distance < 2.15 &&
        Math.abs(prev.x - line.x) < line.size * 0.55 &&
        Math.abs(prev.size - line.size) < 0.25 &&
        line.family === prev.family &&
        line.color === prev.color
      );
    });
    if (!group) {
      group = [];
      groups.push(group);
    }
    group.push(line);
  }
  const blocks = groups.filter(
    (g) => g.length >= 2 && g.reduce((n, l) => n + l.text.length, 0) >= 28,
  );
  const body = blocks.sort((a, b) =>
    Math.abs(a[0]!.x - b[0]!.x) > width * 0.22 ? a[0]!.x - b[0]!.x : b[0]!.y - a[0]!.y,
  );
  const result: Slot[] = [];
  for (const group of body) {
    const right = Math.max(...group.map((l) => l.x + l.width));
    if (right > width + 1 || right - group[0]!.x < width * 0.22) continue;
    // Avoid columns of numbers, table cells and inline fragments with separate text objects.
    if (
      group.some((l) =>
        page.some(
          (o) =>
            o !== l &&
            Math.abs(o.y - l.y) < l.size * 0.65 &&
            o.x < right + 6 &&
            o.x + o.width > l.x - 6,
        ),
      )
    )
      continue;
    if (
      group.some((l) =>
        art.some(
          (b) =>
            b.left < right &&
            b.right > l.x &&
            b.bottom < l.y + l.size * 0.72 &&
            b.top > l.y - l.size * 0.2 &&
            (b.right - b.left < width * 0.96 || b.top - b.bottom < height * 0.96),
        ),
      )
    )
      continue;
    for (const l of group) result.push({ ...l, width: right - l.x });
  }
  return result;
}
export function flowBody(slots: Slot[], text: string, measure: (t: string, l: Slot) => number) {
  if (!text.trim() || text.length > 60000) throw new Error('Enter up to 60,000 characters.');
  const parts = new Intl.Segmenter(undefined, { granularity: 'word' });
  const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  let row = 0;
  const lines = slots.map((l) => ({ ...l, replacement: '' }));
  const overflow: string[] = [];
  for (const para of text.replace(/\r\n?/g, '\n').split('\n')) {
    let line = '',
      space = '';
    for (const { segment } of parts.segment(para)) {
      if (!segment.trim()) {
        space = ' ';
        continue;
      }
      const fits = (s: string) =>
        s.length <= 250 && measure(s, slots[row]!) <= slots[row]!.width + 0.5;
      if (row < lines.length && line && !fits(line + space + segment)) {
        lines[row++]!.replacement = line;
        line = '';
      }
      if (row < lines.length && !fits(segment)) {
        for (const { segment: c } of graphemes.segment(segment)) {
          if (row < lines.length && line && !fits(line + c)) {
            lines[row++]!.replacement = line;
            line = '';
          }
          if (row < lines.length && !fits(c))
            throw new Error('A character does not fit the original column.');
          line += c;
        }
      } else line += (line ? space : '') + segment;
      space = '';
    }
    if (row < lines.length) lines[row++]!.replacement = line;
    else overflow.push(line);
  }
  return { lines, overflow: overflow.join('\n') };
}
