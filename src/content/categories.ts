export const categories = [
  {
    path: '/categories/pdf/',
    name: 'PDF Tools',
    title: 'Free PDF Tools – Merge, Split, Compress, Edit & OCR',
    description:
      'Choose a PDF tool for scanned documents, selectable text, photos or page edits. Compare outputs and learn how to keep text searchable.',
    ids: [
      'T05',
      'T06',
      'T08',
      'T07',
      'T19',
      'T26',
      'T27',
      'T28',
      'T29',
      'T30',
      'T24',
      'T23',
      'T22',
      'T20',
      'T21',
      'T25',
    ],
  },
  {
    path: '/categories/images/',
    name: 'Image Tools',
    title: 'Image Tools – Compress, Resize & Convert Photos',
    description:
      'Prepare a photo or signature for an upload. Match pixel dimensions, file size and format in the right order and check the finished file.',
    ids: ['T03', 'T02', 'T04', 'T01', 'T11'],
  },
  {
    path: '/categories/calculators/',
    name: 'Calculators & Unit Converter',
    title: 'Free Calculators for Age, Dates, Percentages & Units',
    description:
      'Check your age on a cut-off date, count days between dates, convert marks to percentages and compare measurement or file size units.',
    ids: ['T13', 'T14', 'T12', 'T15'],
  },
  {
    path: '/categories/text/',
    name: 'Text & JSON Tools',
    title: 'Text Tools – Count Characters, Clean Text & Format JSON',
    description:
      'Count words and characters, clean pasted text or format and validate JSON. Choose a tool that preserves the parts of your input that matter.',
    ids: ['T09', 'T10', 'T17'],
  },
];
export function categoryFor(id: string) {
  return categories.find((group) => group.ids.includes(id))!;
}
