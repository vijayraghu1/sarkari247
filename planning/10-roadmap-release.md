# 10 · Development roadmap and release procedure

[Blueprint](11-master-blueprint.md) · Proposed execution order after separate development approval

## 1. Work sequence

Progress is measured by passing evidence. Estimates come after the first complete workflow and PDF feasibility review. P0 is the first public catalog. Earlier milestones are private.

| Stage | Deliverable in order | Exit evidence |
|---|---|---|
| M0 · Foundation | Confirm scope, set up local project, pin supported Node and package versions, configure checks, record license policy and decisions. Create the private GitHub repository only when authorized. | Reproducible clean build, no secret files, no production integration and working local test command. |
| M1 · Design system | Recreate approved logo 02 as SVG, typography, colors, desktop and mobile headers, search, file chooser, navigation, responsive directory and workspace shell. | Compare with approved references across widths, focus and touch. No placeholder tool presented as working. Home transfer report. |
| M2 · Shared core | Define registry and schema, local search, typed artifacts, immutable originals, worker cancellation, memory cleanup, theme, favorites, shared mode and error contract. | Duplicate IDs, bad ports and unsafe settings fail validation. Start, undo, cancel and reset on two independent synthetic sessions. |
| M3 · Early feasibility | Build T01 end to end. Evaluate PDF libraries on static, malformed, protected and active fixtures before committing to all PDF features. | First real device and transfer measurements. Reopen output, test size and privacy. Record PDF go/hold decision with reasons. |
| M4 · Photo workflows | Add T03, T02, T04 and T11. Deliver W01 and W02 with keyboard controls, estimates, real limits, undo and Next customer. | Five tools total. Both workflows pass on desktop and phone with no second file selection. Set defensible limits and estimate remaining work. |
| M5 · Text and calculations | Add T09, T10, T12–T15 and T17. Ship W05 to private test. | Twelve tools total. Unicode, date, precision and JSON fixtures pass. Check all related links and direct entry. |
| M6 · PDF workspace | Add T07, T05, T06 and T08 only if supported. Run W03 and W04. | Sixteen tools total. Compare page order, orientation, bounds, active-content rejection and memory behavior. |
| M7 · Complete P0 | Add T16 and T18. Finish English help, errors, trust pages, content and indexing checks for every route. | Eighteen tools and five workflows ready for review. Resolve incomplete support explicitly. |
| M8 · Release candidate | Run all security, quality, content and infrastructure gates below. Test exact candidate and rehearse rollback with synthetic data. | A dated evidence record and a single release decision for an identified version. |
| M9 · Controlled launch | After approval, connect the reviewed domain configuration and promote the tested version. Validate live routing, headers and essential tasks. | Confirm smoke tests and Search Console handoff. Monitor regressions and record follow-up work. |

If PDF safety or device performance is insufficient, continue independent work. Keep affected tools and routes unpublished, document the gap and seek a scope decision before proposing a reduced catalog. Never label a partial build as the complete P0 release.

## 2. Zero-budget delivery architecture

- Use one private GitHub repository. Restrict the Cloudflare Git integration to that repository. Use focused changes, review diffs and run local checks before merging. [GitHub protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) have plan restrictions for private repositories. Treat manual review as a process without claiming technical enforcement.
- Generate static assets with Astro. Deploy only the built public directory to Cloudflare Workers Static Assets. No SSR, Worker processing script, managed database or file bucket is needed in P0. Keep all secrets and original planning files out of deployed output.
- Start with local previews. Before connecting builds inspect initial deployment behavior, disable automatic production promotion and use a separate nonproduction target if necessary. Configure reviewed builds to save an inactive version using `npx wrangler versions upload` with the pinned CLI. Verify the active production version did not change. See [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/).
- Explicitly disable public version links with `preview_urls: false` where applicable. Disable unused workers.dev exposure and inspect branch previews separately. If remote review is required, configure authenticated access first, then test from a signed-out browser. [Version URL access](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/)
- Record commit, build hash, deployment version, reviewer and rollback target. Promote the same reviewed artifact after owner approval. If a rebuild changes the artifact, review again. Keep deployment access under the owner's control.
- Recheck free quotas before enabling a service. Never upgrade automatically. Keep build logs free of secrets, private files and end-user data.

| Resource | Current planning baseline | Internal action |
|---|---|---|
| Static delivery | [Static asset requests free and unlimited](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) when served as assets | Avoid dynamic execution. Re-evaluate costs before adding any server route. |
| Published artifacts | [Free plan limits](https://developers.cloudflare.com/workers/platform/limits/) of 20,000 files per version and 25 MiB per file | Warn at 16,000 files or 20 MiB per asset. Fail over the provider limit. Measure generated output including fonts, chunks and indexes. These limits apply to site assets only. |
| Cloud builds | [3,000 build minutes per month on Free](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/) | Review at 2,400 minutes, skip documentation-only builds, combine changes and move checks locally. |
| Domain and extras | Existing domain with owner-managed renewal. No paid dependency or service planned | No change to billing, external payments, advertising or paid services without a separate owner decision. |

## 3. Release checklist

Mark each item **pass**, **fail** or **untested** with evidence. Required failures and missing evidence keep the candidate on hold.

- [ ] **R1 · Build** — clean reproducible install, strict type check, lint, production build, registry uniqueness, tested links, license review and asset budgets.
- [ ] **R2 · Results** — T01–T18 and W01–W05 in the [acceptance matrix](08-performance-quality.md). Verify actual saved files, lossless handoff where intended, reset and supported error paths.
- [ ] **R3 · Trust** — [S1–S4](07-security-privacy.md), sanitized logs, no accidental network payloads, no active unmitigated critical or high-risk issue, no known silent data corruption.
- [ ] **R4 · Usability** — real target-device evidence, keyboard and screen reader checks, contrast, touch and local fallback. Record performance results and explain deviations against internal aims. Field p75 can remain unknown at launch.
- [ ] **R5 · Public content** — [route audit](09-seo-content.md), English-only copy, tested contact, accurate privacy statement, independent-service disclaimer, verified supported formats, no filler or placeholder links.
- [ ] **R6 · Operations** — private repo, verified preview restrictions, static-only behavior, free budget, DNS record snapshot, legacy mapping, TLS readiness, owner access, first-launch recovery and subsequent rollback rehearsal.
- [ ] **R7 · Authorization** — owner approves the specific version, domain changes and recovery procedure. No deployment on mere completion of planning or merge.

### Release record to copy for each candidate

| Field | Entry |
|---|---|
| Candidate, commit, build hash, date, reviewer | Pending |
| Tested devices and known gaps | Pending |
| Evidence links for R1 through R6 | Pending |
| Unresolved issues and affected users | Pending |
| Current live version or first-launch state | Pending |
| Rollback version or saved DNS state, responsible person | Pending |
| R7 approval and release decision | HOLD |
| Post-release verification and follow-up | Pending |

## 4. Recovery and operations

**First launch** — Before changing records, capture existing values including mail and verification records, and verify access to restore them. Prepare a tested static holding page or a restoration procedure for the prior routing. No previous app deployment can be assumed.

**Subsequent releases** — Keep a known-good version and its asset manifest. For leakage, incorrect results, widespread crashes or compromised delivery, stop promotion and invoke the pre-approved recovery procedure. Confirm the active version and retest home, one image flow, one PDF flow, one calculator, reset, custom 404, both hosts and security headers. Keep existing tabs safe from missing old chunks, avoid forcing refresh with unsaved work. [Cloudflare rollback behavior](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)

**Maintenance** — Check the approved release on launch day and the next day. Weekly, review advisories, failures and feedback. Monthly, repeat benchmarks, check costs and search reports, and review unsupported use cases. Review the roadmap against demand, device safety and maintenance cost before adding a new batch.
