import type { ScriptLine, TextMatrix } from './pdf-script';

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
  fragments?: number[];
  pose?: TextMatrix;
  block?: number;
  script?: ScriptLine;
};
export type StoryJob = {
  story: File;
  slots?: Slot[];
  repeat?: { page: number; count: number };
  range?: { from: number; to: number };
};
export type StoryResult = { slots: Slot[]; output?: File };

// Join word and glyph objects only within a baseline and a single style.
function joinLines(page: Slot[]) {
  const bands: Slot[][] = [];
  for (const l of [...page].sort((a, b) => b.y - a.y)) {
    const last = bands.at(-1);
    if (last && Math.abs(last[0]!.y - l.y) < 0.5) last.push(l);
    else bands.push([l]);
  }
  const result: Slot[] = [];
  for (const band of bands) {
    let prev: Slot | undefined;
    for (const l of band.sort((a, b) => a.x - b.x)) {
      const gap = prev ? l.x - prev.x - prev.width : Infinity;
      if (
        prev &&
        gap > -0.18 * l.size &&
        gap < 0.72 * l.size &&
        prev.family === l.family &&
        prev.color === l.color &&
        Math.abs(prev.size - l.size) < 0.15 &&
        prev.text.length + l.text.length < 250
      ) {
        prev.text +=
          (gap > 0.19 * l.size && !/\s$/.test(prev.text) && !/^\s/.test(l.text) ? ' ' : '') +
          l.text;
        prev.width = l.x + l.width - prev.x;
        (prev.fragments ??= []).push(l.id);
      } else {
        prev = { ...l };
        result.push(prev);
      }
    }
  }
  return result;
}
export function selectBody(
  page: Slot[],
  width: number,
  height: number,
  art: { left: number; bottom: number; right: number; top: number; backgroundId?: number }[],
) {
  if (page.length > 4000) return [];
  page = joinLines(page);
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
            !(
              b.backgroundId !== undefined &&
              b.backgroundId < l.id &&
              b.left <= l.x - 2 &&
              b.right >= right + 2 &&
              b.top >= l.y + l.size &&
              b.bottom <= l.y - l.size * 0.25
            ) &&
            b.left < right &&
            b.right > l.x &&
            b.bottom < l.y + l.size * 0.72 &&
            b.top > l.y - l.size * 0.2 &&
            (b.right - b.left < width * 0.96 || b.top - b.bottom < height * 0.96),
        ),
      )
    )
      continue;
    for (const l of group) result.push({ ...l, width: right - l.x, block: group[0]!.id });
  }
  return result;
}
export function flowBody(
  slots: Slot[],
  text: string,
  measure: (t: string, l: Slot) => number,
  maxCopies = 0,
) {
  if (!text.trim() || text.length > 60000) throw new Error('Enter up to 60,000 characters.');
  const parts = new Intl.Segmenter(undefined, { granularity: 'word' });
  const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  let row = 0;
  const lines = slots.map((l) => ({ ...l, replacement: '' }));
  const template = slots.filter((l) => l.page === slots.at(-1)?.page);
  let copies = 0;
  function extend() {
    if (row < lines.length || !template.length || !maxCopies) return;
    if (++copies > maxCopies || lines.length + template.length > 6000)
      throw new Error('Too many continuation pages. Shorten the text or choose plain pages.');
    for (const l of template) lines.push({ ...l, page: l.page + copies, replacement: '' });
  }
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
        s.length <= 250 && measure(s, lines[row]!) <= lines[row]!.width + 0.5;
      if (row < lines.length && line && !fits(line + space + segment)) {
        lines[row++]!.replacement = line;
        line = '';
      }
      extend();
      if (row < lines.length && !fits(segment)) {
        for (const { segment: c } of graphemes.segment(segment)) {
          if (row < lines.length && line && !fits(line + c)) {
            lines[row++]!.replacement = line;
            line = '';
          }
          extend();
          if (row < lines.length && !fits(c))
            throw new Error('A character does not fit the original column.');
          line += c;
        }
      } else line += (line ? space : '') + segment;
      space = '';
    }
    if (line || !para.trim()) extend();
    if (row < lines.length) lines[row++]!.replacement = line;
    else overflow.push(line);
  }
  return { lines, copies, overflow: overflow.join('\n') };
}
