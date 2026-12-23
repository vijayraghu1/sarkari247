# Static PDF workspace

PDF Cleaner inspects the source directly in a separate browser worker before other tools can discard links. It removes link annotations and document properties by default. Bookmarks and annotations have independent controls. Attached files, automatic actions and unsupported media are discarded during cleanup. Only reachable objects from the edited catalog and retained document information are written. The worker reopens the result and checks the page count and selected categories before offering a download. Original content streams, including searchable text, are not rasterized.

The report counts PDF entries. Metadata includes file identifiers, thumbnails and XMP. Comment counts include highlights, drawings and popups. Retained annotations may contain author details. Printed URLs can be detected by readers. Embedded image metadata, visible content and hidden text can remain. Cleaning is unsuitable for redaction or certifying a file as safe. Signed, encrypted and interactive forms are outside the supported input set.

In PDF Page Organizer, ranges, odd/even shortcuts and Shift-click use current thumbnail positions. The selection targets edits, while Save PDF exports the whole remaining list. Reverse selected swaps the selected slots without moving intervening pages. Duplicate group inserts independent copies after the last selected slot. Keep only removes the other pages. The workspace retains up to 15 page edits. A new edit clears redo, and adding documents or clearing the workspace resets both stacks. The six-page sample has positions 2–4 reversed for testing.

The first sequence covers all four PDF tools in the launch blueprint plus scan compression, page images, selectable text and stamping. Operations share a file list and an ordered list of page references. Rotation, removal, duplication and reversing belong in the organizer. A mode switch reuses those edits. Use Continue with this PDF to replace the current workspace with a verified export after confirmation. Original files on disk stay untouched.

## Input and output boundaries

PDF to Images uses output order for filenames and current page positions for selection. Resolution sets raster dimensions using PDF points, without changing image metadata. The custom edge is measured after rotation. Each image is capped at 4,000 pixels per side and 12 MP. The ZIP and total encoded image data are limited to 50 MB. The gallery reuses exported blobs, keeps one preview URL active and revokes it on navigation or edits.

- Up to 10 sources, 30 MB total and 300 pages. A dedicated worker checks each input independently. For standard URI and internal navigation links or document-level attachments, it copies only page objects into a fresh PDF and checks the result before use. The file list identifies these copies. Encryption, other annotations, forms, other actions, signatures, embedded files still reachable from pages and oversized images block import. A time limit and cancellation stop the editing worker. This is a compatibility filter, not a general PDF sanitizer.
- Page copying preserves original page resources. The worker reopens saved PDFs and checks their page counts. Document outlines, tagging, accessibility semantics and metadata may change. Deleting, stamping or cropping content must never be marketed as redaction.
- PDF.js renders static canvases and extracts text only on request. The viewer, scripting and annotation layers are unused. Some fonts, unusual codecs and complex layouts may render incorrectly. Compare with the original before sharing.
- Compress PDF checks operators per page in Auto. It considers only simple image pages for JPEG conversion. Text, OCR, vector and unfamiliar pages are copied as PDF pages. Keep skips conversion, while Flatten can lose all searchable text. A changed document is compared with its rebuilt copy. For a single unchanged input, the smaller of the input and rebuilt copy is the baseline. The default protects the selected settings, subject to a 2,400 px side cap. With protection off and a size target set, up to five measured encodes search for higher detail within the limit. Targets use decimal KB and MB and are best effort.
- ZIP exports use fflate. Text transfer to Text Cleaner is available up to its 100,000 UTF-16 unit limit. Full TXT downloads are capped at three million units. Images to PDF has its own input limits. Only results within the editor size budget can be passed on directly.

## Crop, resize and margins

Only selected pages change. Crop distances follow the visible edges after rotation. Fit adds the requested margins around the trimmed area. Fixed paper sizes center the content with proportional scaling and at least the requested margin. The comparison shows the first selected page before and after export. Clipping keeps original text and graphics in the file, so cropped material can be recovered. Never use this tool to remove sensitive information.

## PDF Editor & Annotation

Opening a PDF switches to a full-window reader. Use the page picker, arrows, Page Up / Page Down in the document viewport or the thumbnail list to navigate. Fit width and Fit page respond to viewport changes. Pan moves a zoomed page. The canvas supports arrow keys, Enter and Escape. Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z undo and redo marks when the reader has focus. Mobile layouts collapse the thumbnails and use an icon toolbar.

Marks belong to individual page entries. Each stores normalized coordinates and the rotation at drawing time. Manage marks can duplicate a mark or apply underline and strikethrough to text. With the canvas focused, Ctrl/Cmd+D duplicates the selection, F2 edits a text mark and Delete removes a mark. A freehand signature has no certificate or identity verification. Marks do not erase underlying data.

Edit text & images opens a local PDFium worker on a single validated page. Double-click a top-level text object or select an object and edit its properties. For standard English edits the editor defaults to the PDF font and checks text after saving. If a subset lacks characters, choose a standard font. Ctrl/Cmd+F finds text on the current page. Replace changes the first match in the selected block. Replace all handles up to 50 matching blocks as one undo step. Grouped objects and scans may have no selectable words. Use + Text and click the page for multiline insertion. Apply rebuilds the page and renders a preview. Done keeps the revision in the workspace. Cancel discards the dialog session. Restore original page resets the content beneath marks. Revisions are limited to 30 MB total. Resources may survive deletion, so this is unsuitable for redaction.

For a single line, choose Add text and click the page. Enter finishes typing and Escape cancels. Drag the selected text or its corners, use the font and point size controls, or double-click to type again. The browser uses local equivalents for the standard PDF fonts in the preview.

Multilingual edits use browser text shaping with 12 bundled Noto script fonts and device fallbacks. The PDF carries each shaped line as a Type 3 font with a high-resolution mask and a Unicode map. This preserves joins and permits search and reopening in the editor. The original source font may differ, very high zoom can show pixels and selection within a line is approximate. Verify mixed-direction text in the target viewer. Notes accept 120 UTF-16 units. Page content edits accept 4,000 units across up to 50 lines with 250 per line.

Add paragraph wraps new text by default. For existing text, select a first line and enable Auto reflow. Review the highlighted lines before joining them, especially on multi-column pages. Adjust width, alignment and line spacing before applying. Page bounds and text overlaps are estimated using browser metrics. Review the output for embedded font differences. These controls operate on the current page. Whiteout covers content visually and leaves the underlying text accessible.

### Document editor

Reflow, tables & forms works on a copy of the current pages including edits and marks. Reflow accepts up to 60,000 characters. Read pages extracts selectable text. Join soft line breaks preserves empty paragraphs. Insert adds pages after the chosen first page. Start on page requires free space on an unrotated page. Overflow goes onto new pages before the next original page. Replace rebuilds an entire range and drops the original layout, including artwork. Updating the most recent layout uses the original snapshot to let the section grow or shrink. Check page count and preview before downloading. Continue editing commits a static copy and resets page history.

Keep design checks the whole document by default. Set First page and Last page to limit body edits to one section. It groups aligned lines, joins adjacent same-style text fragments and can reflow text on simple filled panels. Review detected text, columns and reading order. Original line positions and compatible fonts are reused. Complex columns, rotated text, scans, overlapping artwork and embedded fonts can limit editing. Shorter text leaves room on the page. Extra text continues on copies of the last detected body page before any appendix. Copies repeat all fixed artwork, notes and headers. Simple margin labels matching the physical page number can update throughout the file, including “Page 1 of 3”. Check the page numbers, fonts and page breaks. Uncheck the continuation design option for plain overflow pages.

Table detects ruled grids, including horizontal and vertical spans, multiline values and empty cells. It estimates columns for aligned borderless text. For scanned pages choose the OCR language before Read pages. Select a detected table or combine compatible tables across pages. Check merged cells, irregular grids, header rows and OCR values manually. You can also paste tab-separated spreadsheet data. Move, add and delete rows and columns, sort on the selected column, edit cell values, choose relative column widths and alignment. Merge right and Merge down expand into empty neighbours. Split cell restores separate cells. A vertical merge keeps its rows together when paginated. The header group can repeat. The grid supports up to 200 rows and 12 columns.

Standard AcroForms open separately inside the editor. The form reader checks field names and matches the field tree with page widgets. Fill visible text, multiline, checkbox, radio and single-choice controls. Apply answers validates required fields. Add fields to unrotated pages by clicking the preview or entering coordinates in points. Download the interactive PDF directly. Existing forms can receive new pages but cannot have pages replaced. Scripted actions, signatures and unsupported field types stay blocked. The static tools keep their existing restrictions.

The editor supports UTF-8 XFA datasets in packet arrays and single streams, including compatible hybrid AcroForms. The answer panel recalculates supported field expressions locally, checks validation and updates conditional visibility. A document worker lays out compatible dynamic pages. The preview displays text, supported geometry and live answers. Click or focus a preview value to reach its input. Unsupported layouts use an explicitly labelled approximate or simplified preview. Images, complex styling, and pagination may differ from the original reader. Check the saved file and totals in an XFA-capable reader.

The formula interpreter supports a bounded subset of FormCalc and JavaScript expressions, including local variables, terminal if/else blocks, numeric conversions, decimal formatting, comparisons, Round, Sum, Avg, Min, Max, Count and repeated row totals. It can fill missing calculated values in simple named data groups. Add or remove the last row in supported flat repeating subforms with explicit occurrence limits. Apply answers after changing the row count. Hybrid forms keep their original widget structure. Circular dependencies, ambiguous references and invalid results block saving. General JavaScript execution, browser APIs, remote calls and arbitrary event handlers are unsupported. The original template and scripts remain in the download. The separate form filler remains AcroForm-only.

Select & move exposes corner handles for all marks and edge handles for boxes, ellipses and highlights. Use + and - to scale the selected mark. Ctrl or Cmd with the wheel or +/- zooms the document viewport. Two-finger zoom cancels unfinished pen strokes.

Edit OCR text reads aligned text areas on the current page. Choose the printed language and run Recognize text if needed. Apply fits the correction to the original area and samples the background. Done rasterizes the edited page and builds a new Unicode search layer. Review the appearance and extracted text before sharing. For digital pages use Edit text & images to keep vectors.

Use Save PDF and Continue with this PDF to send an edited copy to other modes. Until then marks are editor drafts. Undo and redo apply to the current page. Leaving a page clears its redo stack. Limit each page to 200 marks and the document to 30,000 points.

## PDF OCR

Use PDF OCR for printed scans and PDF to Text for selectable text. Tesseract runs in a separate worker. Initial gzip sizes are about 1.47 MB for the engine, 2.96 MB for English and 1.40 MB for Hindi, in addition to PDF rendering. These two languages are included in the optional offline document pack. PDF Editor, PDF OCR and PDF to Word also share 117 extra language and script models. Recognition downloads the chosen model from the site on first use. The site's connect-src policy stays unchanged.

Production builds verify the extra data against pinned Git blob IDs and package each model separately. The build cache lives in `.cache/models/`. With `S247_LOCAL_PREVIEW=1` a local preview packages only cached extras. Use the full build in CI and for releases. Run the development server and select French once to cache the model used by the browser regression test.

The renderer passes grayscale pixels from one page at a time (long edge up to 2800 pixels). Each worker request times out after two minutes. Cancellation terminates the worker. The transcript follows the requested order. Pages with no text or mean confidence below 70 are flagged for review. This score is a heuristic. Corrections update both the UTF-8 text download and the Text Cleaner handoff. For low-memory devices use small page ranges. Desktop viewport tests do not establish physical phone memory limits.

## Editor ribbon

Home, Comment, Edit, Fill & Sign, Page, Protect, Tools and Help are available in the local editor. Settings can hide individual ribbon commands for the current session. The chevron collapses the ribbon, and focus mode hides the rest of the controls until Show tools or Escape. A hidden mark still exports.

Page selection uses one-based ranges. Insert pages appends another document after the current one. Page operations change the working copy. Mark history belongs to individual pages. Download a copy before removing pages or transferring to a different tool. Link, attachment, header and footer, and unsigned signature field commands download a separate file. Drawn signatures do not authenticate a signer. Never rely on whiteout for private data. Export redacted creates a new image-only PDF from the visible pages and discards searchable text. Check the result before sharing.

Keep design supports a selected block on rotated, cropped pages. Blank XFA packets can populate plain named subforms, defaults and initial repetitions. The layout preview can wrap isolated templates in a temporary local PDF for rendering. The field interpreter accepts bounded loops, declarations, branches and arithmetic on scalar values. It does not execute arbitrary JavaScript. Where template binding, scripts or appearance are ambiguous, use the original document in a compatible XFA reader.

Undo pages restores up to 15 rotations or deletions in the current document. Password operates on an edited copy and checks that the new password opens it before download. Request signature prepares an unsigned field and lets the user download or share the file. It does not send a request automatically, track responses or provide certificate services.

## Regression checks

Run npm run verify and both browser suites. The fixtures cover malformed files, encrypted input, external annotations, forms, attachments, signature markers, ranges and duplicate-page independence. Browser tests download and reopen synthetic files, inspect order and rotation, re-read a watermark, check ZIP entries, JPG and PNG, and exercise the mobile layout. Desktop viewports do not establish low-memory phone or Safari support.

## Follow-up sequence

1. Evaluate multi-page print layouts with mixed orientations and independent pixel checks.
2. Measure OCR memory on low-end phones and evaluate searchable PDF export.
3. Form filling with a separate document compatibility review. Keep visual signatures distinct from certificate signing.
4. Password protection and opening with a supplied password. Require independent compatibility and encryption checks.
5. Evaluate office conversion, comparison, metadata removal and repair on representative documents. Only offer conversions with a verified output and clearly stated limitations.
