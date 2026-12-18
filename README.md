# Sarkari247

Local preview of a free, English-language, browser-first tools site. Try Universal Unit Converter at `/#unit-converter`, Date Difference Calculator at `/#date-difference`, Age Calculator at `/#age`, Images to PDF at `/#images-pdf`, Document Requirement Checker at `/#check`, Image Format Converter at `/#convert`, Image Cropper & Rotator at `/#crop`, Image Resizer at `/#resize`, Image Compressor at `/#compress`, Clean & count text at `/#text` or the file size check at `/#workspace`. Eleven of 18 catalog tools and three of five workflows have working pilots. See the [product plan](planning/11-master-blueprint.md) and [M3 verification](docs/m3-results.md).

## Local checks

Use Node 26.15.1 from [.node-version](.node-version) and npm 11.21.3. If using the optional Windows-only local runtime in this workspace, prepend its directory for this PowerShell session.

```powershell
$env:Path = (Resolve-Path '.local-runtime/node_modules/node-win-x64/bin').Path + ';' + $env:Path
$env:ASTRO_TELEMETRY_DISABLED = '1'
node --version
npm.cmd ci
npm.cmd run verify
npm.cmd run test:browser
```

On a fresh machine with the pinned Node already installed, skip the local PATH line. The browser smoke test requires Playwright Firefox. If absent, install that browser with `npx playwright install firefox`. The test intercepts requests locally and simulates the headers in the build. It does not test a live host.

- `npm run dev` starts Astro on loopback. `npm run preview` serves the most recent build locally.
- `npm run verify` checks formatting, lint, Astro and TypeScript diagnostics, unit tests, static generation, allowed files, local links, size and a deterministic output digest.
- `npm run test:browser` checks the built layout, local file handling, filters, preferences, keyboard navigation and automated accessibility. Add `-- --chrome` for installed Chrome.
- `npm audit` requires network access. An offline audit is insufficient to assess new advisories.

## Boundaries

Cloudflare builds pushes to `main` with `npm run verify` and publishes `dist/` with `npx wrangler deploy` using `wrangler.jsonc`. Both custom domains share one static Worker. Keep planning documents, the reference artwork, sources, local runtimes, keys and user files outside this directory. The public preview requests noindex until the indexing review. Anyone with the URL can access it.

Read the [engineering decisions](docs/decisions.md) and the [release gates](planning/10-roadmap-release.md) before changing the build or publishing.
