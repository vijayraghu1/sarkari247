# 09 · Search, content and domain transition

[Blueprint](11-master-blueprint.md) · English-only launch · Proposed canonical host [sarkari247.com](https://sarkari247.com/)

**Promise** — “Free tools that work together.” Lead with a working utility. Explain its limits in plain English at the point where they matter. Identify the service as an independent tools platform with no government affiliation. Avoid official-looking seals, application guarantees and fake endorsements.

## 1. Information architecture

| Route | Visibility and purpose |
|---|---|
| / | Indexable home with prominent search, Choose a file, popular tasks selected editorially and quick workflows. No invented usage figures. |
| /tools/ | Indexable, usable HTML directory. Search names, aliases, tasks and file types locally. Keep filter state out of crawlable URLs. |
| /tools/{slug}/ | One canonical tool page per distinct task. Static title, H1, instructions, examples and related links. |
| /categories/{slug}/ | Publish only when a category has distinct guidance and sufficient useful choices. Until then use sections of the directory. |
| /workflows/ and /workflows/{slug}/ | Public instructions with launch action when a multi-step task is distinct. Combine overlapping intent on the best existing page. |
| /workspace/ and /my-space/ | Local application views. Use noindex and omit from sitemap. Never include file names, content, personal values or search history in URL state. |
| /about/, /privacy/, /terms/, /contact/, /accessibility/ | Publish accurate ownership, limits, data practices, feedback and accessibility information after review. Confirm a working contact method first. |
| /support/ | Optional when donation method and disclosures are approved. No checkout SDK inside tool pages. |
| Unknown paths | Custom helpful 404, real 404 status. No catch-all homepage or workspace rewrite. |

Use lowercase ASCII, hyphens and a consistent trailing slash for HTML. Map Astro folder indexes to [static HTML handling](https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/). Use one canonical host, self-referencing absolute canonicals and consistent internal links. Keep the same valid path on www and HTTPS redirects. Validate both hosts and eliminate chains.

## 2. Canonical tool map

Each slug follows /tools/. These seven launch groups are navigation labels. Later classification may evolve without changing the tool URLs.

| ID | Group | Slug | Distinct purpose and example |
|---|---|---|---|
| T01 | Image | image-compressor | Reduce bytes. Show a feasible cap and an unattainable cap. |
| T02 | Image | image-resizer | Change dimensions. Explain aspect lock and rounding. |
| T03 | Image | image-cropper-rotator | Frame and orient an image. Include a keyboard example. |
| T04 | Image | image-format-converter | Convert JPEG, PNG or WebP where supported. Show transparency behavior. |
| T05 | PDF | merge-pdf | Combine files in chosen order. Explain exclusions. |
| T06 | PDF | split-extract-pdf | Save a subset by page ranges. Show a valid range. |
| T07 | PDF | images-to-pdf | Assemble images. Compare fit, margin and orientation. |
| T08 | PDF | pdf-page-organizer | Reorder, rotate or remove pages. Show undo. |
| T09 | Text | word-character-counter | Explain why visible characters and code points differ. |
| T10 | Text | text-cleaner | Show a reversible whitespace cleanup with a before/after sample. |
| T11 | Documents | document-requirement-checker | Compare user-entered format, bytes and pixel limits. Show unknown results. |
| T12 | Calculators | percentage-calculator | Explain percent of a value versus relative change. |
| T13 | Calculators | age-calculator | Completed years on a chosen date. Explain leap birthdays. |
| T14 | Calculators | date-difference-calculator | Elapsed days versus inclusive calendar dates. |
| T15 | Calculators | unit-converter | State available units, precision and conversion examples. |
| T16 | Utilities | qr-code-generator | Encode a static value. Explain capacity and privacy. |
| T17 | Developer | json-formatter-validator | Explain syntax errors, duplicate keys and large integers. |
| T18 | Text | english-typing-speed-test | Display timing, WPM and accuracy formulas with a worked example. |
| T19 | PDF | compress-pdf | Explain scan resolution and loss of selectable text. |
| T20 | PDF | pdf-to-images | Compare JPG and PNG and explain ZIP output. |
| T21 | PDF | pdf-to-text | Cover reading order and OCR limitations. |
| T25 | PDF | pdf-ocr | Hindi and English scans to editable plain text. |
| T24 | PDF | pdf-editor | Describe flattened marks and visual signatures. |
| T23 | PDF | crop-resize-pdf | Explain edge trimming, margins and the distinction from redaction. |
| T22 | PDF | pdf-watermark-page-numbers | Explain stamp placement and supported characters. |

**Workflow route candidates** — W01 prepare-application-photo, W02 prepare-signature, W03 make-pdf-from-photos, W04 organize-multiple-pdfs, W05 clean-and-count-text. For W03, start with a workflow action on T07 unless the complete guide adds a separate user journey. Keep all five actions available regardless of page count.

## 3. Reusable editorial brief

1. One descriptive title and H1. Show the first useful action immediately. Explain local execution, prerequisites and supported formats before import.
2. Give three or four steps, an original synthetic worked example, relevant limits, and recovery from likely errors. Put important advice beside the input or output. Avoid filler and arbitrary word counts.
3. Explain method, units, rounding and assumptions. For application requirements use user-entered constraints first. Any future named preset needs an official link, applicable cycle, last review, expiry and a fallback to manual entry. Use fictional data.
4. Give two or three relevant next actions based on valid output types. Make them real HTML links where applicable. Offer “Continue in Workspace” for in-memory transfer without serializing private data into links.
5. Add FAQs only for real ambiguities. Use descriptive image alternatives and original assets. Add accurate WebSite or BreadcrumbList markup where appropriate after validation. No fake reviews, aggregate ratings or promises of enhanced results.

### Sample launch copy for T01

| Element | Proposed English copy |
|---|---|
| Title | Image Compressor – Reduce Photo Size in KB \| Sarkari247 |
| H1 | Image Compressor |
| Intro | Choose a photo and set a maximum file size. Check the result before you download. |
| Privacy, after testing | Your photo stays in this tab. |
| Size hint | 20 KB means 20,000 bytes. We check the finished file against your limit. |
| Failure | We couldn’t reach 20 KB at these dimensions. Try a smaller width or a higher size limit. |
| Next action | Check dimensions and file size |

Use a single page for common size targets such as 20 KB, 50 KB and 100 KB. Avoid mass-producing slight variations. [Google spam policies](https://developers.google.com/search/docs/essentials/spam-policies#scaled-content)

## 4. Domain transition checklist

- Before DNS changes, record the current apex, www, redirects, TLS, verification TXT and mail-related MX, SPF, DKIM and DMARC records if present. Preserve existing email routing. The owner reports no current posts or traffic. Verify historical URLs separately using Search Console, prior sitemap data and available public results.
- Build a table of old URL, evidence, matching destination, HTTP action and verification. Use permanent redirects only for real equivalents. Removed job and result pages without equivalents should return 404 or 410. Default to [static 404 handling](https://developers.cloudflare.com/workers/static-assets/routing/static-site-generation/). Avoid bulk redirects to home. [Google site moves](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes)
- Generate sitemap.xml only from published canonical indexable 200 pages. Use honest last modification dates. Reference it in robots.txt. Allow public CSS, JS and images. Allow crawling of pages that rely on [noindex](https://developers.google.com/search/docs/crawling-indexing/block-indexing). Protect previews through access control.
- Crawl production-equivalent pages with and without JavaScript. Confirm status, titles, H1, canonical, links, descriptions, language, 404s and absence of preview hosts. Block accidental noindex on public templates.

## 5. Reporting

After approved release, confirm the Search Console property, submit the [sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) and inspect representative URLs. Check day 1, day 7 and day 28, then monthly. Track indexed canonical coverage, broken URLs, impressions, clicks, CTR, relevant queries and available field metrics by device. Small samples stay marked insufficient. Search Console cannot measure completed local conversions. Use scripted task runs and voluntary feedback without collecting user contents. No ranking, indexing or traffic guarantees.
