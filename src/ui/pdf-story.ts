import type { WrappedPdfiumModule } from '@embedpdf/pdfium';
import { openStatic } from '../core/pdf-edit';
import { drawScript } from '../core/pdf-script';
import { selectBody, type Slot, type StoryJob, type StoryResult } from '../core/pdf-preserve';

// Operate on existing native text objects, leaving the surrounding page content intact.
export async function originalLayout(r: WrappedPdfiumModule, job: StoryJob): Promise<StoryResult> {
  const source = await openStatic(job.story);
  const m = r.pdfium;
  const raw = new Uint8Array(await job.story.arrayBuffer()),
    ptr = m.wasmExports.malloc(raw.length),
    buf = m.wasmExports.malloc(32768);
  const requireOk = (n: number | boolean) => {
    if (!n) throw new Error('Cannot preserve this layout. Use standard reflow.');
  };
  requireOk(ptr && buf);
  m.HEAPU8.set(raw, ptr);
  const doc = r.FPDF_LoadMemDocument(ptr, raw.length, '');
  requireOk(doc);
  const slots: Slot[] = [],
    shaped: Slot[] = [];
  const matrix = (o: number) => {
    requireOk(r.FPDFPageObj_GetMatrix(o, buf));
    return Array.from(m.HEAPF32.slice(buf / 4, buf / 4 + 6));
  };
  const bounds = (obj: number) => {
    requireOk(r.FPDFPageObj_GetBounds(obj, buf, buf + 4, buf + 8, buf + 12));
    const a = m.HEAPF32.subarray(buf / 4, buf / 4 + 4);
    return { left: a[0]!, bottom: a[1]!, right: a[2]!, top: a[3]! };
  };
  function read(obj: number, txt: number) {
    const n = r.FPDFTextObj_GetText(obj, txt, buf, 32768);
    return n > 2 && n <= 32768 ? m.UTF16ToString(buf) : '';
  }
  let total = 0;
  const originals = source.getPages();
  const repeat = job.repeat;
  if (repeat?.count) {
    requireOk(
      repeat.count > 0 && repeat.count + originals.length <= 300 && !!originals[repeat.page],
    );
    // Import unedited native pages before replacing the body objects. A second handle
    // keeps the source page stable when the destination page tree changes.
    const from = r.FPDF_LoadMemDocument(ptr, raw.length, '');
    requireOk(from);
    for (let i = 1; i <= repeat.count; i++) {
      requireOk(r.FPDF_ImportPages(doc, from, String(repeat.page + 1), repeat.page + i));
      originals.splice(repeat.page + i, 0, originals[repeat.page]!);
    }
    r.FPDF_CloseDocument(from);
  }
  for (const [p, original] of originals.entries()) {
    if (job.range && (p < job.range.from - 1 || p >= job.range.to)) continue;
    const box = original.getCropBox();
    if (original.getRotation().angle || box.x || box.y) continue;
    const changes = job.slots?.filter((l) => l.page === p && l.replacement !== l.text);
    const copied = !!repeat && p > repeat.page && p <= repeat.page + repeat.count;
    if (changes && !changes.length && !repeat?.count) continue;
    const page = r.FPDF_LoadPage(doc, p);
    requireOk(page);
    const count = r.FPDFPage_CountObjects(page);
    if (count > 5000) {
      if (changes?.length) throw new Error('This page is too complex to repeat.');
      r.FPDF_ClosePage(page);
      continue;
    }
    if (!changes) {
      const texts = r.FPDFText_LoadPage(page);
      requireOk(texts);
      const lines: Slot[] = [],
        art = [];
      for (let i = 0; i < count; i++) {
        const obj = r.FPDFPage_GetObject(page, i),
          kind = r.FPDFPageObj_GetType(obj);
        if (kind !== 1) {
          if (kind === 2 || kind === 3 || kind === 5) {
            const rect = bounds(obj);
            const backdrop =
              kind === 2 &&
              r.FPDFPath_CountSegments(obj) <= 5 &&
              r.FPDFPath_GetDrawMode(obj, buf, buf + 4) &&
              m.HEAPU32[buf / 4] !== 0 &&
              !m.HEAPU32[buf / 4 + 1];
            art.push(backdrop ? { ...rect, backgroundId: i } : rect);
          }
          continue;
        }
        if (r.FPDFTextObj_GetTextRenderMode(obj) !== 0) continue;
        const text = read(obj, texts);
        if (!text.trim()) continue;
        const a = matrix(obj);
        if (a[0]! <= 0 || a[3]! <= 0 || Math.abs(a[1]!) + Math.abs(a[2]!) > 0.002) continue;
        if (!r.FPDFTextObj_GetFontSize(obj, buf)) continue;
        const size = m.HEAPF32[buf / 4]! * a[0]!;
        const font = r.FPDFTextObj_GetFont(obj);
        if (!font || !r.FPDFFont_GetBaseFontName(font, buf, 1024)) continue;
        const family = m.UTF8ToString(buf, 1024).replace(/^[A-Z]{6}\+/, '');
        const rect = bounds(obj);
        if (!r.FPDFPageObj_GetFillColor(obj, buf, buf + 4, buf + 8, buf + 12)) continue;
        const color =
          '#' +
          Array.from(m.HEAPU32.slice(buf / 4, buf / 4 + 3), (v) =>
            v.toString(16).padStart(2, '0'),
          ).join('');
        lines.push({
          page: p,
          id: i,
          text,
          x: a[4]!,
          y: a[5]!,
          width: rect.right - a[4]!,
          size,
          family,
          color,
        });
      }
      r.FPDFText_ClosePage(texts);
      const selected = selectBody(lines, box.width, box.height, art);
      total += selected.reduce((n, l) => n + l.text.length + 1, 0);
      if (total > 60000 || selected.length + slots.length > 3000)
        throw new Error('Use a shorter document for original layout reflow.');
      slots.push(...selected);
    } else {
      const verify: { obj: number; expected: string }[] = [];
      if (repeat?.count) {
        const prior = copied ? repeat.page : p > repeat.page ? p - repeat.count : p;
        const txt = r.FPDFText_LoadPage(page);
        requireOk(txt);
        for (let i = 0; i < count; i++) {
          const obj = r.FPDFPage_GetObject(page, i);
          if (r.FPDFPageObj_GetType(obj) !== 1) continue;
          const y = matrix(obj)[5]!;
          if (y > box.height * 0.075 && y < box.height * 0.925) continue;
          const label = read(obj, txt).trim();
          const match = /^(page\s+)?(\d+)(?:(\s*\/\s*|\s+of\s+)(\d+))?$/i.exec(label);
          if (
            !match ||
            Number(match[2]) !== prior + 1 ||
            (match[4] && Number(match[4]) !== source.getPageCount())
          )
            continue;
          const expected =
            (match[1] ?? '') +
            String(p + 1).padStart(match[2]!.length, '0') +
            (match[3] ? match[3] + originals.length : '');
          if (expected === label) continue;
          m.stringToUTF16(expected, buf, 32768);
          requireOk(r.FPDFText_SetText(obj, buf));
          if (bounds(obj).right > box.width + 1)
            throw new Error('The updated page number does not fit. Try plain pages.');
          verify.push({ obj, expected });
        }
        r.FPDFText_ClosePage(txt);
        if (!verify.length && !changes.length) {
          r.FPDF_ClosePage(page);
          continue;
        }
      }
      const edits = changes.flatMap((l) => [
        l,
        ...(l.fragments ?? []).map((id) => ({ ...l, id, replacement: '', script: undefined })),
      ]);
      for (const l of edits.sort((a, b) => b.id - a.id)) {
        const obj = r.FPDFPage_GetObject(page, l.id);
        requireOk(obj && r.FPDFPageObj_GetType(obj) === 1);
        const line = l.replacement!;
        if (!line || l.script) {
          requireOk(r.FPDFPage_RemoveObject(page, obj));
          r.FPDFPageObj_Destroy(obj);
          if (l.script) shaped.push(l);
        } else {
          m.stringToUTF16(line, buf, 32768);
          requireOk(r.FPDFText_SetText(obj, buf));
          const rect = bounds(obj);
          if (rect.right - l.x > l.width + 1) {
            const scale = l.width / (rect.right - l.x);
            if (scale < 0.94)
              throw new Error(
                'The original font is wider than expected. Shorten the text or use standard reflow.',
              );
            const a = matrix(obj);
            a[0] = a[0]! * scale;
            m.HEAPF32.set(a, buf / 4);
            requireOk(r.FPDFPageObj_SetMatrix(obj, buf));
          }
          verify.push({ obj, expected: line });
        }
      }
      requireOk(r.FPDFPage_GenerateContent(page));
      const txt = r.FPDFText_LoadPage(page);
      for (const v of verify)
        if (read(v.obj, txt).trim() !== v.expected.trim())
          throw new Error(
            'The original PDF font cannot reproduce the new characters. Use standard reflow.',
          );
      r.FPDFText_ClosePage(txt);
    }
    r.FPDF_ClosePage(page);
  }
  if (!job.slots) return { slots };
  const writer = r.PDFiumExt_OpenFileWriter();
  requireOk(r.FPDF_SaveAsCopy(doc, writer, 2));
  const length = r.PDFiumExt_GetFileWriterSize(writer);
  requireOk(length > 0 && length <= 30000000);
  const result = m.wasmExports.malloc(length);
  requireOk(result && r.PDFiumExt_GetFileWriterData(writer, result, length));
  let output = new File([new Uint8Array(m.HEAPU8.slice(result, result + length))], 'reflow.pdf', {
    type: 'application/pdf',
  });
  const check = await openStatic(output);
  requireOk(check.getPageCount() === originals.length);
  if (shaped.length) {
    for (const l of shaped.reverse())
      drawScript(check.getPage(l.page), l.script!, [1, 0, 0, 1, l.x, l.y], l.size, l.color);
    output = new File([new Uint8Array(await check.save())], 'reflow.pdf', {
      type: 'application/pdf',
    });
  }
  return { slots, output };
}
