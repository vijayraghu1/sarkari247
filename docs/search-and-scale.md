# Search and capacity checks

## Measure tool usage from search

1. In Search Console, compare the last complete 28 days to the previous 28. Filter pages using the regular expression `^https://sarkari247\.com/(tools|categories|workflows)/.+`. Track clicks, impressions and CTR separately from the homepage. Legacy searches for exam results can dominate the unfiltered property.
2. Group by page and query. For non-brand discovery exclude queries matching `(?i)(sarkari|result)[ .-]*247`. Check mobile and desktop separately. Look for questions with impressions and no useful answer on the landing page. Test the real task before editing its instructions.
3. For new URLs, compare the submitted sitemap with URL Inspection, including the latest crawl and Google's chosen canonical. The all-pages report also includes old hosts and removed pages. Redirect a retired URL only if there is a genuine equivalent. Keep unrelated missing pages as 404.
4. For AI discovery, record the actual question, date, search product and cited URL. Repeat the same tasks each month, including a constrained photo, bilingual PDF scan and cut-off date calculation. A bot request alone is not a citation. Keep raw search exports and user data out of Git.

## Release

For a new or substantially changed page, run `npm run indexnow -- /tools/merge-pdf/` with its path after deployment. This previews the list. Use `npm run indexnow -- --send /tools/merge-pdf/` to notify [IndexNow](https://www.indexnow.org/documentation). Multiple paths can be supplied. The public proof file verifies the host only. The script checks the live sitemap, restricts submissions to its canonical paths and remembers accepted content hashes in the local ignored cache. An HTTP acceptance response does not imply indexing. Do not submit unchanged pages on a schedule.

- Add a tool once under its canonical URL. Include a working example, a limitation, an input and output, and a useful next action. Link it to an existing workflow when appropriate. Keep longer examples in the static guide content so the application does not load all of them at startup.
- Run `npm run verify` and the browser tests. After the static deployment run `npm run check:live` from the matching build. This compares both sitemaps, crawler rules, every public canonical and a missing URL. It makes only public GET requests. It does not simulate a verified search crawler.
- Cloudflare can prepend directives. Inspect the actual [robots file](https://sarkari247.com/robots.txt) and Cloudflare crawler reports. Keep search and user-requested retrieval separate from model training. See [Cloudflare directives](https://developers.cloudflare.com/bots/additional-configurations/managed-robots-txt/), [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309.html), [Google Search](https://developers.google.com/search/docs/appearance/ai-features) and [OpenAI crawlers](https://developers.openai.com/api/docs/bots/).

## Remain within free hosting

Keep file processing in the browser and hosting asset-only. Check the [asset billing terms](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) and [file limits](https://developers.cloudflare.com/workers/platform/limits/) before changing the deployment. The build checks the 20,000 file and 25 MiB per-file ceilings. The initial transfer budget excludes optional engines and offline packs.

Review [build minutes](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/) in the account. The Free allocation of 3,000 minutes per month is shared. Batch releases and run tests locally if the allowance runs low. A successful build does not confirm account billing settings. Keep domain renewal separate from hosting costs.
