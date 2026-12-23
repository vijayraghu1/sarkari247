import { wrapParagraph, type Alignment } from './pdf-paragraph';
import type { ScriptLine } from './pdf-script';

export type Run = { x: number; y: number; text: string; bold: boolean; script?: ScriptLine };
export type FlowPage = {
  lines: Run[];
  boxes: { x: number; y: number; width: number; height: number; shade: number }[];
};
export type Grid = {
  spans?: Map<string[], Map<number, number>>;
  down?: Map<string[], Map<number, number>>;
  rows: string[][];
  weights: number[];
  align: Alignment[];
  header: boolean;
  stripes: boolean;
};
export type Layout = {
  width: number;
  height: number;
  size: number;
  margin: number;
  leading: number;
  align: Alignment;
};
export type Section = {
  start: number;
  remove: number;
  overlay: boolean;
  layout: Layout;
  pages: FlowPage[];
};

export function parseGrid(raw: string) {
  const rows = raw
    .replace(/\r\n?/g, '\n')
    .replace(/\n+$/, '')
    .split('\n')
    .map((r) => r.split('\t'));
  const count = rows.reduce((n, r) => Math.max(n, r.length), 0);
  if (rows.length > 200 || count > 12 || raw.length > 60000 || !raw.trim())
    throw new Error('Paste up to 200 rows, 12 columns and 60,000 characters.');
  return rows.map((row) => Array.from({ length: count }, (_, i) => row[i] ?? ''));
}

export function paginate(
  content: string | Grid,
  layout: Layout,
  measure: (s: string, bold: boolean) => number,
  top = layout.margin,
) {
  const { width, height, size, margin, leading, align } = layout;
  const available = width - margin * 2,
    end = height - margin,
    step = size * leading;
  if (!(
    size >= 7 &&
    size <= 48 &&
    margin >= 12 &&
    available >= 60 &&
    step >= size &&
    top >= 0 &&
    top + step <= end
  ))
    throw new Error('Check the margins, start position and font size.');
  const pages: FlowPage[] = [];
  let y = top,
    current: FlowPage;
  function next() {
    if (pages.length >= 300)
      throw new Error('Use a shorter section or smaller type. A PDF may contain up to 300 pages.');
    current = { lines: [], boxes: [] };
    pages.push(current);
    y = pages.length === 1 ? top : margin;
  }
  next();
  if (typeof content === 'string') {
    if (!content.trim() || content.length > 60000)
      throw new Error('Enter up to 60,000 characters.');
    const { lines, offsets } = wrapParagraph(
      content.replace(/\t/g, '    '),
      available,
      (s) => measure(s, false),
      align,
      6000,
    );
    for (const [i, text] of lines.entries()) {
      if (y + step > end) next();
      if (text) current!.lines.push({ x: margin + offsets[i]!, y: y + size, text, bold: false });
      y += step;
    }
  } else {
    const { rows, weights, header, stripes, align: columns, spans } = content;
    if (
      !rows.length ||
      rows.length > 200 ||
      !weights.length ||
      weights.length > 12 ||
      weights.some((w) => !(w >= 1 && w <= 20)) ||
      rows.some((r) => r.length !== weights.length) ||
      rows.flat().join('').length > 60000
    )
      throw new Error('Check the table dimensions and column widths.');
    const sum = weights.reduce((a, b) => a + b, 0);
    const widths = weights.map((w) => (available * w) / sum);
    const pad = 5;
    if (widths.some((w) => w < pad * 2 + size))
      throw new Error('Widen narrow columns or reduce the font size.');
    const covered = rows.map(() => new Set<number>());
    function rowLayout(row: string[], index: number) {
      const bold = header && index === 0;
      const cells = [];
      let x = margin;
      for (let i = 0; i < row.length;) {
        if (covered[index]!.has(i)) {
          x += widths[i++]!;
          continue;
        }
        const span = spans?.get(row)?.get(i) ?? 1;
        const depth = contentGrid.down?.get(row)?.get(i) ?? 1;
        if (
          !Number.isInteger(depth) ||
          depth < 1 ||
          index + depth > rows.length ||
          !Number.isInteger(span) ||
          span < 1 ||
          i + span > row.length ||
          row.slice(i + 1, i + span).some(Boolean)
        )
          throw new Error('Split merged cells before adding column data.');
        const width = widths.slice(i, i + span).reduce((a, b) => a + b, 0);
        for (let j = index; j < index + depth; j++)
          for (let k = i; k < i + span; k++) {
            if (covered[j]!.has(k) || ((j !== index || k !== i) && rows[j]![k]))
              throw new Error('Split overlapping cells first.');
            covered[j]!.add(k);
          }
        cells.push({
          x,
          depth,
          width,
          ...wrapParagraph(row[i]!, width - 2 * pad, (t) => measure(t, bold), columns[i] ?? align),
        });
        x += width;
        i += span;
      }
      const h =
        2 * pad +
        step * Math.max(1, ...cells.filter((c) => c.depth === 1).map((c) => c.lines.length));
      return { cells, h, bold };
    }
    const contentGrid = content;
    const measured = rows.map(rowLayout);
    const heightOf = (start: number, count: number) =>
      measured.slice(start, start + count).reduce((s, r) => s + r.h, 0);
    for (const [i, r] of measured.entries())
      for (const c of r.cells)
        if (c.depth > 1)
          measured[i + c.depth - 1]!.h += Math.max(
            0,
            2 * pad + step * c.lines.length - heightOf(i, c.depth),
          );
    function draw(row: ReturnType<typeof rowLayout>, i: number) {
      for (const c of row.cells) {
        const x = c.x;
        current.boxes.push({
          x,
          y,
          width: c.width,
          height: heightOf(i, c.depth),
          shade: row.bold ? 2 : stripes && i % 2 === 0 ? 1 : 0,
        });
        for (const [k, text] of c.lines.entries())
          if (text)
            current.lines.push({
              x: x + pad + c.offsets[k]!,
              y: y + pad + size + k * step,
              text,
              bold: row.bold,
            });
      }
      y += row.h;
    }
    // A page break must fall outside every connected vertical merge.
    let head = 0;
    for (let i = 0; i < measured.length;) {
      let stop = i + 1;
      for (let j = i; j < stop; j++)
        for (const c of measured[j]!.cells) stop = Math.max(stop, j + c.depth);
      if (i === 0 && header) head = stop;
      const block = heightOf(i, stop - i);
      if (y + block > end) {
        if (i === 0 || (i === head && pages.length === 1))
          throw new Error('The first rows do not fit. Start higher or use a smaller font.');
        next();
        for (let j = 0; j < head; j++) draw(measured[j]!, j);
      }
      if (y + block > end)
        throw new Error(
          'These rows are too tall for the page. Split merged cells or reduce the size.',
        );
      while (i < stop) {
        draw(measured[i]!, i);
        i++;
      }
    }
  }
  return pages;
}

// Reconstruct rows using baselines. A gap larger than a space starts a new cell.
export type Fragment = { x: number; y: number; width: number; size: number; text: string };
export function tableRows(parts: Fragment[]) {
  const lines: Fragment[][] = [];
  for (const p of parts.filter((p) => p.text.trim()).sort((a, b) => b.y - a.y)) {
    const last = lines.at(-1);
    if (!last || Math.abs(last[0]!.y - p.y) > Math.max(2, p.size * 0.35)) lines.push([p]);
    else last.push(p);
  }
  return lines
    .map((line) => {
      const cells: string[] = [];
      let end = -Infinity;
      for (const p of line.sort((a, b) => a.x - b.x)) {
        if (p.x - end > Math.max(4, p.size * 0.65)) cells.push(p.text.trim());
        else cells[cells.length - 1] += (p.x - end > 1 ? ' ' : '') + p.text.trim();
        end = p.x + p.width;
      }
      return cells.join('\t');
    })
    .join('\n');
}
