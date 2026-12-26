// Shared by direct HTML entry and navigation inside a running workspace.
export const choices: Record<string, [input: string, output: string]> = {
  T01: ['A photo and a maximum size in KB or MB', 'A compressed copy or a ZIP of multiple images'],
  T02: ['A photo, target dimensions and optional size cap', 'A resized image or a batch ZIP'],
  T03: ['An image that needs trimming or straightening', 'A cropped or rotated image'],
  T04: ['Images such as HEIC, PNG, JPG or WebP', 'JPEG, PNG or WebP, individually or in a ZIP'],
  T05: ['Two to ten static PDFs', 'One PDF in the chosen page order'],
  T06: ['A PDF and the page numbers to keep', 'One extract or a ZIP of separate PDFs'],
  T07: ['Up to 20 photos in reading order', 'One PDF with 1, 2, 4, 6 or 9 photos per page'],
  T08: ['PDF pages to rearrange, rotate or remove', 'A new PDF in the revised order'],
  T09: ['A draft, including spaces and line breaks', 'Word, character and Unicode counts'],
  T10: ['Pasted text with extra spaces or blank lines', 'Cleaned text to review and copy'],
  T11: [
    'Up to 12 images or PDFs and the same upload rules',
    'A downloadable report showing matches, mismatches and unknowns',
  ],
  T12: ['Marks, a total, or values to compare', 'A percentage or amount with the calculation'],
  T13: [
    'Date of birth and a comparison date',
    'Completed years, months, days and the next birthday',
  ],
  T14: [
    'Start and end dates, with optional holidays',
    'Elapsed days, weeks and a weekday breakdown',
  ],
  T15: [
    'A value and two units in the same category',
    'Converted value and equivalent measurements',
  ],
  T17: ['JSON text to validate', 'Formatted or compact JSON, or an error location'],
  T19: ['A PDF and a compression preference', 'A PDF copy and a size comparison'],
  T20: [
    'One or more selected PDF pages',
    'JPG, PNG, WebP, TIFF or AVIF images, individually or in a ZIP',
  ],
  T21: ['A PDF with selectable text', 'Plain text to copy, clean or save as TXT'],
  T22: [
    'A static PDF and a label or starting number',
    'A PDF with a watermark, page numbers or both',
  ],
  T23: ['PDF pages, margins and a paper size', 'A PDF with adjusted page boundaries'],
  T24: ['A static PDF', 'An edited PDF with your changes and annotations'],
  T25: [
    'Printed text in Hindi, English and other languages on scanned PDF pages',
    'Recognised text as TXT or a searchable PDF',
  ],
  T26: ['PDF pages containing selectable text or scans', 'Editable text in a DOCX file'],
  T27: ['One unprotected DOCX file', 'A PDF with a searchable text layer'],
  T28: ['A standard PDF form with interactive fields', 'An editable or flattened PDF copy'],
  T29: ['One unprotected PDF and a new password', 'A password-protected PDF copy'],
  T30: ['One unsigned PDF without form fields', 'A cleaned PDF and a before-and-after report'],
};
export const routes = [
  [
    'photo-size-and-format',
    'Fit a photo to a pixel and KB limit',
    ['T01', 'T02', 'T03', 'T04', 'T11', 'T15'],
  ],
  ['searchable-pdf', 'Get searchable text from a scanned PDF', ['T19', 'T20', 'T21', 'T25', 'T26']],
  [
    'combine-documents',
    'Combine photos, certificates and a cover letter',
    ['T05', 'T06', 'T07', 'T08', 'T22', 'T23', 'T27'],
  ],
  ['complete-pdf-form', 'Fill, annotate and share a PDF form', ['T28', 'T24', 'T30', 'T29']],
  ['check-application-numbers', 'Check dates and marks on an application', ['T12', 'T13', 'T14']],
  ['text-limits', 'Check a text limit without losing information', ['T09', 'T10', 'T17']],
] as const;
export const paths = routes.map(([slug, name, ids]) => ({
  slug,
  name,
  ids: [...ids] as string[],
  path: '/workflows/' + slug + '/',
}));
export function routeFor(id: string) {
  return paths.find((p) => p.ids.includes(id))!;
}
