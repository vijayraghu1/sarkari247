# 07 · Security and privacy engineering

[Blueprint](11-master-blueprint.md) · Proposed launch standard · All controls need implementation and verification.

**Promise for the first release** — "Your files are processed in this tab. We don’t upload them." Publish only after network and storage tests pass. Loading a page can still send the visitor's IP address, request path and ordinary request metadata to the hosting provider. This is a description of app behavior, never a guarantee of anonymity or forensic erasure.

## 1. Data and trust boundaries

| Item | Permitted use | Lifetime and cleanup |
|---|---|---|
| Original files, names, EXIF, pasted text, QR contents, dates, typing input | Current tab and its dedicated workers, only for the chosen task | Memory by default. Drop references on reset. No sync or auto-recovery. |
| Previews, results, thumbnails, undo history | Memory within the current workspace. Pass opaque IDs between steps | Release buffers, canvases, object URLs and history on reset. Revoke URLs when no longer in use. |
| Favorites and theme | Optional local preference with a documented clear control. Validate stored values | Only approved tool IDs and theme. Shared mode uses memory and hides personal lists. |
| Saved recipes | Defer persistence. A future opt-in may store validated step IDs and safe settings | Exclude names, paths, text, dates of birth, QR values, files and arbitrary URLs. Provide delete and version migration. |
| Static cache | Public site files, fonts and tool engines | Versioned resources only. Defer service worker until cache invalidation and offline safety pass. |
| Downloads and clipboard | Explicit user action, with safe generic output name by default | User or OS controls these. Explain this before shared-device exit. |
| Diagnostics | Local error code, tool version and step. A user may review a sanitized report | No raw errors, file names, hashes of user files, contents, query strings or replay. No automated uploads at launch. |

Treat typed and pasted text as confidential, including calculator fields. Turn off spellcheck and autocomplete where appropriate for sensitive fields. Browser, extension, keyboard, OS and enterprise policies remain outside app control. Never request file access on page load or read the clipboard in the background.

## 2. Inbound data and output policy

1. Require explicit file selection, paste or drop. Block accidental page navigation on file drop. Treat every name, MIME type, byte stream and recipe as untrusted.
2. Validate count and total bytes, expected extensions, signature and parsed structure together. Identify misleading extensions. Inspect dimensions, page count and expansion cost before full decoding where possible. Reject unknowns early. Set conservative limits from [Phase 08](08-performance-quality.md), including timeouts for parsers.
3. Use a bounded queue. Pass only necessary bytes and typed parameters to a worker. Validate messages in both directions. Workers improve responsiveness and can still make requests. Apply a separate CSP to worker script responses. See [MDN worker security](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers#content_security_policy).
4. Keep originals immutable. Decode or parse the new output again. Check requested dimensions, type, bytes, page order or text rules. If verification fails, preserve the input and last verified result, explain the issue and offer retry. Never mark an over-limit output as compliant.
5. Generate the extension from the actual format. Remove path separators, control characters, deceptive direction marks and reserved names from any user-edited filename. No automatic downloads.

| Surface | Launch decision |
|---|---|
| Images | Begin with static JPEG, PNG and WebP after feature tests. Reject SVG, HTML, unsupported animation, ambiguous formats and implausible dimensions. Normalize orientation once. Test GPS/EXIF removal on re-encoded outputs before promising it. Warn before flattening transparency. |
| PDF | Scope editing to supported unencrypted, unsigned, static documents. Reject detected forms, attachments, scripts, actions and unsupported structures. If the required checks are unreliable, hold affected operations. Use bounded canvas previews with scripting and link actions disabled. Never open submitted documents as same-origin HTML or embedded native viewers. |
| PDF output | Copying pages can preserve active content. Do not call output sanitized or safe to share. Verify structure and representative rendered pages, avoid silently losing signatures, links or forms. Do not bypass encryption. See [OWASP file handling](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html). |
| Text and JSON | Render as text. No HTML interpretation, evaluation, live regex from untrusted recipes or object merging into application configuration. Bound depth and size. Preserve number tokens, warn on duplicate keys and avoid changing values during formatting. |
| QR and links | Encode locally. Display actual value before export. Never auto-open, fetch a preview, shorten or follow encoded links. |
| Workflows | Allowlisted IDs, schema versions, typed ports and bounded acyclic steps. No executable expressions, paths or arbitrary fetch targets. Reject unknown versions and invalid combinations before execution. |

## 3. Shared computer session

Offer **Start shared session** before importing. Start blank, disable history persistence and personal suggestions, show a persistent **Next customer** action. On exit, warn if work is unsaved, then perform the following sequence.

- Invalidate the session ID before cancellation. Stop workers, reject late messages and abort reads. Release previews, results, current inputs, hidden file controls, search, undo state and queued tasks.
- Clear app-owned temporary stores for this session only. Avoid global storage deletion. Test refresh, Back, Forward, tab restoration and cached page restoration. On restoration of an ended session, start blank. If cleanup fails, advise closing the tab without claiming success.
- Scope the confirmation to this tab. Other tabs, downloaded copies, OS recent files and clipboard contents may remain. Give a short cleanup reminder. Never delete unrelated files.
- Offer an inactivity warning with an accessible option to extend the session before automatic cleanup in shared mode. Pilot the interval with real users. Avoid surprise data loss in regular mode.

## 4. Network and browser policy

- Bundle audited dependencies, graphics and fonts locally. Allow only documented static asset paths, methods and parameter shapes. No third-party scripts, remote conversion, external fonts, tracking pixels, session replay, ad scripts, analytics SDKs or remote error collection in launch tools.
- Start CSP from deny-by-default. Permit first-party scripts and styles, self-hosted fonts, required local image and blob previews and first-party workers. Block objects, framing, base tag changes and unneeded form submissions. Externalize inline code or supply build-time hashes. Avoid broad inline and eval allowances.
- Prefer zero connection permissions where possible. If an engine needs local assets, permit only the smallest working scope. A same-origin allowance can still leak data to logs. Verify actual request paths, query, referrer, body, beacons, redirects, sockets and worker traffic with synthetic markers. Never send CSP reports containing user data.
- Serve HTTPS. Configure CSP, nosniff, no-referrer and restrictive Permissions-Policy for unused camera, microphone and location through [Cloudflare static headers](https://developers.cloudflare.com/workers/static-assets/headers/). Verify final responses for HTML, workers and errors. Confirm HTTPS on affected hosts before enabling HSTS. Defer preload and subdomain-wide policy.
- Keep these protections through future changes. Server processing requires a separate decision on purpose, processor, retention, deletion, cost, consent and cancellation. Show what would leave the device before selection. On failure, offer smaller inputs or another supported local action. Never silently retry online.

Reference controls include [MDN CSP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP) and [OWASP browser storage and DOM safety](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html).

## 5. Supply chain and incident readiness

Use MFA and owner-controlled recovery options. Scope Cloudflare access to one repository and necessary resources. Keep credentials out of source, build artifacts, examples and logs. Pin runtime, lock dependencies, review licenses and install scripts, scan advisories before release and weekly, and check changes to build configuration. Treat all delivered JavaScript as public. Use synthetic fixtures only.

| Gate | Required evidence before release |
|---|---|
| S1 · No content leaves the device | Capture requests with a fresh profile and warm cache, across import, cancellation, failure, reset, download and all five workflows. Match static allowlist. Check independent network logs for worker traffic. Zero user-derived requests or persistent payloads. |
| S2 · Isolation | Customer A enters unique synthetic markers. After reset customer B, restored history and late worker replies reveal none. Explicitly test another tab remains separate. |
| S3 · Input safety | Malformed, truncated, mismatched, excessive, unsupported and active fixtures stop safely. Text stays inert. No automatic navigation or hidden downloads. |
| S4 · Delivery | Inspect built files for secrets, sourcemaps with private material, accidental test data and dependency risks. Check live-equivalent CSP, worker policy, HTTPS, preview access and deployment permissions. |

**Incident response** — For suspected file leakage, active code execution or silent corruption, stop promotion, alert the owner, isolate the affected capability or revert to a verified version under the release procedure. Preserve non-sensitive evidence, assess affected versions and notification obligations, fix, add a regression test and repeat all affected gates. Never solicit real identity documents to reproduce bugs.
