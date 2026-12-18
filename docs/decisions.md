# Foundation decisions

## M0 scope

- Build static HTML using Astro and strict TypeScript. Use only local assets. The two routes are a planning preview and a custom 404. Real tool discovery, input handling and processing will be developed separately.
- Keep the launch list editorial until the executable registry exists. Verify it against the 18 names in the acceptance matrix. Replace the outline with the approved design in M1. Revisit the output allowlist and CSP together when adding the first client script.
- No automatic deployment, accounts, server processing, cloud storage or paid dependency. Keep development and preview bound to loopback.
- Pin direct versions and preserve the npm lockfile. Disable dependency lifecycle scripts by default. Review any exception before enabling one. The local Node binary is disposable, ignored by Git and independent of the project lockfile.

## Dependency review

The Astro SVG optimizer currently requests css-what 7 through SVGO and css-select. A targeted override pins 8.1.0 for the affected range. This crosses a major version. Keep the SVG selector regression test, recheck the dependency graph and audit on updates, and remove the override once the upstream constraints accept a patched version. Only use trusted artwork during builds.

## License and data policy

The project is private and has no public source license. Review the source, maintenance, version, license terms and redistribution obligations of dependencies and assets before adding them. Track notices for anything shipped. Review copyleft, unclear terms and third-party artwork separately before distributing. Retain the exact Inter font license in the output alongside the bundled Latin variable font. Check the notice against the package whenever updating the font.

Keep the PNG mockups as internal design references. Use synthetic fixtures in tests. No credentials, personal documents or private filenames belong in working examples, test reports or commits. Current size estimates count gzipped text plus WOFF2 bytes and exclude HTTP headers. Real device and field measurements remain pending.
