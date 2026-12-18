# M2 · Shared core and local text pilot

Open the preview at /#text, choose **Try a sample**, then **Clean & count**. You can also choose a plain UTF-8 .txt file in Workspace and select **Open in Text Cleaner**. Select **Undo cleanup** to recover the previous text. A new manual edit starts a fresh history. Only **Copy text** requests a clipboard write.

## Engineering decisions

- All 18 catalog IDs and the five planned workflows are checked against versioned contracts at build time. The registry rejects unknown IDs, incompatible inputs, wrong cardinalities, repeated steps, unsupported versions and unrecognized settings. Only T10 and T09 are eligible for the text pilot. Other tools stay marked as planned.
- W05 runs a small working slice ahead of the larger M5 batch. T10 normalizes spaces, tabs, line endings and repeated blank lines. T09 counts words, graphemes and Unicode code points. Words are English-locale word segments containing a Unicode letter or number. The browser supplies segmentation. Numbers may vary across Unicode versions.
- The temporary limits are 100,000 UTF-16 units for text, 300,000 bytes for .txt imports and 15 seconds per worker job. They are pilot guardrails pending real-device measurements. The original File is never modified. The editor operates on decoded text and normalizes line endings.
- A session holds the original, up to eight undo entries and one active operation. Replacement, cancellation and reset invalidate pending replies. Text work runs in a dedicated worker created on demand and terminated after each job. Exceptions are mapped to user-safe messages.
- Shared mode starts blank, hides personal favorites and keeps temporary theme and favorite changes in memory. Only the mode flag is retained in tab session storage and navigation state. Next customer clears application state in the active tab. Exiting restores personal preferences. This is a convenience mode for shared computers, not an access-control barrier. It cannot erase other tabs, downloads, browser or OS history or clipboard data.
- The initial idle warning is at nine minutes with reset at ten. Keep working extends the session. Browser suspension may delay timers. Elapsed time is rechecked on resume.

## Verification

Fifteen unit tests passed alongside lint, Astro diagnostics and static output checks. Chrome and Firefox tests covered the Hindi and emoji example, text file handoff, counts, cancel, undo, shared mode, restoration of personal favorites, two independent tabs, Back, reload and idle extension/reset with simulated time. Selected states passed automated axe checks. The browser harness served static files locally with the build headers. No unexpected page requests were observed in that harness.

The conservative transfer estimate including the on-demand worker is 71,897 bytes. The build accounts for 6,208 bytes of HTML, 5,396 CSS, 9,578 JavaScript, 48,368 WOFF2 and 2,347 SVG. HTTP headers are excluded.

A full production privacy audit, assistive technology testing, Safari and low-memory phone benchmarks are pending. M3 covers image compression and PDF feasibility. No hosting, remote or DNS change was made.
