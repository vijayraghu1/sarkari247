import { PDFDocument, PDFName, PDFDict, PDFHexString, rgb, StandardFonts } from 'pdf-lib';
import { openForm, openStatic } from './pdf-edit';
import { fieldsOf, writeAnswers, type FormField } from './pdf-form';
import { detachXfa } from './pdf-xfa';
import { drawScript } from './pdf-script';
import type { Section } from './pdf-flow';

export type Widget = {
  page: number;
  kind: FormField['kind'];
  name: string;
  required: boolean;
  choices: string[];
  x: number;
  y: number;
  w: number;
  h: number;
};
export type ComposeJob = {
  composeFile: File;
  section?: Section;
  widget?: Widget;
  xfaEdit?: { xml: string; answers: string[]; appearances: Record<number, Blob> };
};
export type ComposeResult = {
  xfa?: { xml: string; template: string; widgets: number };
  file: File;
  fields: FormField[];
  sizes: { width: number; height: number; rotated: boolean }[];
};

function inspect(doc: PDFDocument, file: File): ComposeResult {
  const pages = doc.getPages();
  const sizes = pages.map((p) => ({ ...p.getCropBox(), rotated: !!p.getRotation().angle }));
  const dicts = new Set<PDFDict>();
  for (const p of pages)
    for (const a of p.node.Annots()?.asArray() ?? []) {
      const dict = doc.context.lookup(a, PDFDict);
      if (dicts.has(dict)) throw new Error('This PDF contains duplicate widget annotations.');
      dicts.add(dict);
    }
  const { fields, specs } = doc.catalog.has(PDFName.of('AcroForm'))
    ? fieldsOf(doc)
    : { fields: [], specs: [] };
  for (const f of fields)
    for (const w of f.acroField.getWidgets()) {
      if (!dicts.delete(w.dict))
        throw new Error('This PDF contains a field without a matching page widget.');
    }
  if (dicts.size) throw new Error('This PDF contains a widget outside the field list.');
  return { sizes, fields: specs, file };
}

function addField(doc: PDFDocument, a: Widget) {
  const page = doc.getPage(a.page),
    box = page.getCropBox(),
    form = doc.getForm();
  const { name, kind, w, h, choices } = a;
  const radio = kind === 'radio',
    check = kind === 'check';
  const width = radio || check ? h : w;
  const options = radio || kind === 'choice';
  if (!name || name.length > 80 || /[.\p{Cc}]/u.test(name) || form.getFieldMaybe(name))
    throw new Error('Choose a unique field name without periods.');
  if (
    options &&
    (!choices.length ||
      choices.length > 20 ||
      new Set(choices).size !== choices.length ||
      choices.some((x) => !x || x.length > 60 || /[^ -~]/.test(x)))
  )
    throw new Error('Use 1 to 20 distinct options in printable English text.');
  const height = radio ? (h + 6) * choices.length - 6 : h;
  if (
    page.getRotation().angle ||
    !(
      a.x >= 1 &&
      a.y >= 1 &&
      h >= 10 &&
      width >= 10 &&
      a.x + width < box.width &&
      a.y + height < box.height
    )
  )
    throw new Error('Choose a position inside an unrotated page. Leave room for all options.');
  const opts = {
    x: box.x + a.x,
    y: box.y + box.height - a.y - h,
    width,
    height: h,
    borderWidth: 1,
    borderColor: rgb(0.27, 0.38, 0.57),
    backgroundColor: rgb(0.95, 0.97, 1),
  };
  let field;
  if (check) {
    field = form.createCheckBox(name);
    field.addToPage(page, opts);
  } else if (radio) {
    const group = form.createRadioGroup(name);
    for (const [i, c] of choices.entries()) {
      const y = opts.y - i * (h + 6);
      group.addOptionToPage(c, page, { ...opts, y });
      const font = doc.embedStandardFont(StandardFonts.Helvetica);
      if (a.x + h + 6 + font.widthOfTextAtSize(c, 11) > box.width)
        throw new Error('Choose shorter radio labels or move the field left.');
      page.drawText(c, { x: opts.x + h + 6, y: y + (h - 8) * 0.5, size: 11, font });
    }
    field = group;
  } else if (kind === 'choice') {
    field = form.createDropdown(name);
    field.setOptions(choices);
    field.addToPage(page, opts);
  } else {
    field = form.createTextField(name);
    if (kind === 'multiline') field.enableMultiline();
    field.addToPage(page, opts);
  }
  if (a.required) field.enableRequired();
  field.acroField.dict.set(PDFName.of('TU'), PDFHexString.fromText(name));
  form.updateFieldAppearances();
}

function addSection(doc: PDFDocument, section: Section) {
  const { start, remove, overlay, layout, pages } = section;
  const total = doc.getPageCount();
  if (!(
    Number.isInteger(start) &&
    Number.isInteger(remove) &&
    start >= 0 &&
    remove >= 0 &&
    start + remove <= total &&
    pages.length &&
    total - remove + pages.length - Number(overlay) <= 300
  ))
    throw new Error('Choose a valid range. The finished PDF can have up to 300 pages.');
  if (overlay && (remove || start >= total || doc.getPage(start).getRotation().angle))
    throw new Error('Choose an unrotated page to place content.');
  if (remove) {
    if (doc.catalog.has(PDFName.of('AcroForm')))
      throw new Error('Use insert mode to keep existing interactive fields.');
    // Insert before removing so even a one-page document always has a page.
  }
  const body = doc.embedStandardFont(StandardFonts.Helvetica),
    bold = doc.embedStandardFont(StandardFonts.HelveticaBold);
  for (const [i, plan] of pages.entries()) {
    const page =
      overlay && i === 0
        ? doc.getPage(start)
        : doc.insertPage(start + i, [layout.width, layout.height]);
    const box = page.getCropBox(),
      top = box.y + box.height;
    for (const b of plan.boxes)
      page.drawRectangle({
        x: box.x + b.x,
        y: top - b.y - b.height,
        width: b.width,
        height: b.height,
        borderWidth: 0.55,
        borderColor: rgb(0.65, 0.72, 0.8),
        color:
          b.shade === 2 ? rgb(0.84, 0.9, 0.99) : b.shade ? rgb(0.95, 0.97, 0.99) : rgb(1, 1, 1),
      });
    for (const line of plan.lines) {
      const x = box.x + line.x,
        y = top - line.y;
      if (line.script) drawScript(page, line.script, [1, 0, 0, 1, x, y], layout.size, '#142442');
      else
        page.drawText(line.text, {
          x,
          y,
          font: line.bold ? bold : body,
          size: layout.size,
          color: rgb(0.08, 0.14, 0.26),
        });
    }
  }
  for (let i = 0; i < remove; i++) doc.removePage(start + pages.length);
}

export async function compose(job: ComposeJob): Promise<ComposeResult> {
  let packet: ReturnType<typeof detachXfa> | undefined;
  const doc = await openForm(job.composeFile, (source, form) => {
    packet = detachXfa(source, form);
  });
  const before = inspect(doc, job.composeFile);
  if (packet) {
    if (job.section || job.widget)
      throw new Error('This PDF uses XFA. Only form answers can be changed.');
    const update = job.xfaEdit;
    if (!update)
      return {
        ...before,
        xfa: { xml: packet.xml, template: packet.template, widgets: before.fields.length },
      };
    if (before.fields.length)
      await writeAnswers(doc, fieldsOf(doc), update.answers, update.appearances);
    packet.restore(update.xml);
    const bytes = await doc.save({ updateFieldAppearances: false, objectsPerTick: Infinity });
    const after = await compose({
      composeFile: new File([new Uint8Array(bytes)], 'filled-xfa.pdf', { type: 'application/pdf' }),
    });
    if (
      after.xfa?.xml !== update.xml ||
      after.sizes.length !== before.sizes.length ||
      after.fields.length !== before.fields.length ||
      after.fields.some(
        (f, i) => f.value !== update.answers[i] || f.name !== before.fields[i]!.name,
      )
    )
      throw new Error('Output verification failed. Check the XFA fields.');
    return after;
  }
  if (job.xfaEdit) throw new Error('Choose an XFA PDF.');
  if (!job.section && !job.widget) return before;
  if (job.section) addSection(doc, job.section);
  if (job.widget) addField(doc, job.widget);
  const expected = before.fields.length + Number(!!job.widget);
  const bytes = await doc.save({ updateFieldAppearances: false, objectsPerTick: Infinity });
  if (bytes.length > 30000000) throw new Error('Use a smaller document. The result exceeds 30 MB.');
  const file = new File([new Uint8Array(bytes)], 'edited.pdf', { type: 'application/pdf' });
  const after = inspect(await (expected ? openForm(file) : openStatic(file)), file);
  if (
    after.sizes.length !== doc.getPageCount() ||
    after.fields.length !== expected ||
    before.fields.some(
      (f) =>
        !after.fields.some((g) => g.name === f.name && g.value === f.value && g.kind === f.kind),
    ) ||
    (job.widget &&
      !after.fields.some(
        (f) =>
          f.name === job.widget!.name &&
          f.kind === job.widget!.kind &&
          f.page === job.widget!.page &&
          f.required === job.widget!.required,
      ))
  )
    throw new Error('Output verification failed. Check the original form.');
  return after;
}
