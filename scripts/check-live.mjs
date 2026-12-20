// Run manually after an assets deployment. Only canonical public URLs are fetched.
import assert from 'node:assert/strict';
import console from 'node:console';
import { readFileSync } from 'node:fs';
import { setTimeout as pause } from 'node:timers/promises';
import { URL } from 'node:url';
const root = 'https://sarkari247.com';
async function read(path, status = 200) {
  const url = new URL(path, root);
  assert.equal(url.origin, root);
  for (let i = 0; ; i++) {
    try {
      const response = await globalThis.fetch(url, {
        redirect: 'manual',
        signal: globalThis.AbortSignal.timeout(25000),
      });
      assert.equal(response.status, status, url.href);
      if (status === 200)
        assert.doesNotMatch(response.headers.get('x-robots-tag') ?? '', /noindex|nofollow/i);
      return await response.text();
    } catch (error) {
      if (i === 2) throw error;
      await pause(1000 * (i + 1));
    }
  }
}
const xml = await read('/sitemap.xml');
assert.equal(xml, readFileSync('dist/sitemap.xml', 'utf8'), 'Live sitemap differs from the build');
assert((await read('/sitemap-index.xml')).includes(root + '/sitemap.xml'));
export const urls = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), (m) => m[1]);
export const proof = readFileSync('dist/indexnow.txt', 'utf8').trim();
assert.match(proof, /^[a-f0-9]{32}$/);
assert.equal(
  (await read('/indexnow.txt')).trim(),
  proof,
  'Missing live IndexNow verification file',
);
const robots = await read('/robots.txt');
assert(robots.includes('Sitemap: ' + root + '/sitemap.xml'));
// Combine groups and compare specific paths, including Cloudflare's prepended rules.
// This check supports this site's simple public path policy. Flag unfamiliar rules for review.
function rulesFor(bot) {
  const rules = [];
  let agents = [],
    started = false;
  for (const line of robots.split(/\r?\n/)) {
    const match = line
      .split('#')[0]
      .trim()
      .match(/^(user-agent|allow|disallow):\s*(.+)$/i);
    if (!match) continue;
    const [, field, value] = match;
    if (field.toLowerCase() === 'user-agent') {
      if (started) agents = [];
      agents.push(value.toLowerCase());
      started = false;
    } else {
      started = true;
      for (const agent of agents)
        rules.push({ agent, allow: field.toLowerCase() === 'allow', value });
    }
  }
  const name = bot.toLowerCase();
  const group = rules.some((r) => r.agent === name) ? name : '*';
  return rules
    .filter((r) => r.agent === group)
    .sort((a, b) => b.value.length - a.value.length || Number(b.allow) - Number(a.allow));
}
for (const bot of [
  'Googlebot',
  'Bingbot',
  'DuckDuckBot',
  'Baiduspider',
  'PetalBot',
  'OAI-SearchBot',
  'Claude-SearchBot',
  'PerplexityBot',
  'ChatGPT-User',
  'Perplexity-User',
  'Claude-User',
]) {
  const rules = rulesFor(bot);
  for (const url of urls) {
    const path = new URL(url).pathname;
    const rule = rules.find(({ value }) => {
      assert(!value.includes('*'), 'Review new robots wildcard ' + value);
      return value.endsWith('$') ? path === value.slice(0, -1) : path.startsWith(value);
    });
    assert(rule?.allow, bot + ' robots rule for ' + path);
  }
}
console.log(
  'Public robots rules checked for 11 crawler names. Actual crawler visits and indexing require separate reports.',
);
const remaining = [...urls];
async function checkPages() {
  while (remaining.length) {
    const url = remaining.pop();
    const html = await read(url);
    assert(html.includes('rel="canonical" href="' + url + '"'), url);
    assert.doesNotMatch(html, /name="robots"[^>]*(noindex|nofollow)/i);
    assert.equal((html.match(/<h1[ >]/g) ?? []).length, 1, url);
    const structured = JSON.parse(
      html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)?.[1] ?? 'null',
    );
    assert.equal(structured?.url, url);
    assert.equal(structured?.isAccessibleForFree, true);
    if (/\/tools\/[^/]+\/$/.test(url)) assert(html.includes('id="guide-output"'), url);
  }
}
await Promise.all([checkPages(), checkPages(), checkPages()]);
await read('/unlisted-page-check/', 404);
console.log(
  'Checked',
  urls.length,
  'canonical pages, sitemap, page metadata and the 404 response.',
);
