import {
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFField,
  PDFHexString,
  PDFName,
  PDFOptionList,
  PDFRadioGroup,
  PDFString,
  PDFTextField,
} from 'pdf-lib';
import { openForm, openStatic } from './pdf-edit';

export type FormField = {
  name: string;
  label: string;
  page: number;
  kind: 'text' | 'multiline' | 'check' | 'choice' | 'radio';
  required: boolean;
  readOnly: boolean;
  options: string[];
  value: string;
  max: number;
  width: number;
  height: number;
  border: number;
};
export type FormJob = {
  formFile: Blob;
  answers?: string[];
  flat?: boolean;
  appearances?: Record<number, Blob>;
};
export type FormResult = { count: number; fields: FormField[]; blob?: Blob };

function describe(doc: PDFDocument, field: PDFField): FormField {
  const widgets = field.acroField.getWidgets();
  const widget = widgets[0];
  if (!widget || widgets.length > 500 || widgets.some((w) => (w.getFlags() & (1 | 2 | 32)) !== 0))
    throw new Error('This PDF has hidden or unsupported fields. Choose a simple visible form.');
  const ref = doc.context.getObjectRef(widget.dict);
  const page = doc
    .getPages()
    .findIndex(
      (p) => p.ref === widget.P() || (!!ref && !!p.node.Annots()?.asArray().includes(ref)),
    );
  const { width, height } = widget.getRectangle();
  if (page < 0 || !(width > 0 && height > 0 && width <= 14400 && height <= 14400))
    throw new Error('This PDF has a field outside a supported page.');
  const name = field.getName();
  const tip = field.acroField.dict.lookup(PDFName.of('TU'));
  const label =
    (tip instanceof PDFString || tip instanceof PDFHexString ? tip.decodeText().trim() : '') ||
    name;
  let value: string,
    options: string[] = [],
    kind: FormField['kind'],
    max = 4000;
  if (field instanceof PDFTextField) {
    if (field.isPassword() || field.isFileSelector() || field.isRichFormatted())
      throw new Error(
        'This PDF has a password, file or rich text field. Choose a standard text form.',
      );
    value = field.getText() ?? '';
    max = Math.min(max, field.getMaxLength() ?? max);
    kind = field.isMultiline() ? 'multiline' : 'text';
  } else if (field instanceof PDFCheckBox) {
    value = field.isChecked() ? 'yes' : '';
    kind = 'check';
  } else if (field instanceof PDFRadioGroup) {
    options = field.getOptions();
    value = field.getSelected() ?? '';
    kind = 'radio';
  } else if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
    if (field.isMultiselect())
      throw new Error('This PDF has a multi-select list. Choose a single-choice form.');
    options = field.getOptions();
    value = field.getSelected()[0] ?? '';
    kind = 'choice';
  } else
    throw new Error(
      'This PDF has an unsupported button or signature. Choose a standard fillable form.',
    );
  if (
    !name ||
    name.length > 512 ||
    label.length > 1024 ||
    max < 1 ||
    value.length > max ||
    options.length > 1000 ||
    options.some((s) => s.length > 512)
  )
    throw new Error('This PDF has a field that is too large or unsupported.');
  if (
    (kind === 'radio' || kind === 'choice') &&
    (!options.length || (value && !options.includes(value)))
  )
    throw new Error('This PDF has an unsupported choice value.');
  return {
    name,
    label,
    page,
    kind,
    required: field.isRequired(),
    readOnly: field.isReadOnly(),
    options,
    value,
    max,
    width,
    height,
    border: widget.getBorderStyle()?.getWidth() ?? 0,
  };
}
export function fieldsOf(doc: PDFDocument) {
  const fields = doc.getForm().getFields();
  if (fields.length > 250) throw new Error('Choose a PDF with up to 250 fields.');
  const specs = fields.map((field) => describe(doc, field));
  if (new Set(specs.map((f) => f.name)).size !== specs.length)
    throw new Error('This PDF contains duplicate field names.');
  return { fields, specs };
}
export async function fillForm({
  formFile,
  answers,
  flat,
  appearances,
}: FormJob): Promise<FormResult> {
  const doc = await openForm(formFile);
  const count = doc.getPageCount();
  const { fields, specs } = fieldsOf(doc);
  if (!answers) return { count, fields: specs };
  await writeAnswers(doc, { fields, specs }, answers, appearances);
  const form = doc.getForm();
  return saveForm(doc, form, !!flat, count, specs, answers);
}
export async function writeAnswers(
  doc: PDFDocument,
  { fields, specs }: ReturnType<typeof fieldsOf>,
  answers: string[],
  appearances?: Record<number, Blob>,
) {
  if (!fields.length || answers.length !== fields.length)
    throw new Error('Choose a PDF with fillable fields.');
  for (const [i, f] of fields.entries()) {
    const spec = specs[i]!,
      value = answers[i]!;
    if (value === spec.value && (!spec.required || value.trim() || spec.readOnly)) continue;
    if (spec.readOnly || (spec.required && !value.trim()) || value.length > spec.max)
      throw new Error('Choose valid answers for all required fields.');
    if (f instanceof PDFTextField) {
      f.setText(value || undefined);
      const image = appearances?.[i];
      if (image) f.setImage(await doc.embedPng(await image.arrayBuffer()));
    } else if (f instanceof PDFCheckBox) {
      if (value === 'yes') f.check();
      else f.uncheck();
    } else if (
      f instanceof PDFRadioGroup ||
      f instanceof PDFDropdown ||
      f instanceof PDFOptionList
    ) {
      if (value && !spec.options.includes(value))
        throw new Error('Choose an option listed on the form.');
      if (value) f.select(value);
      else f.clear();
    }
  }
  const form = doc.getForm();
  form.acroForm.dict.delete(PDFName.of('NeedAppearances'));
  try {
    form.updateFieldAppearances();
  } catch {
    throw new Error('This PDF cannot display a selected value. Check the text and field fonts.');
  }
}
async function saveForm(
  doc: PDFDocument,
  form: ReturnType<PDFDocument['getForm']>,
  flat: boolean,
  count: number,
  specs: FormField[],
  answers: string[],
): Promise<FormResult> {
  let output = doc;
  if (flat) {
    form.flatten({ updateFieldAppearances: false });
    for (const p of doc.getPages()) p.node.delete(PDFName.of('Annots'));
    // Rebuild from reachable page content, leaving form dictionaries behind.
    output = await PDFDocument.create();
    for (const p of await output.copyPages(doc, doc.getPageIndices())) output.addPage(p);
  }
  const blob = new Blob(
    [
      new Uint8Array(
        await output.save({ updateFieldAppearances: false, objectsPerTick: Infinity }),
      ),
    ],
    { type: 'application/pdf' },
  );
  if (blob.size > 30000000)
    throw new Error('Output verification failed. The filled PDF exceeds 30 MB.');
  const check = flat ? await openStatic(blob) : await openForm(blob);
  if (check.getPageCount() !== count)
    throw new Error('Output verification failed. Page count changed.');
  if (!flat) {
    const values = new Map(fieldsOf(check).specs.map((f) => [f.name, f.value]));
    if (specs.some((f, i) => values.get(f.name) !== answers[i]))
      throw new Error('Output verification failed. A field value changed.');
  }
  return { count, fields: specs, blob };
}
