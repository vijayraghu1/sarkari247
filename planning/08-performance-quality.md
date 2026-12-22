# 08 · Performance, accessibility and correctness

[Blueprint](11-master-blueprint.md) · Engineering targets · No measurements yet

## 1. Budgets

| Metric | Internal aim | Measurement rule |
|---|---|---|
| Home transfer on cold navigation | HTML 40 KB, CSS 30 KB, JS 75 KB, fonts 60 KB, graphics 90 KB. Total ≤300 KB | Count compressed response bodies through initial idle, including preload, icons, indexes and requests initiated by page load. Include other assets in total. |
| Simple tool | ≤30 KB extra compressed JS over shared shell | Compare per-route manifests. List every shared dependency. Keep tool engines off unrelated pages. |
| Heavy tools | Zero PDF or image engine requests on home and unrelated routes | Report engine transfer, parse, worker startup and first-result time separately. Load on deliberate use. Establish per-engine caps after the pilot. |
| LCP / INP / CLS | ≤1.5 s / ≤150 ms / ≤0.05 | Aspirational field p75 by device class, split home, simple tools and heavy tools where data suffices. |
| Lab checks | Median Lighthouse performance ≥95 on home and representative tool entry pages | Five cold runs under one recorded mobile profile. Retain all runs. Investigate a repeatable drop of 5 points or a budget breach. |
| Processing | Acknowledge action within 100 ms, show progress or activity within 500 ms on longer jobs, cancellation UI within 250 ms | Pilot targets measured on reference phone. Record actual time until worker stops separately. Never fabricate percentages. |

For comparison, [Core Web Vitals](https://web.dev/articles/vitals) good thresholds at p75 are 2.5 s, 200 ms and 0.1. A lab run does not establish real-user INP. Use scripted interactions and long tasks locally, then available aggregate field reports after launch. Mark missing field data as unknown. See [lab versus field](https://web.dev/articles/lab-and-field-data-differences).

## 2. Processing under constraints

- Default to one heavy job and one page preview at a time. Use small thumbnails, bounded undo history, transferable buffers and explicit release. Do not assume that the optional browser memory hint is present or accurate.
- Example estimate for a 4000 × 3000 RGBA image is 48,000,000 bytes per full buffer, approximately 45.8 MiB. Three copies already approach 137.3 MiB before decoder overhead. Estimate peak live allocations across steps and reduce work before full decode.
- Prototype with static images at 1, 4 and 12 megapixels and synthetic PDFs of 1, 10 and 50 pages, including scans. Vary pixel dimensions and complexity independently of file bytes. Add malformed and above-bound samples. These are experiments, not advertised limits.
- Measure both a cold session and ten repeated operations. Inspect peak memory where observable, live object counts, retained buffers, time to result, cancellation and post-reset behavior. Reject sustained growth or a tab crash. Record devices, browsers, test files and hashes of synthetic fixtures, build, network profile and limitations.
- Derive conservative per-engine input and timeout limits from the weakest verified device, with headroom. If exceeded, give actionable guidance to reduce dimensions, batch size or page ranges. Never promise arbitrary file sizes or an exact compression ratio.
- Use native code paths first. Enable optional WASM, OffscreenCanvas or extra workers only when a measured variant passes the same correctness, license, CSP and low-memory gates. Keep a tested fallback or disable an unsupported operation with a reason.

## 3. Release test matrix

| Environment | Required coverage |
|---|---|
| Automated Chromium, Firefox, WebKit | Direct entry, keyboard, import, invalid input, undo, retry, download, Back, refresh, reset and workflow handoff. Test feature detection with optional APIs absent. |
| Real low-end Android on Chrome | Slow connection, touch, file picker, interruption, large image and PDF, download and Next customer. Record model, RAM and browser. |
| iPhone Safari | Select from library and Files, orientation, zoom, keyboard, safe areas, preview memory and actual saved output. Explicitly record if a device is unavailable. |
| Desktop Chrome, Edge, Firefox and Safari where available | Drag/drop, multiple selection, keyboard and focus return, clipboard denial, reduced motion, repeated downloads. |
| Network and storage | Cold, warm, slow, blocked storage, interrupted engine load and offline after the chosen engine loads. Confirm local job completion or a safe retry without file loss. |

Browser emulation cannot certify a real device. Obtain actual evidence for each advertised priority environment, or publish a narrower tested support statement with owner review. No full offline claim at launch.

**Accessibility target** — [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/). Test 320, 360, 390, 768, 1024, 1440 and 1920 CSS px, portrait and landscape, 200% text zoom and reflow at 320 CSS px. Allow local horizontal scrolling only where inherently necessary. Aim for 44 × 44 CSS px touch areas, normal text contrast ≥4.5 to 1, large text and essential graphical control contrast ≥3 to 1. Verify visible unobscured focus, programmatic names, status announcements, skip link, reduced motion and error recovery. Provide numeric crop controls and Move up/down alternatives to drag. Pair axe checks with keyboard, NVDA or VoiceOver and TalkBack walkthroughs. [W3C evaluation guidance](https://www.w3.org/WAI/test-evaluate/tools/selecting/)

## 4. Tool acceptance tests

Every row also needs an empty, invalid, boundary and cancellation/reset case where applicable. P0 IDs are stable. The [content plan](09-seo-content.md) maps these IDs to public routes.

| ID | Tool | Minimum independent oracle or fixture |
|---|---|---|
| T01 | Image Compressor | For a feasible 20 KB cap defined as 20,000 bytes, reopen the output and check actual size, format and dimensions. Infeasible case must report failure without silently resizing. |
| T02 | Image Resizer | 1200 × 800 locked to 600 wide produces 600 × 400. Test EXIF rotation and explicit upscale behavior. |
| T03 | Image Cropper & Rotator | Rotate a labeled 3 × 2 grid by 90°. Check corner colors, swapped axes and precise crop coordinates. |
| T04 | Image Format Converter | Verify magic bytes and re-decode PNG to JPEG with user-selected background. Verify WebP fallback when encoding is unsupported. |
| T05 | Merge PDF | Merge pages A,B and C. Reopen and render A,B,C, check page sizes and rotation. Reject unsupported protected inputs. |
| T06 | Split & Extract PDF | From five labeled pages extract 2–3 and 5. Check three pages and order. Reject 0 and out-of-range selections. |
| T07 | Images to PDF | Two differently oriented images yield two readable pages in selected order. Verify margins and fit without stretching. |
| T08 | PDF Page Organizer | Reorder C,A,B, remove B and rotate A. Confirm output C,A and original A,B,C unchanged. |
| T09 | Word & Character Counter | Separate graphemes, code points and words. Test combining accents, emoji sequences, Hindi, spaces and line endings. Document tokenizer. |
| T10 | Text Cleaner | Check tabs, CRLF and blank lines. Second run with same settings is identical. Preserve Hindi combining marks and meaningful joiners. |
| T11 | Document Requirement Checker | Check exact and one-byte-over cap, dimensions, format and unknown rules. Only report inspected requirements, never guarantee acceptance. |
| T12 | Percentage Calculator | 15% of 200 = 30. Increase from zero reports undefined percentage change. Verify negative and decimal inputs. |
| T13 | Age Calculator | 1 Jan 2000 to 1 Jan 2025 gives 25 completed years. Test leap-day convention and reversed dates. |
| T14 | Date Difference Calculator | 28 Feb to 1 Mar 2024 gives two elapsed days or three inclusive dates. Check daylight saving transitions with date-only math. |
| T15 | Universal Unit Converter | 1 inch = 2.54 cm, 0 °C = 32 °F. Round only for display. Reject mismatched dimensions. Publish supported units. |
| T16 | QR Code Generator | Independently decode exported PNG for plain text, Unicode and URL. Reject excess capacity, preserve quiet zone and confirm no URL request. |
| T17 | JSON Formatter & Validator | Preserve large integers and string escapes, flag duplicate keys, malformed and deeply nested input. Never execute text. |
| T19 | Compress PDF | Check page count, dimensions and scan quality. |
| T20 | PDF to Images | Verify JPG, PNG and multi-page ZIP order. |
| T21 | PDF to Text | Check selectable text and empty scan errors. |
| T25 | PDF OCR | Test scanned text, language choice, cancellation and corrected downloads. |
| T26 | PDF to Word | Reopen DOCX files and check page selection, paragraphs, breaks, Hindi and English OCR, empty scans and cancellation. |
| T27 | Word to PDF | Reopen PDFs and check text, Hindi glyphs, breaks, tables, pictures, size, preview, cancellation and handoff. |
| T28 | PDF Form Filler | Test field detection, required fields, text, checkboxes, radio groups, choices, previews and editable and flattened downloads. |
| T29 | Protect PDF | Verify a password is required, open with the supplied password in a separate reader, and check text, page order, cancellation and state clearing. |
| T30 | PDF Cleaner | Reopen cleaned files, compare links, properties, comments, attachments and page counts, and verify retained text and rotation. |
| T24 | PDF Editor & Annotation | Check page targeting, mark placement, undo and text extraction. |
| T23 | PDF Crop, Resize & Margins | Check cropped and rotated pages, paper size, retained text, margins and unselected pages. |
| T22 | PDF Watermark & Page Numbers | Reopen pages and verify numbering and watermark. |
| T18 | English Typing Speed Test | With a controlled clock, 250 correct characters in 60 s gives 50 gross WPM under the five-character rule. Verify errors, paste policy, timer start and hidden-tab behavior. |

## 5. Workflow gates

| ID | Sequence | Pass condition |
|---|---|---|
| W01 | Application photo · T03 → T02 → T01 → T11 | Crop, resize, cap and validate one file without re-selection. Changing crop invalidates downstream results. |
| W02 | Signature · T03 → T02 → T04 → T01 → T11 | Preserve strokes and chosen background. Detect impossible constraints and let the user revise them. |
| W03 | Images to PDF · T02 optional → T07 → T08 | Retain image order and page layout through PDF rearrangement. Reopen final output. |
| W04 | Organize PDFs · T05 → T08 → T06 | Preserve original PDFs, undo a reorder, then extract intended pages from the edited version. |
| W05 | Clean and analyze text · T10 → T09 | Before/after counts match exact visible text. Undo restores the source. |

For each sequence interrupt the middle step, change a previous setting, retry and clear. Block invalid connections such as PDF → Image Resizer. Prioritize reproducible outcomes and zero silent corruption over a single score.
