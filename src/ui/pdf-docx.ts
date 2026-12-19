import type { ScanWord } from '../core/pdf-pages';
import { inspectImage } from '../core/image';
import { runPdfTask } from './pdf-desk';

function xml(data: Uint8Array) {
  const s = new TextDecoder('utf-8', { fatal: true }).decode(data);
  if (/<!DOCTYPE|<!ENTITY/i.test(s))
    throw new Error('Use a standard DOCX without custom XML entities.');
  const doc = new DOMParser().parseFromString(s, 'application/xml');
  if (
    doc.getElementsByTagName('parsererror').length ||
    doc.getElementsByTagName('*').length > 65000
  )
    throw new Error('Cannot read this document. Try a shorter, intact DOCX.');
  return doc;
}
const find = (el: Element | undefined, name: string) => el?.getElementsByTagNameNS('*', name)[0];
const attr = (el: Element | undefined, key = 'val') =>
  el ? (Array.from(el.attributes).find((a) => a.localName === key)?.value ?? '') : '';
const enabled = (el: Element | undefined) => !!el && !['0', 'false', 'off'].includes(attr(el));
const limit = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
type Run = { text: string; font: string; size: number; color: string; w: number };
type Line = { runs: Run[]; w: number; h: number };
const line = (): Line => ({ runs: [], w: 0, h: 16 });

export async function convertWord(
  file: File,
  paper: string,
  margin: string,
  signal: AbortSignal,
  progress: (s: string) => void,
) {
  const { parts } = await runPdfTask({ unpack: file }, signal);
  signal.throwIfAborted();
  const body = find(xml(parts['word/document.xml']!).documentElement, 'body');
  if (!body) throw new Error('The document body is missing.');
  // Exclude deleted and hidden runs before laying out paragraphs or table cells.
  for (const name of ['del', 'moveFrom', 'r']) {
    for (const element of Array.from(body.getElementsByTagNameNS('*', name))) {
      if (name !== 'r' || enabled(find(find(element, 'rPr'), 'vanish'))) element.remove();
    }
  }
  const rels = parts['word/_rels/document.xml.rels'];
  const media = new Map<string, string>();
  if (rels)
    for (const rel of xml(rels).documentElement.children) {
      const target = attr(rel, 'Target').replace(/^\/word\//, '');
      if (!attr(rel, 'TargetMode') && /^media\/[^/]+\.(png|jpe?g)$/i.test(target))
        media.set(attr(rel, 'Id'), 'word/' + target);
    }
  const section = find(body, 'sectPr'),
    pageSize = find(section, 'pgSz'),
    pageMargin = find(section, 'pgMar');
  const standard = paper === 'letter' ? [612, 792] : [595.28, 841.89];
  const auto = paper === 'auto';
  const width = auto ? limit(Number(attr(pageSize, 'w')) / 20 || 595.28, 250, 1000) : standard[0]!;
  const height = auto ? limit(Number(attr(pageSize, 'h')) / 20 || 841.89, 300, 1200) : standard[1]!;
  const inset = (key: string) =>
    margin === 'auto'
      ? limit(Number(attr(pageMargin, key) || '1200') / 20, 8, Math.min(width, height) / 4)
      : (Number(margin) * 72) / 25.4;
  const left = inset('left'),
    right = inset('right'),
    top = inset('top'),
    bottom = height - inset('bottom'),
    usable = width - left - right;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * 2);
  canvas.height = Math.ceil(height * 2);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(2, 2);
  ctx.textBaseline = 'alphabetic';
  const images: { width: number; height: number; blob: Blob }[] = [];
  const positions: ScanWord[][] = [];
  let words: ScanWord[] = [],
    y = top,
    bytes = 0,
    visible = false,
    marked = false,
    omitted = false,
    rows = 0,
    pictures = 0;
  const clear = () => {
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, width, height);
    y = top;
    words = [];
    marked = false;
    progress('Preparing page ' + (images.length + 1) + '…');
  };
  clear();
  const finish = async () => {
    signal.throwIfAborted();
    if (images.length >= 50)
      throw new Error('This document exceeds 50 pages. Split the DOCX and try again.');
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Could not create the page.'))),
        'image/jpeg',
        0.94,
      ),
    );
    if ((bytes += blob.size) > 28000000)
      throw new Error('PDF too large. Use fewer pages or smaller images.');
    images.push({ blob, width, height });
    positions.push(words);
    signal.throwIfAborted();
  };
  const next = async () => {
    await finish();
    clear();
  };
  function wrap(
    target: Line[],
    text: string,
    size: number,
    font: string,
    color: string,
    available: number,
  ) {
    ctx.font = font;
    const put = (part: string, w: number) => {
      let row = target.at(-1)!;
      if (row.w && row.w + w > available) {
        if (!part.trim()) return;
        row = line();
        target.push(row);
      }
      const prev = row.runs.at(-1);
      if (prev && prev.font === font && prev.color === color) {
        prev.text += part;
        prev.w += w;
      } else row.runs.push({ text: part, font, size, color, w });
      row.w += w;
      row.h = Math.max(row.h, 1.36 * size);
    };
    for (const token of text.match(/\S+|\s+/gu) ?? []) {
      const length = ctx.measureText(token).width;
      if (length <= available) put(token, length);
      else {
        if (token.length > 10000)
          throw new Error('A line is too long. Break it into shorter words.');
        for (const { segment } of new Intl.Segmenter(undefined, {
          granularity: 'grapheme',
        }).segment(token))
          put(segment, ctx.measureText(segment).width);
      }
    }
  }
  function draw(row: Line, x: number, base: number) {
    for (const r of row.runs) {
      ctx.font = r.font;
      ctx.fillStyle = r.color;
      ctx.fillText(r.text, x, base, r.w || 1);
      if (r.text.trim() && r.w > 0) {
        words.push({
          text: r.text,
          x: x / width,
          y: (base - r.size * 0.9) / height,
          w: r.w / width,
          h: r.size / height,
        });
        visible = marked = true;
      }
      x += r.w;
    }
  }
  async function picture(el: Element) {
    const path = media.get(attr(find(el, 'blip'), 'embed'));
    if (!path || !parts[path]) {
      omitted = true;
      return;
    }
    if (++pictures > 100) throw new Error('Use fewer than 101 images.');
    const blob = new Blob([new Uint8Array(parts[path])], {
      type: /png$/i.test(path) ? 'image/png' : 'image/jpeg',
    });
    await inspectImage(blob, path);
    const image = await createImageBitmap(blob);
    try {
      const box = find(el, 'extent');
      const w = Number(attr(box, 'cx')) / 12700 || image.width * 0.75,
        h = Number(attr(box, 'cy')) / 12700 || image.height * 0.75;
      if (!(w > 0 && h > 0 && Number.isFinite(w + h))) throw new Error('Invalid picture size.');
      const k = Math.min(1, usable / w, (bottom - top) / h);
      if (y + h * k > bottom && y > top) await next();
      const rect = find(el, 'srcRect');
      const fraction = (key: string) => limit(Number(attr(rect, key)) / 100000, 0, 1);
      const l = fraction('l'),
        t = fraction('t'),
        sw = 1 - l - fraction('r'),
        sh = 1 - t - fraction('b');
      if (!(sw > 0 && sh > 0)) throw new Error('Invalid picture crop.');
      ctx.drawImage(
        image,
        l * image.width,
        t * image.height,
        sw * image.width,
        sh * image.height,
        left,
        y,
        w * k,
        h * k,
      );
      y += h * k + 4;
      visible = marked = true;
    } finally {
      image.close();
    }
  }
  async function paragraph(p: Element) {
    const props = find(p, 'pPr'),
      style = attr(find(props, 'pStyle')),
      heading = /^(heading|title)/i.test(style);
    const align = attr(find(props, 'jc'));
    if (enabled(find(props, 'pageBreakBefore')) && (marked || y > top)) await next();
    const spacing = find(props, 'spacing');
    y += limit(Number(attr(spacing, 'before')) / 20 || 0, 0, 60);
    let lines: Line[] = [line()];
    const flush = async (blank = false) => {
      for (const row of lines) {
        if (!row.runs.length && !blank) continue;
        if (y + row.h > bottom) await next();
        const gap = usable - row.w;
        draw(
          row,
          left + (align === 'center' ? gap / 2 : align === 'right' || align === 'end' ? gap : 0),
          y + row.h * 0.76,
        );
        y += row.h;
      }
      lines = [line()];
    };
    if (find(props, 'numPr')) {
      wrap(lines, '• ', 11, '11px Arial', '#111111', usable);
      omitted = true;
    }
    let hasContent = false;
    for (const run of p.getElementsByTagNameNS('*', 'r')) {
      const rp = find(run, 'rPr');
      const size = limit(Number(attr(find(rp, 'sz'))) / 2 || (heading ? 17 : 11), 6, 54);
      const color = attr(find(rp, 'color'));
      const font =
        (enabled(find(rp, 'i')) ? 'italic ' : '') +
        (heading || enabled(find(rp, 'b')) ? 'bold ' : '') +
        size +
        'px Arial, "Nirmala UI", sans-serif';
      for (const item of run.children) {
        if (item.localName === 't' || item.localName === 'tab') {
          const text = item.localName === 'tab' ? '    ' : (item.textContent ?? '');
          wrap(
            lines,
            text,
            size,
            font,
            /^[0-9a-f]{6}$/i.test(color) ? '#' + color : '#141414',
            usable,
          );
          hasContent = true;
        } else if (item.localName === 'br' || item.localName === 'cr') {
          const page = attr(item, 'type') === 'page';
          await flush(!page);
          if (page) await next();
          hasContent = true;
        } else if (item.localName === 'drawing') {
          await flush();
          await picture(item);
          hasContent = true;
        }
      }
    }
    await flush(!hasContent);
    y += limit(Number(attr(spacing, 'after') || '100') / 20 || 0, 0, 60);
  }
  async function table(tbl: Element) {
    for (const tr of tbl.children) {
      if (tr.localName !== 'tr') continue;
      const cells = Array.from(tr.children).filter((c) => c.localName === 'tc');
      if (!cells.length) continue;
      if (cells.length > 12) throw new Error('Tables support up to 12 columns.');
      const cw = usable / cells.length;
      const data = cells.map((cell) => {
        const lines = [line()];
        const text = Array.from(cell.getElementsByTagNameNS('*', 'p'), (p) =>
          Array.from(p.getElementsByTagNameNS('*', 't'), (t) => t.textContent).join(''),
        ).join(' ');
        wrap(lines, text, 10, '10px Arial, "Nirmala UI", sans-serif', '#111111', cw - 8);
        if (find(cell, 'drawing') || find(cell, 'gridSpan') || find(cell, 'vMerge')) omitted = true;
        return lines;
      });
      const h = 8 + Math.max(...data.map((lines) => lines.length)) * 16;
      if (h > bottom - top)
        throw new Error('A table row is taller than the page. Split it in Word.');
      if (y + h > bottom) await next();
      ctx.strokeStyle = '#97a4b0';
      ctx.lineWidth = 0.6;
      data.forEach((lines, i) => {
        ctx.strokeRect(left + cw * i, y, cw, h);
        lines.forEach((r, j) => draw(r, left + cw * i + 4, y + 16 + 16 * j));
      });
      y += h;
      visible = marked = true;
    }
    y += 6;
  }
  try {
    if ((body.textContent?.length ?? 0) > 300000)
      throw new Error('Use a document under 300,000 characters.');
    for (const node of body.children) {
      if (++rows % 60 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
      signal.throwIfAborted();
      if (node.localName === 'p') await paragraph(node);
      else if (node.localName === 'tbl') await table(node);
      else if (node.localName !== 'sectPr') omitted = true;
    }
    if (!visible) throw new Error('No supported text, tables or images found in this DOCX.');
    if (marked) await finish();
  } finally {
    canvas.width = canvas.height = 0;
  }
  progress('Building and verifying the PDF…');
  const { blob } = await runPdfTask(
    {
      mode: 'wordPdf',
      images,
      positions,
      files: [],
      pages: images.map((_, index) => ({ index, file: 0, turn: 0 })),
      separate: false,
      numbers: false,
      mark: '',
    },
    signal,
  );
  return {
    blob,
    images,
    omitted: omitted || !!find(body, 'headerReference') || !!find(body, 'footerReference'),
  };
}
