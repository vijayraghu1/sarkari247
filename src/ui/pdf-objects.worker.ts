import { init, type WrappedPdfiumModule } from '@embedpdf/pdfium';
import wasm from '@embedpdf/pdfium/pdfium.wasm?url&inline';
import { openStatic } from '../core/pdf-edit';
import { originalLayout } from './pdf-story';
import type { StoryJob } from '../core/pdf-preserve';
import { PDFDocument } from 'pdf-lib';
import { drawScript, type TextMatrix } from '../core/pdf-script';
import type { PageObject, ObjectTask, ObjectResult } from '../core/pdf-objects';

async function start() {
  let data: ArrayBuffer;
  if (import.meta.env.DEV && !wasm.startsWith('data:'))
    data = await (await fetch(wasm)).arrayBuffer();
  else {
    const raw = atob(wasm.slice(wasm.indexOf(',') + 1));
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    data = bytes.buffer;
  }
  const lib = await init({ wasmBinary: data });
  lib.PDFiumExt_Init();
  return lib;
}
const engine = start();
async function pageFile(file: Blob, index: number) {
  const source = await openStatic(file);
  const doc = await PDFDocument.create();
  const [page] = await doc.copyPages(source, [index]);
  doc.addPage(page!);
  const out = new File(
    [new Uint8Array(await doc.save({ objectsPerTick: Infinity }))],
    'Edited page.pdf',
    { type: 'application/pdf' },
  );
  if (out.size > 30000000) throw new Error();
  return out;
}
function required(n: number | boolean) {
  if (!n) throw new Error('Cannot update this object.');
}
async function run(r: WrappedPdfiumModule, job: ObjectTask): Promise<ObjectResult> {
  // Each request has its own worker. Only one validated static page enters PDFium.
  const file = job.edit || job.batch ? job.source : await pageFile(job.source, job.index);
  const m = r.pdfium;
  const alloc = (n: number) => {
    const p = m.wasmExports.malloc(n);
    required(p);
    return p;
  };
  const data = new Uint8Array(await file.arrayBuffer()),
    ptr = alloc(data.length),
    buf = alloc(32768);
  m.HEAPU8.set(data, ptr);
  const doc = r.FPDF_LoadMemDocument(ptr, data.length, '');
  required(doc);
  const page = r.FPDF_LoadPage(doc, 0);
  required(page);
  const rotation = r.FPDFPage_GetRotation(page);
  r.FPDFPage_SetRotation(page, (rotation + job.turn / 90) % 4);
  const count = r.FPDFPage_CountObjects(page);
  if (count > 5000) throw new Error();
  const unit = 10000;
  const display = (x: number, y: number) => {
    required(r.FPDF_PageToDevice(page, 0, 0, unit, unit, 0, x, y, buf, buf + 4));
    return [m.HEAP32[buf / 4]! / unit, m.HEAP32[buf / 4 + 1]! / unit] as const;
  };
  const point = (x: number, y: number) => {
    required(
      r.FPDF_DeviceToPage(
        page,
        0,
        0,
        unit,
        unit,
        0,
        Math.round(x * unit),
        Math.round(y * unit),
        buf,
        buf + 8,
      ),
    );
    return [m.HEAPF64[buf / 8]!, m.HEAPF64[buf / 8 + 1]!] as const;
  };
  const matrix = (obj: number) => {
    if (!r.FPDFPageObj_GetMatrix(obj, buf)) return [1, 0, 0, 1, 0, 0];
    return Array.from(m.HEAPF32.slice(buf / 4, buf / 4 + 6));
  };
  const assign = (obj: number, values: number[]) => {
    m.HEAPF32.set(values, buf / 4);
    required(r.FPDFPageObj_SetMatrix(obj, buf));
  };
  const objects: PageObject[] = [];
  const texts = r.FPDFText_LoadPage(page);
  required(texts);
  for (let i = 0; i < count; i++) {
    const obj = r.FPDFPage_GetObject(page, i),
      type = r.FPDFPageObj_GetType(obj);
    if (![1, 2, 3].includes(type) || !r.FPDFPageObj_GetBounds(obj, buf, buf + 4, buf + 8, buf + 12))
      continue;
    const bounds = m.HEAPF32.slice(buf / 4, buf / 4 + 4);
    const [a, b] = display(bounds[0]!, bounds[1]!),
      [c, d] = display(bounds[2]!, bounds[3]!);
    const x = Math.min(a, c),
      y = Math.min(b, d),
      w = Math.abs(a - c),
      h = Math.abs(b - d);
    if (x >= 1 || y >= 1 || x + w <= 0 || y + h <= 0) continue;
    let baseline: PageObject['baseline'];
    let text = '',
      size = 14,
      color = '#000000',
      font = 'Helvetica',
      originalFont = '';
    if (type === 1) {
      // A hidden OCR layer must be corrected together with the visible scan.
      if (r.FPDFTextObj_GetTextRenderMode(obj) === 3) continue;
      const length = r.FPDFTextObj_GetText(obj, texts, buf, 32768);
      if (length > 2 && length <= 32768) text = m.UTF16ToString(buf);
      const transform = matrix(obj);
      const [bx, by] = display(transform[4]!, transform[5]!);
      if (
        bx >= 0 &&
        bx < 1 &&
        by > 0 &&
        by <= 1 &&
        Math.abs(by - y) < h * 1.5 &&
        Math.abs(bx - x) < 0.03
      )
        baseline = { x: bx, y: by };
      if (r.FPDFTextObj_GetFontSize(obj, buf))
        size = Math.round(m.HEAPF32[buf / 4]! * Math.hypot(transform[0]!, transform[1]!) * 10) / 10;
      const f = r.FPDFTextObj_GetFont(obj);
      if (f) {
        font = 'original';
        const length = r.FPDFFont_GetBaseFontName(f, buf, 1024);
        if (length > 1 && length <= 1024)
          originalFont = m.UTF8ToString(buf, 1024).replace(/^[A-Z]{6}\+/, '');
      }
    }
    if (r.FPDFPageObj_GetFillColor(obj, buf, buf + 4, buf + 8, buf + 12))
      color =
        '#' +
        Array.from(m.HEAPU32.slice(buf / 4, buf / 4 + 3), (v) =>
          v.toString(16).padStart(2, '0'),
        ).join('');
    objects.push({
      index: i,
      text,
      size,
      color,
      font,
      originalFont,
      ...(baseline ? { baseline } : {}),
      x,
      y,
      w,
      h,
      kind: type === 1 ? 'text' : type === 3 ? 'image' : 'shape',
    });
  }
  r.FPDFText_ClosePage(texts);
  const edits = job.edit ? [job.edit] : job.batch;
  if (!edits) return { file, objects };
  if (!edits.length || edits.length > 50) throw new Error();
  const placed: { matrix: TextMatrix; index: number; edit: (typeof edits)[number] }[] = [];
  // Work backwards so that deleting a text run never invalidates a later index.
  for (const edit of edits.sort((a, b) => b.index - a.index)) {
    const add = edit.action === 'addText' || edit.action === 'addImage';
    const old = add ? undefined : objects.find((o) => o.index === edit.index);
    if (!add && !old) throw new Error();
    const orig = old ? r.FPDFPage_GetObject(page, old.index) : 0;
    if (edit.flow?.join.length) {
      if (old?.kind !== 'text' || edits.length !== 1) throw new Error();
      for (const i of [...new Set(edit.flow.join)].sort((a, b) => b - a)) {
        if (i <= old.index || !objects.some((o) => o.index === i && o.kind === 'text'))
          throw new Error();
        const line = r.FPDFPage_GetObject(page, i);
        required(r.FPDFPage_RemoveObject(page, line));
        r.FPDFPageObj_Destroy(line);
      }
    }
    const remove = () => {
      required(r.FPDFPage_RemoveObject(page, orig));
      r.FPDFPageObj_Destroy(orig);
    };
    if (edit.action === 'remove') remove();
    else {
      let obj = orig;
      const lines: number[] = [];
      const origin = old ?? edit.origin ?? { x: 0.1, y: 0.15 };
      const [left, top] = point(origin.x, origin.y);
      const [toX, toY] = point(origin.x + edit.dx, origin.y + edit.dy);
      const [cx, cy] = point(
        (old?.x ?? 0.1) + (old?.w ?? 0) / 2,
        (old?.y ?? 0.15) + (old?.h ?? 0) / 2,
      );
      const [u, v] = point(0, 0),
        [right, bottom] = point(1, 1);
      const side = Math.min(Math.abs(right - u), Math.abs(bottom - v));
      // Orient new objects relative to the visible page, including organizer rotations.
      const orientation = r.FPDFPage_GetRotation(page);
      const cos = [1, 0, -1, 0][orientation]!,
        sin = [0, 1, 0, -1][orientation]!;
      if (edit.scripts) {
        // Remove the old content, then embed each shaped line using its original baseline.
        const mat = old ? matrix(orig) : [cos, sin, -sin, cos, left, top];
        const mag = Math.hypot(mat[0]!, mat[1]!) || 1;
        const [p, q, r1, s] = mat.slice(0, 4).map((n) => n / mag) as [
          number,
          number,
          number,
          number,
        ];
        const theta = (-edit.angle * Math.PI) / 180;
        const a = edit.scale * Math.cos(theta),
          b = edit.scale * Math.sin(theta);
        edit.scripts.forEach((line, index) => {
          if (!line) return;
          const dy = edit.size * (edit.flow?.leading ?? 1.5) * index;
          const offset = edit.flow?.offsets[index] ?? 0;
          const x = mat[4]! + p * offset - r1 * dy - cx,
            y = mat[5]! + q * offset - s * dy - cy;
          placed.push({
            edit,
            index,
            matrix: [
              a * p - b * q,
              b * p + a * q,
              a * r1 - b * s,
              b * r1 + a * s,
              cx + toX - left + a * x - b * y,
              cy + toY - top + b * x + a * y,
            ],
          });
        });
        required(placed.length);
        if (old) remove();
      } else if (edit.image) {
        if (edit.image.size > 8000000) throw new Error();
        const bitmap = await createImageBitmap(edit.image);
        const { width, height } = bitmap;
        if (width * height > 12000000 || Math.max(width, height) > 8192) throw new Error();
        const canvas = new OffscreenCanvas(width, height),
          ctx = canvas.getContext('2d')!;
        ctx.drawImage(bitmap, 0, 0);
        bitmap.close();
        const pixels = ctx.getImageData(0, 0, width, height).data;
        for (let i = 0; i < pixels.length; i += 4) {
          const red = pixels[i]!;
          pixels[i] = pixels[i + 2]!;
          pixels[i + 2] = red;
        }
        const native = r.FPDFBitmap_Create(width, height, 1);
        required(native);
        m.HEAPU8.set(pixels, r.FPDFBitmap_GetBuffer(native));
        obj = r.FPDFPageObj_NewImageObj(doc);
        required(obj);
        required(r.FPDFImageObj_SetBitmap(0, 0, obj, native));
        r.FPDFBitmap_Destroy(native);
        const k = (side * 0.38) / Math.max(width, height);
        assign(
          obj,
          old
            ? matrix(orig)
            : [
                cos * width * k,
                sin * width * k,
                -sin * height * k,
                cos * height * k,
                left + sin * height * k,
                top - cos * height * k,
              ],
        );
      } else if (
        edit.action === 'addText' ||
        (old?.kind === 'text' &&
          (edit.flow || edit.text !== old.text || edit.font !== old.font || edit.size !== old.size))
      ) {
        if (
          !edit.text.trim() ||
          (edit.text !== old?.text && /[^\n -~]/.test(edit.text)) ||
          edit.text.split('\n').length > 50 ||
          edit.text.length > 4050 ||
          !(edit.size >= 1 && edit.size <= 500)
        )
          throw new Error();
        const mat = old ? matrix(orig) : [cos, sin, -sin, cos, left, top];
        const sourceFont = old && edit.font === 'original' ? r.FPDFTextObj_GetFont(orig) : 0;
        const mag = Math.hypot(mat[0]!, mat[1]!) || 1;
        const basis = mat.slice(0, 4).map((n) => n / mag);
        for (const [i, line] of edit.text.split('\n').entries()) {
          if (!line.trim()) continue;
          // Keep the source text state, including its encoding, baseline and transform.
          if (sourceFont && !edit.text.includes('\n') && !edit.flow?.offsets[0]) {
            if (edit.text !== old!.text) {
              m.stringToUTF16(line, buf, 32768);
              required(r.FPDFText_SetText(orig, buf));
            }
            if (edit.size !== old!.size) {
              required(r.FPDFTextObj_GetFontSize(orig, buf));
              const ratio = edit.size / m.HEAPF32[buf / 4]!;
              required(Number.isFinite(ratio));
              assign(orig, [...basis.map((n) => n * ratio), mat[4]!, mat[5]!]);
            }
            break;
          }
          const part = sourceFont
            ? r.FPDFPageObj_CreateTextObj(doc, sourceFont, edit.size)
            : r.FPDFPageObj_NewTextObj(doc, edit.font, edit.size);
          required(part);
          m.stringToUTF16(line, buf, 32768);
          required(r.FPDFText_SetText(part, buf));
          const distance = edit.size * (edit.flow?.leading ?? 1.25) * i;
          const offset = edit.flow?.offsets[i] ?? 0;
          assign(part, [
            ...basis,
            mat[4]! + basis[0]! * offset - basis[2]! * distance,
            mat[5]! + basis[1]! * offset - basis[3]! * distance,
          ]);
          lines.push(part);
        }
        obj = lines[0] ?? orig;
      }
      if (!edit.scripts) {
        if (!obj) throw new Error();
        const theta = (-edit.angle * Math.PI) / 180;
        const a = edit.scale * Math.cos(theta),
          b = edit.scale * Math.sin(theta);
        const replacements = lines.length ? lines : [obj];
        if (old && obj !== orig) remove();
        for (const [i, part] of replacements.entries()) {
          if (!edit.image && (obj !== orig || edit.color !== old?.color)) {
            const n = parseInt(edit.color.slice(1), 16);
            required(r.FPDFPageObj_SetFillColor(part, n >> 16, (n >> 8) & 255, n & 255, 255));
            if (old?.kind === 'shape')
              r.FPDFPageObj_SetStrokeColor(part, n >> 16, (n >> 8) & 255, n & 255, 255);
          }
          if (edit.scale !== 1 || edit.dx || edit.dy || edit.angle)
            r.FPDFPageObj_Transform(
              part,
              a,
              b,
              -b,
              a,
              toX - left + (1 - a) * cx + b * cy,
              toY - top + (1 - a) * cy - b * cx,
            );
          if (obj !== orig) {
            if (old) required(r.FPDFPage_InsertObjectAtIndex(page, part, old.index + i));
            else r.FPDFPage_InsertObject(page, part);
          }
        }
      }
    }
  }
  r.FPDFPage_SetRotation(page, rotation);
  required(r.FPDFPage_GenerateContent(page));
  const writer = r.PDFiumExt_OpenFileWriter();
  required(r.FPDF_SaveAsCopy(doc, writer, 2));
  const n = r.PDFiumExt_GetFileWriterSize(writer);
  if (n < 1 || n > 30000000) throw new Error();
  const result = alloc(n);
  required(r.PDFiumExt_GetFileWriterData(writer, result, n));
  let dataBlob = new Blob([new Uint8Array(m.HEAPU8.slice(result, result + n))]);
  if (placed.length) {
    const output = await openStatic(dataBlob);
    for (const { edit, index, matrix } of placed.sort((a, b) => a.edit.index - b.edit.index))
      drawScript(output.getPage(0), edit.scripts![index]!, matrix, edit.size, edit.color);
    dataBlob = new Blob([new Uint8Array(await output.save({ objectsPerTick: Infinity }))]);
  }
  const updated = await pageFile(dataBlob, 0);
  return { file: updated, objects: [] };
}
globalThis.onmessage = async ({ data }: MessageEvent<ObjectTask | StoryJob>) => {
  try {
    if ('story' in data) {
      globalThis.postMessage(await originalLayout(await engine, data));
      return;
    }
    globalThis.postMessage(await run(await engine, data));
  } catch (e) {
    globalThis.postMessage({ error: 'story' in data && e instanceof Error ? e.message : true });
  }
};
