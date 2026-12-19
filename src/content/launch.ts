import { tools, recipeFor, contracts } from '../core/registry';
// Keep presentation data separate from executable tool capabilities.
export const catalog = [
  [
    'T01',
    'Image Compressor',
    'Image',
    'Reduce image file size.',
    'compress',
    'purple',
    'shrink photo batch zip jpg jpeg jfif png webp heic heif avif gif bmp tiff tif ico svg psd jxl jp2 raw dng kb reduce 20kb',
  ],
  ['T05', 'Merge PDF', 'PDF', 'Combine PDF files.', 'copy', 'red', 'join combine documents'],
  [
    'T13',
    'Age Calculator',
    'Calculators',
    'Find age on any date.',
    'calendar',
    'orange',
    'birthday birth dob years',
  ],
  [
    'T02',
    'Image Resizer',
    'Image',
    'Set exact dimensions.',
    'resize',
    'purple',
    'resize photo pixels width height jpg png print dpi cm mm inches signature batch',
  ],
  [
    'T07',
    'Images to PDF',
    'PDF',
    'Convert images to PDF.',
    'convert',
    'red',
    'photos jpeg jpg png picture',
  ],
  [
    'T09',
    'Word & Character Counter',
    'Text',
    'Count words and characters.',
    'text',
    'teal',
    'word count letters length',
  ],
  ['T16', 'QR Code Generator', 'Utilities', 'Create a QR code.', 'qr', 'blue', 'barcode link url'],
  [
    'T12',
    'Percentage Calculator',
    'Calculators',
    'Find percentages and discounts.',
    'percent',
    'orange',
    'marks scored total percent discount increase decrease change sale price %',
  ],
  [
    'T03',
    'Image Cropper & Rotator',
    'Image',
    'Crop or rotate a photo.',
    'crop',
    'purple',
    'trim turn picture',
  ],
  [
    'T04',
    'Image Format Converter',
    'Image',
    'Change image formats.',
    'image',
    'purple',
    'jpg jpeg png webp photo heic heif avif gif bmp tiff transparent background convert',
  ],
  ['T06', 'Split & Extract PDF', 'PDF', 'Save selected pages.', 'split', 'red', 'separate range'],
  [
    'T08',
    'PDF Page Organizer',
    'PDF',
    'Reorder or rotate pages.',
    'grid',
    'red',
    'sort rearrange delete remove rotate duplicate reverse',
  ],
  [
    'T10',
    'Text Cleaner',
    'Text',
    'Remove extra spaces.',
    'text',
    'teal',
    'cleanup whitespace blank lines',
  ],
  [
    'T11',
    'Document Requirement Checker',
    'Documents',
    'Check size and format.',
    'shield',
    'teal',
    'check application signature photo file kb dimensions',
  ],
  [
    'T14',
    'Date Difference Calculator',
    'Calculators',
    'Count days between dates.',
    'calendar',
    'orange',
    'duration elapsed time holidays working weekdays business',
  ],
  [
    'T15',
    'Universal Unit Converter',
    'Calculators',
    'Convert units of measure.',
    'swap',
    'orange',
    'length weight mass temperature area volume speed time data storage pressure energy power frequency cm inch feet ft metres meters km kg lb pounds grams celsius fahrenheit kelvin miles litres acre hectare square MB KB MiB to',
  ],
  [
    'T17',
    'JSON Formatter & Validator',
    'Developer',
    'Check and format JSON.',
    'code',
    'blue',
    'syntax beautify indent minify pretty print lint parser compress duplicate keys tree viewer',
  ],
  [
    'T18',
    'English Typing Speed Test',
    'Text',
    'Measure speed and accuracy.',
    'keyboard',
    'teal',
    'wpm words per minute practice',
  ],
  [
    'T19',
    'Compress PDF',
    'PDF',
    'Shrink or optimise a PDF.',
    'compress',
    'red',
    'reduce size smaller scans',
  ],
  [
    'T20',
    'PDF to Images',
    'PDF',
    'Save pages as JPG or PNG.',
    'image',
    'red',
    'jpeg png convert export',
  ],
  ['T21', 'PDF to Text', 'PDF', 'Extract selectable text.', 'text', 'red', 'extract txt copy'],
  [
    'T22',
    'PDF Watermark & Page Numbers',
    'PDF',
    'Stamp or number pages.',
    'grid',
    'red',
    'numbering stamp draft',
  ],
  [
    'T25',
    'PDF OCR',
    'PDF',
    'Read scanned Hindi or English.',
    'text',
    'red',
    'recognize scanned image to text optical character recognition hindi english extract txt searchable',
  ],
  [
    'T24',
    'PDF Editor & Annotation',
    'PDF',
    'Add text, draw and highlight.',
    'text',
    'red',
    'sign signature pen rectangle circle annotate markup notes shapes',
  ],
  [
    'T23',
    'PDF Crop, Resize & Margins',
    'PDF',
    'Trim edges or fit paper.',
    'crop',
    'red',
    'print scale crop size margin a4 a3 a5 letter legal custom mm pages',
  ],
] as const;
export type ToolId = (typeof catalog)[number][0];
export const workflows = [
  ['Prepare a photo', 'image', ['T03', 'T02', 'T01', 'T11']],
  ['Organize PDFs', 'copy', ['T05', 'T08', 'T06']],
  ['Clean up text', 'text', ['T10', 'T09']],
  ['Prepare a signature', 'crop', ['T03', 'T02', 'T04', 'T01', 'T11']],
  ['Make a PDF from photos', 'convert', ['T07', 'T08']],
] as const satisfies readonly (readonly [string, string, readonly ToolId[]])[];
export const mainFilters = ['All', 'PDF', 'Image', 'Text', 'Calculators', 'Converters'] as const;
export const otherFilters = ['Documents', 'Utilities', 'Developer'] as const;
export const converters = ['T04', 'T07', 'T15', 'T20', 'T21'];
export const plannedCount = catalog.length;
if (
  new Set(catalog.map((item) => item[0])).size !== plannedCount ||
  plannedCount !== contracts.length
)
  throw new Error('Catalog and registry disagree');
for (const [id] of catalog) tools.lookup(id);
for (const [, , ids] of workflows) {
  const first = tools.lookup(ids[0]);
  tools.validate(first.accepts[0]!, first.minimum, recipeFor(ids), false);
}
export const groups = [...new Set(catalog.map((item) => item[2]))].map((name) => ({
  name,
  tools: catalog.filter((item) => item[2] === name).map((item) => item[1]),
}));
