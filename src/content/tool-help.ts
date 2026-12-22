// A common decision or recovery step for each live tool.
export const toolHelp: Record<string, [string, string]> = {
  T01: [
    'What if my photo still exceeds the KB limit?',
    'If fewer pixels are allowed, choose Resize to fit. The tool compares different sizes against the original when possible. Zoom in to check small text. For fixed dimensions, try another allowed format or a higher size limit. A very small file may lose detail.',
  ],
  T02: [
    'Why does changing the width also change the height?',
    'The aspect ratio lock keeps the original proportions. To turn a square into a 300 × 400 portrait, choose the Photo preset. Check the padding in the preview or select Center crop to trim the sides. Stretch changes the shape of the subject.',
  ],
  T03: [
    'How can I straighten a scan without losing a corner?',
    'Adjust the rotation in 0.1° steps with the arrow keys on the slider. Trim empty corners removes the blank triangles by cropping inward. If a stamp gets cut off, choose Undo, then move the frame or use a smaller angle.',
  ],
  T04: [
    'Why did my transparent background turn white?',
    'JPEG replaces transparency with a solid colour. Preview a preset or pick a custom background. For a transparent logo or signature, choose PNG for lossless output or compare it with WebP.',
  ],
  T05: [
    'What happens if my two scans have different page counts?',
    'Alternating starts with the first file and adds a page from each file in turn. Extra pages from the longer file go at the end. Review the previews for missing sides before downloading.',
  ],
  T06: [
    'How do I remove a cover page from a 12-page file?',
    'Enter 2-12 and choose One PDF. You will get the other eleven pages in one file. To save them in smaller groups, choose Every N pages and set the group size.',
  ],
  T07: [
    'Why are there white borders around my photo?',
    'Fit entire image keeps the full photo visible, so some space may be left over. Fill and crop edges trims the photo to fill its area. Multi-image layouts keep a 4 mm gap between photos even with margins set to None.',
  ],
  T08: [
    'How do I fix a scan that starts with the last page?',
    'Use Reverse order for the entire scan. If only part of the document is backwards, select that range and use Reverse selected. For upside-down scans, select the affected pages and choose Rotate 180°.',
  ],
  T09: [
    'Why is my character count different from the form?',
    'A joined emoji can look like one symbol but contain several Unicode characters. A form might also count new lines or use a byte limit. Compare the counters with a short sample before shortening your draft.',
  ],
  T10: [
    'Can I clean text copied from a two-column PDF?',
    'Check the reading order first. Extra space can be cleaned automatically, but two columns may have been copied as alternating lines. Copy one column at a time if the sentences are mixed.',
  ],
  T11: [
    'Why can a file pass the size check and still fail an upload?',
    'The receiving site can also check pixel dimensions, format or the contents of the document. Compare each requirement individually and check the exact file you intend to upload.',
  ],
  T12: [
    'How is a percentage point different from a percentage change?',
    'A score rising from 60% to 75% gains 15 percentage points. Relative to the original score, that is a 25% increase because 15 divided by 60 equals 0.25.',
  ],
  T13: [
    'Which date should I use for an age cut-off?',
    'Use the date specified in the notice even if you apply earlier. Someone born on 10 June 2005 is 19 on 9 June 2025 and turns 20 the next day. Check the notice for any special rules.',
  ],
  T14: [
    'Does the calculation include both dates?',
    'Monday to Friday spans four elapsed days. Include both dates to count five calendar days. For a working-day total, enter local holidays under Exclude holidays. The calculator ignores duplicate dates and weekends.',
  ],
  T15: [
    'Why do MB and MiB give different answers?',
    'One MB means 1,000,000 bytes. One MiB means 1,048,576 bytes. For a strict upload limit compare the original byte count with the unit used by the receiving service.',
  ],
  T17: [
    'Can valid JSON still contain a mistake?',
    'Yes. A repeated key can change which value another program reads. Check duplicate key warnings and verify that the names and value types match what the receiving application expects.',
  ],
  T19: [
    'Why is my compressed PDF larger?',
    'A text page can take less space than a picture of the same page. Auto keeps text pages and tries JPEG on simple scans. An unchanged single PDF is kept if compression would make it bigger. Combining files or editing pages can still increase the size.',
  ],
  T20: [
    'Should I use JPG, PNG or WebP for a PDF page?',
    'Choose PNG for sharp text and diagrams, JPG for photos or WebP for web use where supported. Higher resolution can make text clearer but cannot recover detail missing from a scan.',
  ],
  T21: [
    'Why is the extracted text empty or incomplete?',
    'A scanned page can look like ordinary text but contain only an image. Try PDF OCR on the missing pages. If one document mixes scans and digital text, compare the result with each original page.',
  ],
  T22: [
    'Can I add page numbers without a watermark?',
    'Leave the watermark field empty and keep Number pages selected. Check the page order before exporting. Set the first page number to 1 or choose a higher starting value to continue an earlier document.',
  ],
  T23: [
    'How can I print different page sizes on A4?',
    'Choose A4, match the orientation of each page and set a minimum margin. The content is scaled proportionally, so two edges may have more whitespace. Check the comparison before printing.',
  ],
  T24: [
    'Can I change a word already in the PDF?',
    'For a digital PDF, choose Edit text & images. For a scan, choose Edit OCR text. If words are missing, select the language and choose Recognize text. Select a word, type its replacement, choose Apply and check the preview before Done. OCR corrections turn the edited page into a searchable image.',
  ],
  T25: [
    'How do I improve Hindi OCR results?',
    'Rotate sideways pages before recognition. Choose Hindi for Devanagari-only pages and Hindi + English for mixed text. Compare vowel marks, names and reference numbers with the scan before downloading.',
  ],
  T26: [
    'Will the Word document look exactly like the PDF?',
    'The DOCX contains editable text. Use paragraphs for prose or keep lines for lists and addresses. Word may wrap text onto additional pages. Images, table grids, signatures and original fonts are not reproduced. Check columns, spelling and numbers before sharing.',
  ],
  T30: [
    'Why can a URL still look clickable after cleaning?',
    'The cleaner removes link annotations. Printed addresses remain part of the page, and some readers automatically detect them as links. The report checks what is stored inside the PDF. Cleaning is not redaction.',
  ],
  T29: [
    'What happens if I forget the PDF password?',
    'Sarkari247 does not keep your password. Keep the original in a safe place and save the password in your password manager. Send the password separately from the PDF. Anyone with the password can open and copy the contents.',
  ],
  T28: [
    'Why does my PDF have no fields?',
    'A printed line or a box on a scanned page may be part of the page image. Open a static form in PDF Editor to place text manually. For interactive forms, save an editable copy to revise later or a flattened copy to keep the answers on the page.',
  ],
  T27: [
    'How can I keep my Word pages close to the original?',
    'Start with the document page size and margins. Review the preview for line wrapping, Hindi characters and table rows. Device fonts can change where lines break. Use a manual page break in Word if a heading must start on a new page.',
  ],
};
