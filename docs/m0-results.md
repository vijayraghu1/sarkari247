# M0 local verification

**Result** — Foundation passed on Windows with project-local Node 26.15.1, npm 11.21.3 and Astro 7.5.2. No remote or public release is configured.

- Clean reinstall using the locked graph and cached packages, with dependency install scripts disabled. The static build digest matched the earlier build.
- Formatting and lint passed. Astro diagnostics reported zero errors, warnings or hints. All three Vitest tests passed, including the SVG selector regression and tool list comparison.
- The online npm audit after the dependency fix reported no known vulnerabilities. The temporary css-what override requires review when SVGO changes. See [decisions](decisions.md).
- The output contained the preview, custom 404, headers, mark, CSS, Inter WOFF2 and license. No scripts, dependency trees, plans or local runtime files were included. Estimated homepage payload was 50,496 bytes using gzip for text. This measures the private outline only.
- Playwright Firefox passed at 320, 390, 768 and 1440 CSS px. Keyboard and pointer activation revealed all 18 tool names. The 404 return link worked. No unapproved page requests were observed in the intercepted test. Automated axe checks reported no violations at 390 and 1440 px.
- Static digest (SHA-256 over sorted paths and content as defined in the build check) was `b4bdd09a86c95d090471945bc7194be44fdd174c458e9b7fd1d02d76d24a390c`.

**Outstanding** — M1 will implement the approved site design. Actual device support, user file processing, full accessibility, hosted headers, domain routing and production behavior remain untested. Run the [local checks](../README.md) again after source changes.
