# M3 · PDF feasibility decision

**Historical pilot decision.** The [static PDF workspace](pdf-workspace.md) supersedes this hold for a restricted input set. The pilot originally kept PDF editing outside the public build. Continue evaluation of bounded static rendering with PDF.js. Copying pages with pdf-lib preserves at least one tested external URI annotation. It cannot serve as a sanitizer.

## Isolated measurements

The [pilot](../tests/pdf-pilot/run.mjs) lives outside the app dependency graph. Run `npm ci --prefix tests/pdf-pilot --ignore-scripts`, then `node tests/pdf-pilot/run.mjs` for installed Chrome or append `--firefox` for Playwright Firefox. The browser uses locally intercepted module requests and a policy blocking network connections. No external link is followed.

| Component     | Evaluated version | License    | Installed minified JS before transfer compression |
| ------------- | ----------------- | ---------- | ------------------------------------------------: |
| PDF.js        | 6.5.438           | Apache-2.0 |                                     474,284 bytes |
| PDF.js worker | 6.5.438           | Apache-2.0 |                                   1,271,915 bytes |
| pdf-lib       | 1.17.1            | MIT        |                                     523,417 bytes |

The separate npm audit reported zero known advisories at installation. Retain copyright and license notices and review all transitive assets before any redistribution. Neither library is in the static site output. Configuration and advisories need fresh review before M6. See [Mozilla’s historical PDF.js advisory](https://github.com/mozilla/pdf.js/security/advisories/GHSA-wgrm-67xf-hhpq) and [pdf-lib project](https://github.com/Hopding/pdf-lib).

## Results on Chrome and Firefox

- Generated two simple vector pages, copied them in reverse order and verified blue then red center pixels through PDF.js. No interactive viewer, annotation layer or scripting engine was enabled.
- Both engines rejected a four-byte invalid input and an encrypted blank fixture. The encrypted fixture was created locally using pypdf with a synthetic test password. No bypass or password prompt was implemented.
- PDF.js reported a form and an embedded plain text attachment in the corresponding fixture. Those checks do not cover every possible active structure.
- A link action with an inert example.invalid destination survived page copying. No action was activated. This is the release blocker for unrestricted page editing.

## Before enabling PDF support

Define the exact accepted subset and enforce it before editing and again on saved output. Reject unsupported actions, attachments, signatures, encryption and forms. Measure scanned pages, large documents, memory pressure, cancellation and fidelity on actual mobile hardware. Test genuine malformed document families, font rendering and unsupported codecs. Keep scripts and external navigation disabled. The current small sample cannot establish general security or fidelity. See [OWASP file handling guidance](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).
