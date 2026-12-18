# M1 · Local design preview

The approved desktop and mobile designs are implemented as an Astro static page with a same-document workspace. The page uses the connected layers SVG, local Inter font, hand-drawn SVG illustrations, responsive cards, mobile navigation and light and dark themes. The current header links to preview information until a support destination is approved.

## What works

- Search by task, category or alias using the search field or Ctrl/Cmd + K. Filter by category, switch grid/list on desktop, and save or remove favorites in My Space. Only the theme and known favorite IDs are stored. Blocked storage falls back to in-memory controls.
- Open details for the 18 planned tools and five planned workflows. These describe intended features. There is no file conversion, compression or editing engine yet.
- Choose one file or drop it in Workspace and compare the byte count with an editable decimal KB or MB limit. Only small static PNGs are eligible for preview, with byte, dimension and pixel caps. Other files are compared by byte count alone. The name, size and optional image preview remain in the active page until cleared, replaced or unloaded. Clear workspace revokes the preview URL. This is a size check only.
- The non-indexable preview uses a same-document hash for navigation without embedding user file data in links. Browser tests apply the static header policy from the build. Actual hosting headers remain untested.

## Verification

The locked build passed formatting, lint, Astro diagnostics, eight unit tests and asset checks. Chrome and Firefox passed at widths 320, 390, 768, 800, 1024, 1440, 1536 and 1920 CSS px. Checked search, menu and filter interactions, theme persistence, favorites with and without storage, workflow descriptions, size boundaries, PNG display, clearing and the 404 return path. No unexpected page requests were observed in the intercepted tests. Automated axe scans passed on selected home and workspace states. Manual accessibility review, real mobile devices, Safari, field performance and the full security gates are still pending.

| Resource   | Estimated bytes | Budget in bytes |
| ---------- | --------------: | --------------: |
| HTML       |           5,238 |          40,000 |
| CSS        |           4,732 |          30,000 |
| JavaScript |           3,877 |          75,000 |
| WOFF2      |          48,368 |          60,000 |
| SVG        |           2,347 |          90,000 |
| Total      |          64,562 |         300,000 |

Estimate uses gzip for text and actual WOFF2 bytes. It excludes HTTP headers. Build digest was `419d476a42701f0ccf9e39777147ec0a102e3937d1dcdfcff9a6b224fa8f3924`.

Next milestone is the typed registry, artifact lifecycle and shared job controls described in the [roadmap](../planning/10-roadmap-release.md).
