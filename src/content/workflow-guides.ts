import { paths } from './choices';
import type { Page } from './search';

type Lesson = {
  description: string;
  example: string;
  steps: [heading: string, instruction: string, ...tools: string[]][];
  check: string;
};

// These explanations are built into the reading pages only.
const lessons: Record<(typeof paths)[number]['slug'], Lesson> = {
  'photo-size-and-format': {
    description:
      'Prepare a 300 × 400 pixel JPEG under 50 KB. See when to crop, resize or compress and how to check the final download against a form.',
    example:
      'Suppose a form asks for a 300 × 400 JPEG under 50 KB. A 45 KB photo measuring 600 × 800 passes the size check but fails the dimension check. The sample limits here are illustrative. Use the figures on your own form.',
    steps: [
      [
        'Check three requirements separately',
        'Write down the file type, width × height and allowed file size. A PNG renamed with a .jpg extension still contains PNG data. If the form needs JPEG, choose JPEG when exporting. For an image with transparency, inspect the background colour.',
        'T11',
        'T04',
      ],
      [
        'Decide whether you need a crop',
        'Divide width by height. Both 600 ÷ 800 and 300 ÷ 400 give 0.75, so the example needs no crop. For a square 800 × 800 photo, a 600 × 800 crop removes 200 pixels of width. Move the crop to keep the subject in view. Use padding only if the destination permits borders.',
        'T03',
      ],
      [
        'Set dimensions before reducing quality',
        'Enter 300 for width and 400 for height. Set the maximum size at the same time if possible. This avoids repeatedly saving the same JPEG. If the dimensions already match and only the file size fails, go straight to compression.',
        'T02',
        'T01',
      ],
      [
        'Check the downloaded copy',
        'For a strict limit below 50 KB, try a cap of 49 KB. In decimal units, 49 KB means 49,000 bytes. A limit of 50 KiB means 51,200 bytes. If there is also a minimum, check it separately.',
        'T15',
        'T11',
      ],
    ],
    check:
      'Open the downloaded file and zoom in. Check that fine details and edges still look clear. If the result looks blurred, start from the original photo and try a less aggressive setting inside the allowed range.',
  },
  'searchable-pdf': {
    description:
      'Choose between PDF text extraction, OCR and Word conversion. Test a Hindi or English scan, check recognition errors and keep the output searchable.',
    example:
      'A report has a selectable cover and four photographed pages. Copying the title works, but searching for a word on page 3 fails. Test a body page before deciding how to process the whole file.',
    steps: [
      [
        'Try selecting one complete sentence',
        'Copy a sentence from a body page. If the pasted words look right, extract that page as text. If the entire page behaves like an image or the copied characters are unreadable, try OCR on that page.',
        'T21',
        'T25',
      ],
      [
        'Run a small recognition test',
        'Rotate the page upright. Choose Hindi, English or both to match the print. Start with page 3. Compare the recognised text with a close-up of the original. Look for a missing digit, a misplaced vowel mark or a zero read as the letter O.',
        'T08',
        'T20',
        'T25',
      ],
      [
        'Choose the copy you actually need',
        'Save TXT for corrected plain text. For a copy that still looks like the scan, save a searchable PDF. Its search layer uses the original OCR results, so corrections made in the text box only affect TXT. Choose Word for editable paragraphs and review the reading order of columns.',
        'T25',
        'T26',
      ],
      [
        'Keep the text layer when reducing file size',
        'If you need a smaller PDF, use Keep text and graphics. Converting each page back into a picture can remove the searchable layer. Save separately so you can compare both versions.',
        'T19',
      ],
    ],
    check:
      'Open the final download in a PDF reader. Search for one distinctive word from each section and copy a line into a text editor. Finding only the cover title is insufficient for a mixed document.',
  },
  'combine-documents': {
    description:
      'Combine a DOCX letter, selected PDF pages and phone photos into one ordered PDF. Check the expected page count, margins and numbering before sending.',
    example:
      'You need one page from a letter, pages 2–4 of a certificate file and two photos. The expected count is 1 + 3 + 2 = 6 pages. Keep this count beside you as you work.',
    steps: [
      [
        'Prepare the letter and the photos',
        'Export the letter as PDF and check where the closing lines land. Turn the two photos into a separate PDF, front before back. Choose Fit entire image for documents with seals near the corners. Download each result before changing tools.',
        'T27',
        'T07',
      ],
      [
        'Extract only the required pages',
        'Enter 2-4 and save one extract. PDF page numbers start at the first physical page, even when a printed booklet starts counting after its cover. Check the first and last thumbnails before saving.',
        'T06',
      ],
      [
        'Combine and check the sequence',
        'Add the letter, extract and photo PDF in that order. The letter should occupy page 1, the certificate pages 2–4 and the photos pages 5–6. Move a misplaced page or rotate a sideways scan in the organizer.',
        'T05',
        'T08',
      ],
      [
        'Apply paper size and numbering last',
        'Leave mixed page sizes alone unless the recipient requires one format. If you need A4, preview the smallest text after fitting. Apply page numbers only once the order is final. Leave room for the footer.',
        'T23',
        'T22',
      ],
    ],
    check:
      'Reopen the six-page file. Check the first and last page, each change of document and the footer. Keep digitally signed originals separately. The static PDF workflow cannot preserve a cryptographic signature.',
  },
  'complete-pdf-form': {
    description:
      'Decide between filling interactive PDF fields and writing on a flat page. Check editable and flattened copies, visual signatures and optional passwords.',
    example:
      'Two forms can look identical. One contains interactive fields and a choice list. The other is a photograph of a blank form. The first can store field values. On the second, answers need to be placed on the page.',
    steps: [
      [
        'Check for interactive fields',
        'Open the form in PDF Form Filler. If it lists the fields, enter the answers there and check required choices. Keep an editable copy if a reviewer needs to change the answers. XFA forms and already signed documents need a compatible workflow from the issuer.',
        'T28',
      ],
      [
        'Place notes on a static page',
        'On a flat PDF, type an English note and place it on the line. Choose Select & move to drag it into place. Use arrow keys for small corrections. For marks that overlap, select one in Manage marks first. A drawn signature is only a visual mark.',
        'T24',
      ],
      [
        'Choose what the recipient can edit',
        'To retain form controls, save an editable copy. To fix answers onto the page, save a flattened copy and inspect every page before adding annotations. Neither flattening nor covering text with a rectangle securely removes private information.',
        'T28',
        'T24',
      ],
      [
        'Inspect the copy before sharing',
        'For a flattened, unsigned PDF, use PDF Cleaner to check links, attachments and document properties. Remove unnecessary author details and review the result. Keep visible notes if they belong on the final copy. Printed addresses remain on the page.',
        'T30',
      ],
      [
        'Check delivery rules before adding a password',
        'Some destinations reject protected PDFs. If the recipient accepts them, protect a copy after finishing edits, keep the password separately and send it through a different channel. Keep the original in a safe location.',
        'T29',
      ],
    ],
    check:
      'Close the editor and open the exact file you intend to send in another reader. Check long answers, selected boxes and the last page. For a protected file, confirm it asks for the password and opens with the one you saved.',
  },
  'check-application-numbers': {
    description:
      'Work through an age cut-off, inclusive date range and marks percentage with reproducible examples. Identify which rule changes each result.',
    example:
      'A form asks for age on 14 July 2025, the length of an activity from 1 to 7 July, and a score out of 90. Each field uses a different rule. Keep the original date and score values until the final check.',
    steps: [
      [
        'Use the stated comparison date',
        'For a person born on 15 July 2000, subtracting the two years gives 25. Their birthday has not occurred by 14 July 2025, so the completed age is 24. Change only the comparison date to 15 July and the result becomes 25.',
        'T13',
      ],
      [
        'Decide whether both dates count',
        'From 1 July to 7 July, six days elapse. If the activity includes both dates, there are seven calendar dates. For a working-day count, check the weekday convention and enter excluded holidays.',
        'T14',
      ],
      [
        'Choose the denominator before calculating',
        'A score of 72 out of 90 gives 72 ÷ 90 × 100 = 80%. A rise from 72 to 90 gives 18 ÷ 72 × 100 = 25%. For a score, divide by the possible marks. For a change, divide by the starting value.',
        'T12',
      ],
    ],
    check:
      'Compare the date format, rounding rule and denominator with the original instructions. If a form asks for completed years, avoid rounding up an age with months left over. The receiving organisation decides eligibility.',
  },
  'text-limits': {
    description:
      'Check words, spaces, Unicode and line breaks before submitting a form. Distinguish plain text cleanup from JSON formatting with small examples.',
    example:
      'The phrase “red blue” contains two words and eight characters including its space. A second space adds a character without adding a word. If an answer fits a word limit but fails a character limit, check whitespace first.',
    steps: [
      [
        'Count the unchanged draft',
        'Copy the original somewhere safe. Paste it into the counter and compare the requested measure with the displayed counts. A joined emoji may look like one character even though it contains several Unicode code points.',
        'T09',
      ],
      [
        'Remove only accidental spacing',
        'For ordinary prose copied from a PDF, clean repeated spaces and review blank lines. Compare paragraphs with the original before copying the result. Preserve indentation in code, poetry and aligned columns.',
        'T10',
        'T09',
      ],
      [
        'Handle JSON separately',
        'For a field expecting JSON, validate the original first. In {"city":"New York"}, the space in the city name belongs to the value. Minifying JSON removes formatting around values while keeping spaces inside quoted strings. Check duplicate keys and any reported error location before using the output.',
        'T17',
      ],
    ],
    check:
      'Paste the final result into the destination and compare its own counter. If it differs, check for a trailing line break or a byte-based limit. Avoid cutting through a combined character or truncating structured data.',
  },
};
export const walkthroughs = paths.map(({ name, slug, path }) => {
  const lesson = lessons[slug];
  const page: Page = { path, name, title: name, description: lesson.description };
  return { page, slug, lesson };
});
