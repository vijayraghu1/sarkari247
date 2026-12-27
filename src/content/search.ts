import { categories, categoryFor } from './categories';
import { paths, routeFor } from './choices';
export const base = 'https://sarkari247.com';
export type Page = { path: string; title: string; description: string; name: string };
export const studio: Page = {
  path: '/pdf-studio/',
  name: 'PDF Studio',
  title: 'PDF Studio – Read, Annotate and Organize PDFs Online',
  description:
    'Open PDF Studio in your browser to review PDFs in tabs, add comments, fill forms and organize pages. Save a local copy without uploading your documents.',
};
export type Guide = Page & {
  id: string;
  view: string;
  steps: string[];
  example: string;
  limit: string;
  related: string[];
};
export const home: Page = {
  path: '/',
  name: 'Sarkari247',
  title: 'Free Online Tools for Images, PDFs, Text & Calculations',
  description:
    'Use Sarkari247 to compress photos, merge PDFs, read Hindi scans, count words and calculate age. Free browser tools with no sign-up or file uploads.',
};
export const directory: Page = {
  path: '/tools/',
  name: 'All Tools',
  title: 'All Free Tools for Photos, Documents, Text & Numbers',
  description:
    'Find a tool by task, file type or category. Compare photo editors, PDF creation, document checks, text tools and calculators that run on your device.',
};
function tool(
  id: string,
  view: string,
  slug: string,
  name: string,
  title: string,
  description: string,
  steps: string[],
  example: string,
  limit: string,
  related: string[],
): Guide {
  return {
    id,
    view: '#' + view,
    path: '/tools/' + slug + '/',
    name,
    title,
    description,
    steps,
    example,
    limit,
    related,
  };
}
export const guides = [
  tool(
    'T01',
    'compress',
    'image-compressor',
    'Image Compressor',
    'Image Compressor – Reduce Photo Size in KB or MB',
    'Compress a photo to a maximum size such as 20 KB, 50 KB or 100 KB. Compare the original and final file sizes and save a JPEG or WebP on your device.',
    [
      'Choose a photo and enter a maximum in KB or MB, or pick 20, 50, 100 or 200 KB. To try it first, select a limit and choose Try a sample image.',
      'Open Format & quality to choose JPEG or WebP. If the same format already fits, Save without recompressing keeps the image quality and any embedded metadata.',
      'Select Compress image. Drag the divider between Original and Result. Zoom to 2× or 4× to inspect fine details, then check the file size before downloading.',
    ],
    'For a 50 KB upload limit, enter 50 and select KB. For multiple photos, expand Process more images as ZIP and choose up to 12 images. A result of 48.6 KB fits because the limit is a ceiling. The tool does not add padding to reach 50 KB.',
    'Compression first keeps the original dimensions. If the limit is too low, choose Resize to fit only if fewer pixels are allowed. The tool keeps the whole image and shows the new dimensions before download. JPEG replaces transparency with white.',
    ['T02', 'T11', 'T04'],
  ),
  tool(
    'T02',
    'resize',
    'image-resizer',
    'Image Resizer',
    'Image Resizer – Resize in Pixels, CM, MM or Inches',
    'Resize photos in pixels, cm, mm or inches. Set JPEG print DPI, choose padding or centre crop and apply a KB limit. Download one photo or a ZIP.',
    [
      'Choose an image or try the sample. Pick a target size, enter dimensions or drag the percentage slider to scale the whole image.',
      'Check the frame preview. Fit with padding keeps the whole photo. Center crop fills the frame and trims its edges. For print, check the DPI before exporting.',
      'Enter any file size limits, then select Resize image. Choose Compare and zoom in to check detail before downloading. Use the ZIP option for several photos.',
    ],
    'An 800 × 600 photo at 50% becomes 400 × 300. For a 35 × 45 mm print at 300 DPI, the result is 413 × 531 pixels. The target sizes are examples. Use the exact requirements on your form.',
    'The linked side rounds to a whole pixel. Unlock the ratio to use padding or a centre crop. Only Stretch changes proportions. Pixel dimensions alone do not determine the file size.',
    ['T03', 'T01', 'T04', 'T11'],
  ),
  tool(
    'T03',
    'crop',
    'image-cropper-rotator',
    'Image Cropper & Rotator',
    'Crop & Rotate Images Online – Custom Angles and Ratios',
    'Crop a photo to a square, portrait or custom frame. Straighten a tilted scan with the rotation slider or turn it 90 degrees, then save a new image.',
    [
      'Choose a photo or try the sample. Drag a frame or choose a ratio. Drag inside the selection to move it and use the handles to resize it.',
      'Use the rotation slider to straighten a scan. Select Trim empty corners for a centred crop. Undo and Redo let you review changes.',
      'Check the pixel dimensions, apply the crop and rotation, then download or resize the result.',
    ],
    'For a 3:4 portrait, frame the face with space above the head, then resize the cropped photo to 300 × 400 pixels. A square crop would cut off more of the portrait.',
    'Trim empty corners centres the selection and can cut off details near the edges. Check the preview first. Choose Free to unlock the aspect ratio or Reset to restore the starting frame.',
    ['T02', 'T01', 'T07'],
  ),
  tool(
    'T04',
    'convert',
    'image-format-converter',
    'Image Format Converter',
    'Image Converter – JPG, PNG, WebP, TIFF and AVIF',
    'Convert HEIC, JPG, PNG, WebP and other images in your browser. Compare file sizes, preview a JPEG background or convert up to 12 images into a ZIP.',
    [
      'Choose an image or try the sample. For JPEG, pick a background colour for transparent areas.',
      'Use Compare file sizes to measure JPEG, PNG and WebP. Select a size to preview that version, or convert directly.',
      'Check the edges and download the result. For a ZIP, choose a separate batch of up to 12 images totalling 36 MB or less.',
    ],
    'For a transparent signature on a form that requires JPG, choose JPEG and a white background. To reuse a transparent logo on different colours, choose PNG.',
    'Changing the filename extension does not convert a file. Only one displayed frame or page is saved. Animated files lose motion and metadata may be removed.',
    ['T01', 'T03', 'T11'],
  ),
  tool(
    'T05',
    'merge',
    'merge-pdf',
    'Merge PDF',
    'Merge PDF – Combine Files in Order',
    'Merge up to 10 PDFs on your device. Choose pages from each file, alternate front and back scans, check the preview and download one PDF.',
    [
      'Choose at least two static PDFs or try the two sample scans. Use the file arrows to set their order.',
      'Open Choose pages & order to enter original page numbers for each PDF, such as 1-3, 5. With two files, you can alternate pages instead of appending them.',
      'Apply the page order, review the thumbnails and use Undo if needed. Select Merge files and download the combined PDF.',
    ],
    'If one scan contains pages 1, 3, 5 and another contains 6, 4, 2, choose Alternate · reverse file 2. The merged pages will read 1, 2, 3, 4, 5, 6.',
    'Bookmarks and metadata may change. Up to 10 static PDFs, 30 MB combined and 300 pages. Standard links are removed. Protected files, signatures and forms are unsupported.',
    ['T08', 'T06', 'T19', 'T07'],
  ),
  tool(
    'T06',
    'split',
    'split-extract-pdf',
    'Split & Extract PDF',
    'Split PDF and Extract Page Ranges',
    'Extract pages, split a PDF every few pages or save each range as a separate PDF. Preview the parts and download one PDF or a ZIP on your device.',
    [
      'Open your PDF or try the seven-page sample. Check the thumbnail order before selecting page numbers.',
      'Enter ranges, choose odd or even pages, or tick thumbnails to set the page list. Leave the range blank for the whole document.',
      'Choose one PDF, one file per page, a fixed number of pages per file or one file per range. Check the output list and download the result.',
    ],
    'For a seven-page scan, choose Every N pages and enter 3 to get pages 1–3, 4–6 and 7. To split by chapter instead, choose One per range and enter 1-2, 3-7.',
    'Positions refer to the current order. Up to 10 static PDFs, 30 MB combined, 300 pages and a 60 MB ZIP. Standard links are removed. Protected files, signatures and forms are unsupported.',
    ['T05', 'T08', 'T20'],
  ),
  tool(
    'T08',
    'organize',
    'pdf-page-organizer',
    'PDF Page Organizer',
    'PDF Page Organizer – Rotate, Reorder or Delete Pages',
    'Select PDF pages by range, thumbnail or odd and even numbers. Move, rotate, duplicate, reverse or keep selected pages and save a new PDF on your device.',
    [
      'Open your PDF or try the sample. Select thumbnails, enter a range such as 2-4, 6 or choose odd or even positions. Invert swaps selected and unselected pages.',
      'Move the group to a new position, rotate it or reverse just the selected positions. Duplicate group inserts copies after the last selected page. Keep only removes all unselected pages.',
      'Check the order and use Undo or Redo to correct changes. Save PDF includes every remaining page, even if only some are selected.',
    ],
    'In the sample, pages 2 to 4 are backwards. Enter 2-4, press Select and choose Reverse selected. The thumbnails should now read 01 through 06.',
    'Removing a page does not securely redact a file. Up to 10 static PDFs, 30 MB combined and 300 pages. Standard links are removed. Protected files, signatures and forms are unsupported.',
    ['T05', 'T06', 'T23', 'T24'],
  ),
  tool(
    'T19',
    'compressPdf',
    'compress-pdf',
    'Compress PDF',
    'Compress PDF – Reduce PDF File Size',
    'Compress PDFs on your device. Shrink scanned pages in mixed documents, keep selectable text, set a KB or MB target and compare before downloading.',
    [
      'Open your PDF or try the sample. Auto checks each page and compresses simple image-only scans. Keep text and graphics skips JPEG conversion entirely.',
      'Choose a KB or MB target if required. Protect scan detail keeps the chosen quality and resolution settings. Turn it off to let the tool try lower settings for a smaller file.',
      'Compress the PDF and compare the file sizes. Check the first converted scan in the preview and review small print in the downloaded copy at full zoom.',
    ],
    'Try the two-page sample with a 200 KB target. Auto leaves the first page selectable and tries JPEG compression on the scanned table on page two.',
    'Flattening converts pages to images and removes searchable text. Size targets are best effort. Up to 10 static PDFs, 30 MB combined and 300 pages. Standard links are removed. Protected files, signatures and forms are unsupported.',
    ['T05', 'T07', 'T20', 'T06'],
  ),
  tool(
    'T20',
    'pdfImages',
    'pdf-to-images',
    'PDF to Images',
    'PDF to Images – JPG, PNG, WebP, TIFF and AVIF',
    'Convert PDF pages to JPG, PNG, TIFF, AVIF or WebP on your device. Set resolution or pixel size, inspect the results and download individual images or a ZIP.',
    [
      'Open a PDF or try the sample. Tick thumbnails, choose odd or even pages, or enter page positions in the order you need.',
      'Choose JPG, PNG, TIFF, AVIF or WebP. Pick a resolution or set the longer edge in pixels. Quality applies to JPG and WebP.',
      'Export and check the image at actual size. Use the arrows to review the rest, then save an individual image or the complete ZIP.',
    ],
    'Enter 3, 1 to make page three the first image and page one the second. The ZIP uses sequential filenames in your export order.',
    'Resolution sets the pixel dimensions, not a print metadata tag. Images are capped at 4,000 px per side and 12 megapixels. Output is limited to 50 MB. Up to 10 static PDFs, 30 MB combined and 300 pages. Protected files, signatures and forms are unsupported.',
    ['T07', 'T01', 'T06'],
  ),
  tool(
    'T21',
    'pdfText',
    'pdf-to-text',
    'PDF to Text',
    'PDF to Text – Extract Selectable Text',
    'Extract selectable text from a PDF or a page range. Download plain text or open it in Text Cleaner. For scanned pages, use PDF OCR.',
    [
      'Choose a document with selectable text.',
      'Limit extraction to a range if needed.',
      'Download the text file and compare the reading order with the original.',
    ],
    'Select 2-4 to skip the cover and extract three pages of a report.',
    'This tool does not perform OCR. Columns and tables may read out of order. Up to 10 static PDFs, 30 MB combined and 300 pages. Standard links are removed. Protected files, signatures and forms are unsupported.',
    ['T25', 'T26', 'T10', 'T06'],
  ),
  tool(
    'T26',
    'pdfWord',
    'pdf-to-word',
    'PDF to Word',
    'PDF to Word Converter – Editable DOCX with Multilingual OCR',
    'Convert PDF pages to an editable Word document in your browser. Choose page ranges and paragraphs or use multilingual OCR for scanned PDFs.',
    [
      'Choose a PDF and check the page order. Leave the range blank for all pages or enter a selection such as 3, 1-2.',
      'Use selectable text for digital files. For scans, choose the printed language and check the page rotation. Choose how lines and page breaks should appear in Word.',
      'Select Convert to Word, download the DOCX and check the text against the original before editing.',
    ],
    'For a bilingual scanned notice, select Hindi + English OCR and enter 2-3 to skip the cover. Keep lines separate for names and addresses.',
    'Review and correct text beside each page. Simple decimal rows can become editable tables. Images and exact layout are omitted. Columns may read out of order. OCR processes all selected pages and can misread small print. Use up to 10 static PDFs, 30 MB combined and 300 pages. Protected files, signatures and forms are unsupported.',
    ['T27', 'T21', 'T25', 'T08'],
  ),
  tool(
    'T30',
    'pdf-cleaner',
    'pdf-cleaner',
    'PDF Cleaner',
    'PDF Cleaner – Remove PDF Links, Metadata & Comments',
    'Inspect and remove PDF hyperlinks, author details, XMP metadata and optional comments on your device. Compare the results and download a clean copy for free.',
    [
      'Choose one PDF. Review the counts and expand Document properties to see the title, author and other fields stored in the file.',
      'Choose which items to remove. Keep annotations if you need highlights or drawings. File attachments and automatic actions are removed during cleanup.',
      'Select Clean PDF, compare the before and after counts, then download and check the copy in your PDF reader.',
    ],
    'Before sharing class notes, remove embedded links and author information. Leave annotations unchecked to keep the highlights you studied.',
    'One unsigned, unencrypted PDF up to 30 MB and 300 pages. Forms and some interactive documents are unsupported. Printed URLs, page text, image metadata and flattened notes may remain. Cleaning is not secure redaction.',
    ['T29', 'T24', 'T19', 'T08'],
  ),
  tool(
    'T29',
    'protect-pdf',
    'protect-pdf',
    'Protect PDF',
    'Protect PDF – Add an Open Password with AES-256',
    'Password protect a PDF on your device. Encrypt a copy with AES-256, verify that it opens with your password and download it without uploading the file.',
    [
      'Choose an unprotected PDF and check the file name and page preview.',
      'Enter the same new password twice. Use a long, unique passphrase and store it somewhere safe.',
      'Select Protect PDF. After verification, download the protected copy and open it in your PDF reader.',
    ],
    'Before sharing a completed form, protect a copy and send its password to the recipient through a separate channel.',
    'One PDF up to 30 MB and 300 pages. Signed, encrypted and scripted files are unsupported. Some links, attachments and complex forms are unsupported. The original stays unchanged. Protection does not stop an authorized reader from copying or sharing the contents.',
    ['T28', 'T30', 'T19', 'T24'],
  ),
  tool(
    'T28',
    'pdf-form',
    'pdf-form-filler',
    'PDF Form Filler',
    'PDF Form Filler – Fill & Save PDF Forms Online',
    'Fill interactive PDF forms on your device. Enter text, tick boxes and select options. Preview answers and download an editable or flattened copy for free.',
    [
      'Choose an interactive PDF. Check the field labels against the preview and move between pages.',
      'Enter your answers and complete required fields. Review existing values before saving.',
      'Choose an editable or flattened copy. Create the filled PDF, check each page and download it.',
    ],
    'Fill in a name and address, choose a district and tick a declaration. Keep an editable copy for corrections. For submission, check which format the recipient accepts.',
    'One AcroForm PDF up to 30 MB, 300 pages and 250 fields. Signed, encrypted, scripted and XFA forms are unsupported. Use PDF Editor for static pages. Flattening removes interactive controls and is not secure redaction.',
    ['T29', 'T24', 'T08', 'T11'],
  ),
  tool(
    'T27',
    'word-pdf',
    'word-to-pdf',
    'Word to PDF',
    'Word to PDF Converter – Preview & Save DOCX as PDF',
    'Convert a Word DOCX file to a searchable PDF on your device. Choose page size and margins, preview each page and download without uploading your document.',
    [
      'Choose a DOCX file or drop it into the converter. For older DOC files, first save a DOCX copy in your editor.',
      'Keep the document size or choose A4 or US Letter. Adjust the margins and select Create PDF.',
      'Review every page for font changes and page breaks. Download the PDF or continue in PDF Page Organizer.',
    ],
    'For a two-page application, choose A4 and check that the signature and closing paragraph fit together before downloading.',
    'One unprotected DOCX up to 12 MB and 50 output pages. Text, basic tables and inline PNG or JPEG images are supported. Complex layouts, lists, headers, footers and floating objects may differ or be omitted. Pages are rendered with device fonts and a searchable text layer.',
    ['T26', 'T08', 'T05', 'T11'],
  ),
  tool(
    'T25',
    'ocr',
    'pdf-ocr',
    'PDF OCR',
    'PDF OCR – Extract Hindi, English and More Languages from Scans',
    'Convert scanned PDF pages into editable text in Hindi, English and other languages in your browser. Review text, save TXT or create a searchable PDF.',
    [
      'Open a static scanned PDF. Use the page previews to check the orientation and rotate sideways pages.',
      'Choose the printed language or Hindi + English. Enter a page range or leave it blank for all pages. Only selected pages are exported unless you choose Keep unselected pages for the searchable PDF.',
      'Compare the text with the scan, correct mistakes and copy or download the result. Open in Text Cleaner for further editing.',
    ],
    'For a bilingual exam notice, choose Hindi + English and enter 2-3. Check names, roll numbers and dates before using the text.',
    'OCR works best on clear printed pages. Handwriting, tables and low contrast can cause errors. The language files load on demand. The optional search layer uses raw recognition, up to 50,000 words. Edits affect the TXT file only. Use up to 300 pages and 30 MB of static PDFs.',
    ['T26', 'T21', 'T08', 'T10'],
  ),
  tool(
    'T24',
    'annotate',
    'pdf-editor',
    'PDF Editor & Annotation',
    'Free PDF Editor – Edit Text, Images & Annotate',
    'Edit PDF text, reflow it across pages, detect tables and fill AcroForms or supported XFA datasets on your device. Includes Hindi and multilingual OCR.',
    [
      'Choose a PDF. A supported interactive form opens in Forms. For other PDFs, select a page to edit, draw, sign or correct OCR text.',
      'Open Reflow, tables & forms. Choose Keep design to edit detected body text across the document. For a table, choose Table and Read pages. Select the OCR language for scans and check the cells.',
      'Review the preview and download your PDF. In Forms, apply your answers first. New fields stay fillable. Use Save PDF for ordinary page edits.',
    ],
    'Highlight a deadline on page 1, then choose page 2 and draw a box around a reference number. Both marks are saved in the same PDF.',
    'Use up to 300 pages and 30 MB. Customize the ribbon in Help. Keep design can reflow a selected block and repeat fixed content on continuation pages. Review reading order, page numbers and merged cells. Replace rebuilds whole pages and drops their artwork. XFA previews support selected dynamic layouts, local formulas and repeating rows. Check simplified previews in an XFA reader. Arbitrary scripts and signed forms are unsupported. Whiteout is not secure redaction. Drawn signatures have no certificate.',
    ['T28', 'T08', 'T23', 'T22'],
  ),
  tool(
    'T23',
    'layout',
    'crop-resize-pdf',
    'PDF Crop, Resize & Margins',
    'Crop PDF, Resize Pages & Add Print Margins',
    'Trim PDF edges in millimetres and fit pages to A4, Letter or a custom paper size. Preview changes and keep selectable text in your browser.',
    [
      'Choose a PDF and enter page numbers or ranges. Leave the field empty to change every page.',
      'Set the crop for each edge. Keep the trimmed size or choose paper, then set the minimum margin. Content is centred without stretching.',
      'Choose Apply & preview. Compare the original and the first selected page, then download the complete PDF.',
    ],
    'To print a scan with a black strip down the left, crop 5 mm from the left, choose A4 and set a 10 mm margin. The opposite edges may have more space to preserve the aspect ratio.',
    'Cropping hides content. It can still be extracted and is unsuitable for redaction. Unselected pages keep their current size. Use up to 300 pages and 30 MB of static PDFs.',
    ['T08', 'T22', 'T06', 'T19'],
  ),
  tool(
    'T22',
    'stamp',
    'pdf-watermark-page-numbers',
    'PDF Watermark & Page Numbers',
    'Add Watermarks and Page Numbers to PDF',
    'Set watermark position, opacity and starting page number. Reorder pages before numbering and save a new PDF on your device.',
    [
      'Choose the document and arrange the pages first.',
      'Set the position and opacity of your watermark. Optionally number pages from a chosen value.',
      'Apply to PDF and check the centre and bottom of each page.',
    ],
    'Use DRAFT on a review copy, or leave the watermark blank to add page numbers alone.',
    'Use English or an Indian script such as Devanagari. The second number is the final label. A watermark cannot hide confidential information. Up to 10 static PDFs, 30 MB combined and 300 pages. Standard links are removed. Protected files, signatures and forms are unsupported.',
    ['T08', 'T05', 'T06'],
  ),
  tool(
    'T07',
    'images-pdf',
    'images-to-pdf',
    'Images to PDF',
    'Images to PDF – Combine JPG, PNG and Photos into One PDF',
    'Combine up to 20 images into one PDF on your device. Rotate photos, preview each sheet and arrange 1, 2, 4, 6 or 9 photos per page for printing.',
    [
      'Add your images. Sort them by name, reverse the order or use the arrows to move one photo. Rotate any sideways scans.',
      'Choose how many photos to put on each page. Pick A4, A5, US Letter or US Legal and set the margins. Auto chooses an orientation for each page.',
      'Use the preview arrows to check every page. Select Create PDF, then download the file or open it in Page Organizer if it fits the size limit.',
    ],
    'To print ten photos on three sheets, choose four images per page. The last sheet holds two photos. Use Fit entire image to keep the edges of each photo visible.',
    'One still frame from each image is converted to JPEG on white. Each input is limited to 12 MB and 12 megapixels. Combined JPEG data must fit within 50 MB. This tool does not recognise text or merge existing PDFs.',
    ['T03', 'T08', 'T05', 'T19'],
  ),
  tool(
    'T09',
    'count',
    'word-character-counter',
    'Word & Character Counter',
    'Word and Character Counter – Count Text Including Spaces',
    'Count words, characters including spaces and Unicode code points without changing your draft. See how joined emoji affect character limits.',
    [
      'Paste or type your draft in the editor.',
      'Counts update as you type. Choose Count only for an immediate check.',
      'Read the Current column and compare it with the limit specified by your form.',
    ],
    'The text “red blue” has two words and eight characters including the space. A joined family emoji can appear as one character while containing several Unicode code points.',
    'Word counts use English segmentation in your browser. A form may measure UTF-16 units or bytes instead of visible characters. Check which measure it specifies.',
    ['T10', 'T11'],
  ),
  tool(
    'T10',
    'text',
    'text-cleaner',
    'Text Cleaner',
    'Text Cleaner – Remove Extra Spaces, Tabs & Blank Lines',
    'Clean pasted text by trimming lines, collapsing repeated spaces and reducing blank lines. Compare counts before and after cleanup and undo changes.',
    [
      'Paste the original text or try the sample.',
      'Select Clean & count to trim each line and collapse runs of spaces and tabs.',
      'Review the paragraphs and before-and-after counts. Copy the text or undo the cleanup before editing further.',
    ],
    '“New   Delhi” becomes “New Delhi”. Three empty lines between two paragraphs become one empty line, so the paragraphs remain separate.',
    'Spacing can be meaningful in source code, poetry or tables. Use Count only if you need to preserve indentation. Editing the cleaned result starts a new undo history.',
    ['T09', 'T17', 'T07'],
  ),
  tool(
    'T17',
    'json',
    'json-formatter-validator',
    'JSON Formatter & Validator',
    'JSON Formatter & Validator – Pretty Print or Minify',
    'Format, validate or minify JSON in your browser. Find syntax errors by line and column, spot duplicate keys and keep large numbers and string escapes intact.',
    [
      'Paste a JSON value, open a UTF-8 file or try the sample.',
      'Choose Validate to check syntax. Use Go to issue to locate a problem in the input. Choose Format for indentation or Minify for a compact copy.',
      'Review any duplicate keys before copying the output or downloading it as a JSON file.',
    ],
    'In {"id":9007199254740993,"active":true,} the final comma causes a syntax error. Remove it and format again. The large ID keeps every digit because the formatter copies number tokens directly.',
    'Validation checks JSON syntax, not an application schema. Repeated keys are allowed by the grammar but can cause data loss in other apps. The input limit is 500 KB and 100 nested levels. Output is limited to 2 million characters.',
    ['T09', 'T10'],
  ),
  tool(
    'T11',
    'check',
    'document-requirement-checker',
    'Document Requirement Checker',
    'Check File Size, Photo Dimensions & Document Format',
    'Check up to 12 images or PDFs against upload rules. Compare file size, format, image dimensions and JPEG DPI, then save a report on your device.',
    [
      'Read the current instructions on your form. Enter your own limits or edit the photo, signature or PDF example to match.',
      'Choose one file or a group of up to 12 files totalling 36 MB or less. The same rules apply to the whole group.',
      'Select a file to review any mismatch. Save the text report before switching tools, then check the corrected file again.',
    ],
    'If a form asks for a JPEG at 300 × 400 pixels under 50 KB, a 45 KB JPEG at 600 × 800 meets the size limit but still needs resizing.',
    'An unknown result needs manual review. For PDFs only the file signature and file size are checked. The tool cannot verify the contents, authenticity or acceptance of a document.',
    ['T02', 'T01', 'T04'],
  ),
  tool(
    'T12',
    'percentage',
    'percentage-calculator',
    'Percentage Calculator',
    'Percentage Calculator – Marks, Discounts & Change',
    'Find a percentage of a number, calculate marks as a percent, compare old and new values or apply a discount. See the calculation and copy the result.',
    [
      'Choose a calculation. For exam marks, select What percent is it?',
      'Enter both numbers, or select Try an example. For a discount, enter the original price first and the discount rate second.',
      'Check the formula beneath the result. Copy the result or reset both fields to start again.',
    ],
    'Scoring 425 out of 500 gives 425 ÷ 500 × 100 = 85%. A change from 80 to 100 is a 25% increase because the difference of 20 is divided by the starting value of 80.',
    'Percentage change uses the signed original value as the denominator. A zero starting value makes this undefined. A negative starting value can reverse the sign. Results are rounded to eight decimal places.',
    ['T15', 'T14', 'T13'],
  ),
  tool(
    'T13',
    'age',
    'age-calculator',
    'Age Calculator',
    'Age Calculator – Age on a Specific Date or Today',
    'Calculate completed years, months and days from a date of birth. Check age on a cut-off date, total elapsed days and the next birthday.',
    [
      'Enter the date of birth.',
      'Choose Today or enter the cut-off date published for your application.',
      'Select Calculate age and read the completed years, months and days.',
    ],
    'Someone born on 15 July 2000 is 24 years old on 14 July 2025 and turns 25 the next day. Using today instead of a cut-off date could change the answer.',
    'If the birth day does not occur in a month, the last day is used. A 29 February birthday falls on 28 February in a non-leap year here. Check the relevant rules before relying on a result for eligibility.',
    ['T14', 'T15'],
  ),
  tool(
    'T14',
    'date-difference',
    'date-difference-calculator',
    'Date Difference Calculator',
    'Days Between Dates – Date Difference Calculator',
    'Count days, full weeks, weekdays and weekend days between two dates. Switch between elapsed time and counting both start and end dates.',
    [
      'Enter the start and end dates. Swap them if the later date comes first.',
      'Select Include end date if the last date also counts.',
      'Calculate days and review the weeks, remaining days and weekday split.',
    ],
    'From 28 February to 1 March 2024 there are two elapsed days because it is a leap year. Counting both dates gives three calendar days.',
    'Monday through Friday count as weekdays. List holidays to exclude them from working days. The count uses calendar dates, so daylight saving changes do not add or subtract a day.',
    ['T13', 'T15'],
  ),
  tool(
    'T15',
    'unit-converter',
    'unit-converter',
    'Universal Unit Converter',
    'Unit Converter – Length, Weight, Temperature & More',
    'Convert 75 units in 12 categories, including inches to centimetres, kg to pounds and Celsius to Fahrenheit. Compare equivalent values as you type.',
    [
      'Choose length, mass, temperature, area, volume, speed, time, data storage, pressure, energy, power or frequency.',
      'Enter a number using a decimal point. Select the input and output units.',
      'Copy the result or compare the other units. Swap units reverses the direction while keeping the input number.',
    ],
    'One inch equals 2.54 cm. For a file limit, 1 MB equals 1,000 KB, while 1 MiB equals 1,024 KiB. Use the same convention as the upload form.',
    'The displayed result is rounded to 12 significant digits. Temperature conversions include an offset, so 0 °C equals 32 °F. Values below absolute zero are rejected.',
    ['T14', 'T12', 'T11'],
  ),
];
export function byId(id: string) {
  return guides.find((g) => g.id === id)!;
}
// Editorial shortcuts shared by the home grid and the site-wide navigation.
export const featuredTools = ['T01', 'T05', 'T13', 'T02', 'T07', 'T19'].map(byId);
export function pageFor(view: string): Page {
  return guides.find((g) => g.view === view) ?? (view === '#tools' ? directory : home);
}
export function viewFor(path: string) {
  return guides.find((g) => g.path === path)?.view ?? (path === directory.path ? '#tools' : '/');
}
export function schema(page: Page) {
  const url = base + page.path;
  const site = { '@id': base + '/#website' };
  const common = {
    '@context': 'https://schema.org',
    name: page.name,
    url,
    description: page.description,
    inLanguage: 'en',
    publisher: {
      '@type': 'Person',
      '@id': base + '/#creator',
      name: 'Vijay Raghuwanshi',
      url: base + '/about/',
    },
    isAccessibleForFree: true,
  };
  if (page.path === '/')
    return {
      ...common,
      ...site,
      '@type': 'WebSite',
      alternateName: ['Sarkari 247', 'sarkari247.com'],
    };
  const guide = guides.find((g) => g.path === page.path);
  const category = categories.find((c) => c.path === page.path);
  const route = paths.find((p) => p.path === page.path);
  const items = [
    home,
    ...(guide || category ? [directory] : []),
    ...(guide ? [categoryFor(guide.id)] : []),
    ...(route ? [{ path: '/workflows/', name: 'Workflows' }] : []),
    page,
  ];
  const breadcrumb = {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: base + item.path,
    })),
  };
  const entries =
    category?.ids.map(byId) ??
    (page.path === directory.path ? guides : page.path === '/workflows/' ? paths : undefined);
  return {
    ...common,
    '@id': url + '#page',
    '@type': entries ? 'CollectionPage' : page.path === '/about/' ? 'AboutPage' : 'WebPage',
    isPartOf: site,
    breadcrumb,
    ...(guide
      ? {
          relatedLink: [
            base + routeFor(guide.id).path,
            ...guide.related.map((id) => base + byId(id).path),
          ],
          hasPart: {
            '@type': 'HowTo',
            name: 'How to use ' + guide.name,
            description: guide.description,
            step: guide.steps.map((text, i) => ({ '@type': 'HowToStep', position: i + 1, text })),
          },
        }
      : {}),
    ...(route ? { relatedLink: route.ids.map((id) => base + byId(id).path) } : {}),
    ...(entries
      ? {
          mainEntity: {
            '@type': 'ItemList',
            numberOfItems: entries.length,
            itemListOrder: 'https://schema.org/ItemListUnordered',
            itemListElement: entries.map((item, i) => ({
              '@type': 'ListItem',
              name: item.name,
              url: base + item.path,
              position: i + 1,
            })),
          },
        }
      : {}),
  };
}
