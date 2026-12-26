# PDF and converter audit follow-up

Numbers refer to the original observations. Testing used generated documents and local fixtures.

- **1, 2, 5, 14, 21** Studio has a separate, selectable text view with Ctrl+F, a 60-second extraction deadline, retry and a narrow-screen default. It reads up to four opened or saved snapshots. Save first to include edits. Ctrl+J stays with the browser. Startup reports the part being loaded. The built-in Edit menu, sidebar defaults and Scan & OCR page label still need engine work.
- **3, 6** Word review supports corrections alongside page images, two OCR scales and simple two-decimal-column tables. Brave returned 8.7, 12.1 and 15.5 in a Field notes run, but other numbers differed. Check both columns. Exact layout and complex tables are not preserved. Compression now warns near the action.
- **4, 8, 12** Tested both search surfaces for PDF Studio, the zero-total message and JSON comma selection.
- **7, 11** The Field notes DOCX round trip retained its blank second page.
- **9, 18** Both tools now export TIFF and AVIF. PDF images use source page numbers. PNG, JPG and TIFF support print density presets. Checked the 180 DPI PNG metadata. Firefox uses ZIP for AVIF.
- **10** Hindi watermarks are drawn as transparent images. The controls explain the final label and show an output comparison. Check glyphs before distribution.
- **13** Searchable output can keep unselected pages. Word overlap filtering retained one Field notes title in a two-page test. Mixed scans and logos still need review. Text corrections affect TXT.
- **15** The print frame uses a fixed stylesheet. Synthetic Chromium tests produced two pages on A4 and Letter and one page on A4 for one sheet. Verify the full Studio print dialog and rotated sheets manually.
- **16, 17, 20** The reader can export highlights for horizontal text in static PDFs. Partial selection alignment is approximate. Read aloud requires local voices. Native Comments, sidebar close behavior and command palette overlap remain separate engine issues.
- **19** The project HEIC fixture opened in Firefox. The exact FileSamples file and slow connection remain unverified. A decoder timeout offers retry.
- **22** A simulated HTML report save event preserved the extension in Brave. The complete SF.gov checker workflow remains unverified.
