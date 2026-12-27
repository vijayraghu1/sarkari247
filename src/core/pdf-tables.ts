import binary from '../../native/pixels/grid.wasm?url&inline';
import { kernel, type PixelModule } from './pixel-kernel';
import type { ScanWord } from './pdf-pages';
import { parseGrid, tableRows } from './pdf-flow';

export type Detected = {
  rows: string[][];
  spans: [number, number, number][];
  down?: [number, number, number][];
  weights: number[];
  method: string;
};
type Rule = { point: number; start: number; end: number };
type Rect = { x: number; y: number; w: number; h: number; text: string };
const grid = kernel<
  PixelModule & {
    output(): number;
    scan(w: number, h: number, vertical: boolean, min: number): number;
  }
>(binary);
function minimumLength(w: number, h: number, vertical: boolean) {
  return vertical ? Math.max(22, h * 0.011) : Math.max(30, w * 0.033);
}
export function acceleratedRules(gray: Uint8Array, w: number, h: number) {
  if (
    !Number.isInteger(w) ||
    !Number.isInteger(h) ||
    w < 5 ||
    h < 5 ||
    gray.length !== w * h ||
    gray.length > 12000000
  )
    return;
  const wasm = grid();
  if (!wasm) return;
  const pixels = new Uint8Array(wasm.memory.buffer, wasm.input(), gray.length);
  const read = (vertical: boolean) => {
    const n = wasm.scan(w, h, vertical, minimumLength(w, h, vertical));
    const values = new Uint32Array(wasm.memory.buffer, wasm.output(), n * 3);
    const found: Rule[] = [];
    for (let i = 0; i < values.length; i += 3)
      found.push({ point: values[i]!, start: values[i + 1]!, end: values[i + 2]! });
    values.fill(0);
    if (vertical) found.sort((a, b) => a.point - b.point || a.start - b.start);
    return joinRules(found);
  };
  pixels.set(gray);
  try {
    return [read(false), read(true)] as const;
  } finally {
    pixels.fill(0);
  }
}
function gridRules(gray: Uint8Array, w: number, h: number) {
  return (
    (gray.length >= 65536 ? acceleratedRules(gray, w, h) : undefined) ??
    ([scalarRules(gray, w, h, false), scalarRules(gray, w, h, true)] as const)
  );
}
export function scalarRules(gray: Uint8Array, w: number, h: number, vertical: boolean) {
  const found: Rule[] = [];
  const length = vertical ? h : w,
    count = vertical ? w : h;
  const minimum = minimumLength(w, h, vertical);
  const stride = vertical ? w : 1,
    across = vertical ? 1 : w;
  for (let i = 2; i < count - 2; i++) {
    let start = -1,
      last = 0;
    for (let j = 0; j <= length; j++) {
      const k = i * across + j * stride;
      if (j < length && gray[k]! + 18 < Math.max(gray[k - 2 * across]!, gray[k + 2 * across]!)) {
        if (start < 0) start = j;
        last = j;
      } else if (start >= 0 && (j - last > 2 || j === length)) {
        if (last - start >= minimum) {
          found.push({ point: i, start, end: last });
          if (found.length > 5000) return [];
        }
        start = -1;
      }
    }
  }
  return joinRules(found);
}
function joinRules(found: Rule[]) {
  // A perpendicular border can interrupt the contrast at an intersection.
  const joined: Rule[] = [];
  for (const r of found) {
    const previous = joined.at(-1);
    if (previous && r.point === previous.point && r.start <= previous.end + 12)
      previous.end = r.end;
    else joined.push(r);
  }
  return joined;
}
// Only erase long rules on the temporary grayscale OCR input. The second pass
// uses the intact original page to locate cell boundaries.
export function removeGrid(gray: Uint8Array, w: number, h: number) {
  const [rows, cols] = gridRules(gray, w, h);
  for (const r of rows)
    if (r.end - r.start > w * 0.1)
      for (let y = r.point - 2; y <= r.point + 2; y++)
        gray.fill(255, y * w + r.start, y * w + r.end + 1);
  for (const r of cols)
    if (r.end - r.start > h * 0.07)
      for (let y = r.start; y <= r.end; y++)
        gray.fill(255, y * w + r.point - 2, y * w + r.point + 3);
}
function centers(values: number[]) {
  const groups: number[][] = [];
  for (const v of values.sort((a, b) => a - b)) {
    const prev = groups.at(-1);
    if (prev && v - prev[0]! <= 11) prev.push(v);
    else groups.push([v]);
  }
  return groups.map((group) => (group[0]! + group.at(-1)!) / 2);
}
function cell(parts: Rect[]) {
  const ordered = parts.sort((a, b) => a.y - b.y);
  const lines: Rect[][] = [];
  for (const p of ordered) {
    const line = lines.at(-1);
    if (line && p.y - line[0]!.y <= Math.max(2, p.h * 0.55)) line.push(p);
    else lines.push([p]);
  }
  return lines
    .map((line) =>
      line
        .sort((a, b) => a.x - b.x)
        .map((p) => p.text)
        .join(' '),
    )
    .join(' ')
    .trim();
}

function ruled(parts: Rect[], horizontal: Rule[], vertical: Rule[]): Detected[] {
  // Glyph strokes cannot define a cell boundary. Keep rules outside printed text.
  const intersects = (p: number, mid: number, extent: number) => Math.abs(p - mid) < extent * 0.42;
  if ((horizontal.length + vertical.length) * parts.length > 15_000_000) return [];
  vertical = vertical.filter(
    (v) => !parts.some((p) => intersects(v.point, p.x, p.w) && p.y >= v.start && p.y <= v.end),
  );
  horizontal = horizontal.filter(
    (h) => !parts.some((p) => intersects(h.point, p.y, p.h) && p.x >= h.start && p.x <= h.end),
  );
  const merged: Rule[] = [];
  for (const r of horizontal) {
    const prev = merged.findLast(
      (v) => r.point - v.point <= 3 && v.start <= r.end + 12 && v.end >= r.start - 12,
    );
    if (prev) {
      prev.start = Math.min(prev.start, r.start);
      prev.end = Math.max(prev.end, r.end);
    } else merged.push(r);
  }
  horizontal = merged;
  const results: Detected[] = [];
  const used = new Set<Rule>();
  for (const first of [...horizontal].sort((a, b) => b.end - b.start - (a.end - a.start))) {
    if (used.has(first)) continue;
    const group = horizontal.filter(
      (r) => Math.abs(r.start - first.start) <= 9 && Math.abs(r.end - first.end) <= 9,
    );
    for (const r of group) used.add(r);
    const full = centers(group.map((r) => r.point));
    if (full.length < 2 || full.length > 402) continue;
    const edges = vertical.filter((v) => v.point >= first.start - 8 && v.point <= first.end + 8);
    const connected = (x: number, y: number) =>
      edges.some((v) => Math.abs(v.point - x) <= 8 && v.start <= y + 8 && v.end >= y - 8);
    const boundaries = horizontal.filter(
      (r) =>
        r.point >= full[0]! - 7 &&
        r.point <= full.at(-1)! + 7 &&
        r.start >= first.start - 8 &&
        r.end <= first.end + 8 &&
        connected(r.start, r.point) &&
        connected(r.end, r.point),
    );
    const ys = centers([...full, ...boundaries.map((r) => r.point)]);
    if (ys.length < 3 || ys.length > 402) continue;
    let table: Detected | undefined,
      lastBottom = -1;
    let owners: { row: number; span: number }[] = [];
    for (let i = 1; i < ys.length; i++) {
      const y = ys[i - 1]!,
        end = ys[i]!,
        mid = (y + end) / 2;
      if (end - y < 10) continue;
      const inside = edges.filter(
        (r) => r.start <= y + 8 && r.end >= end - 8 && r.start <= mid && r.end >= mid,
      );
      if (
        !inside.some((r) => Math.abs(r.point - first.start) < 6) ||
        !inside.some((r) => Math.abs(r.point - first.end) < 6)
      ) {
        table = undefined;
        continue;
      }
      if (!table || lastBottom !== y) {
        // Find all separators belonging to this connected grid, including gaps under merged headings.
        let bottom = end;
        for (let n = i + 1; n < ys.length; n++) {
          const pos = (ys[n]! + bottom) / 2;
          if (
            !edges.some(
              (r) => Math.abs(r.point - first.start) < 6 && r.start - 2 <= pos && r.end + 2 >= pos,
            )
          )
            break;
          bottom = ys[n]!;
        }
        const xs = centers([
          first.start,
          first.end,
          ...edges
            .filter(
              (r) =>
                r.end > y + 4 &&
                r.start < bottom - 4 &&
                ys.some((v, k) => k > 0 && r.start <= ys[k - 1]! + 8 && r.end >= v - 8),
            )
            .map((r) => r.point),
        ]);
        if (xs.length < 3 || xs.length > 13) continue;
        table = {
          rows: [],
          weights: xs.slice(1).map((x, k) => x - xs[k]!),
          spans: [],
          method: 'Grid lines',
        };
        results.push(table);
        for (const boundary of boundaries)
          if (boundary.point >= y - 7 && boundary.point <= bottom + 7) used.add(boundary);
        owners = [];
      }
      lastBottom = end;
      const row = table.weights.map(() => '');
      const band = parts.filter((p) => p.y >= y && p.y < end);
      let left = first.start;
      for (let c = 0; c < row.length;) {
        let right = left + table.weights[c]!,
          span = 1;
        while (c + span < row.length && !inside.some((v) => Math.abs(v.point - right) < 6)) {
          right += table.weights[c + span]!;
          span++;
        }
        const value = cell(band.filter((p) => p.x >= left && p.x < right));
        const prev = owners[c];
        const split = boundaries.some(
          (r) =>
            Math.abs(r.point - y) <= 7 &&
            r.start <= (left + right) / 2 &&
            r.end >= (left + right) / 2,
        );
        if (prev && prev.span === span && !split) {
          const target = table.rows[prev.row]!;
          target[c] = [target[c], value].filter(Boolean).join(' ');
          const down = (table.down ??= []);
          const found = down.find((s) => s[0] === prev.row && s[1] === c);
          if (found) found[2]++;
          else down.push([prev.row, c, 2]);
        } else {
          owners[c] = { row: table.rows.length, span };
          for (let k = 1; k < span; k++) delete owners[c + k];
          row[c] = value;
          if (span > 1) table.spans.push([table.rows.length, c, span]);
        }
        left = right;
        c += span;
      }
      table.rows.push(row);
    }
  }
  return results.filter((t) => t.rows.length >= 2 && t.rows.flat().some(Boolean));
}

function unruled(words: ScanWord[], w: number, h: number): Detected[] {
  const fallback = () =>
    parseGrid(
      tableRows(
        words.map((p) => ({
          text: p.text,
          x: p.x * w,
          y: (1 - p.y - p.h) * h,
          width: p.w * w,
          size: p.h * h,
        })),
      ),
    );
  const lines: Rect[][] = [];
  const parts = words
    .map((p) => ({ x: p.x * w, y: (p.y + p.h) * h, w: p.w * w, h: p.h * h, text: p.text }))
    .sort((a, b) => a.y - b.y);
  for (const p of parts) {
    const last = lines.at(-1);
    if (!last || p.y - last[0]!.y > Math.max(2, p.h * 0.4)) lines.push([p]);
    else last.push(p);
  }
  const clusters: { x: number; hits: number }[] = [];
  const grouped = lines.map((line) => {
    const cells: Rect[] = [];
    for (const p of line.sort((a, b) => a.x - b.x)) {
      const prev = cells.at(-1);
      if (prev && p.x - prev.x - prev.w < p.h * 0.85) {
        prev.text += ' ' + p.text;
        prev.w = Math.max(prev.w, p.x + p.w - prev.x);
      } else cells.push({ ...p });
    }
    if (cells.length > 1)
      for (const p of cells) {
        const target = clusters.find((c) => Math.abs(c.x - p.x) <= Math.max(5, p.h * 0.75));
        if (target) target.hits++;
        else clusters.push({ x: p.x, hits: 1 });
      }
    return cells;
  });
  const xs = clusters.filter((c) => c.hits >= 2).sort((a, b) => a.x - b.x);
  if (xs.length >= 2 && xs.length <= 12) {
    const aligned = grouped.map((cells) => {
      const r = xs.map(() => '');
      for (const p of cells) {
        const k = xs.reduce(
          (j, x, i) => (Math.abs(x.x - p.x) < Math.abs(xs[j]!.x - p.x) ? i : j),
          0,
        );
        r[k] = [r[k], p.text].filter(Boolean).join(' ');
      }
      return r;
    });
    return [{ rows: aligned, weights: xs.map(() => 1), spans: [], method: 'Aligned columns' }];
  }
  const rows = fallback();
  return [{ rows, weights: rows[0]!.map(() => 1), spans: [], method: 'Word spacing' }];
}

export function detectTables(words: ScanWord[], gray: Uint8Array, width: number, height: number) {
  const parts = words.filter((p) => p.text.trim());
  if (!parts.length) return [];
  if (parts.length > 6000 || parts.reduce((a, b) => a + b.text.length, 0) > 60000)
    throw new Error('Choose a smaller table.');
  const boxes = parts.map((p) => ({
    text: p.text,
    x: (p.x + p.w / 2) * width,
    y: (p.y + p.h / 2) * height,
    w: p.w * width,
    h: p.h * height,
  }));
  const grids = ruled(boxes, ...gridRules(gray, width, height));
  return grids.length ? grids : unruled(parts, width, height);
}

export function combineTables(tables: Detected[]) {
  const first = tables[0];
  if (!first) throw new Error('No selectable table text found. Choose a scan language to use OCR.');
  const rows: string[][] = [],
    spans: Detected['spans'] = [],
    down: Detected['spans'] = [];
  for (const table of tables) {
    if (table.weights.length !== first.weights.length)
      throw new Error('Tables have different column counts. Select a smaller page range.');
    const skip =
      rows.length &&
      !table.down?.some(([r]) => r === 0) &&
      table.rows[0]!.every((v, i) => v === rows[0]![i])
        ? 1
        : 0;
    for (const [r, c, n] of table.down ?? []) down.push([r + rows.length - skip, c, n]);
    for (const [r, c, n] of table.spans) if (r >= skip) spans.push([r + rows.length - skip, c, n]);
    rows.push(...table.rows.slice(skip));
  }
  if (rows.length > 200 || rows.flat().join('').length > 60000)
    throw new Error('Select up to 200 rows and 60,000 characters.');
  const max = Math.max(...first.weights);
  return {
    rows,
    spans,
    down,
    weights: first.weights.map((n) => Math.max(1, Math.round((n * 10) / max))),
    method: first.method,
  };
}
